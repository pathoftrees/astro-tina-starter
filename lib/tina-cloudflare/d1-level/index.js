/**
 * d1-level — an `abstract-level` implementation backed by Cloudflare D1.
 *
 * Ported from TinaCMS's own `sqlite-level` (Apache-2.0), which backs the same
 * `kv (key TEXT UNIQUE, value TEXT)` schema with better-sqlite3. D1 is SQLite,
 * so the SQL is materially identical. Two things had to change:
 *
 *   1. D1's driver is async (`.first()`, `.all()`, `.run()`, `.batch()`), where
 *      better-sqlite3 is synchronous.
 *   2. D1 has no cursor. `better-sqlite3`'s `stmt.iterate()` has no equivalent,
 *      so iterators fetch in pages and serve `_next` from a buffer, re-querying
 *      with a `key > lastKey` bound to advance.
 *
 * Targets abstract-level v1 (callback style), because that is what
 * @tinacms/graphql pins. Do not upgrade to v2/v3 without re-checking Tina.
 */
import {
  AbstractIterator,
  AbstractKeyIterator,
  AbstractLevel,
  AbstractValueIterator,
} from 'abstract-level'
import ModuleError from 'module-error'

const PAGE_SIZE = 500

/**
 * Build the range WHERE clause shared by iterators and _clear.
 *
 * Precedence matters and is easy to get backwards: abstract-level's README
 * states "The `gte` and `lte` range options take precedence over `gt` and `lt`
 * respectively" — so gte/lte are checked FIRST and win when both are supplied,
 * regardless of which would select the narrower range. Verified by
 * iterator-range-test's `gte=30 lte=70 gt=40 lt=60` and `gt=20 lt=80` cases,
 * both of which must yield exactly 30..70.
 *
 * NOTE: sqlite-level has this inverted (it tests gt before gte) and fails those
 * same cases. Do not "fix" this back to match it.
 */
const rangeConditions = (options) => {
  const conditions = []
  const params = []

  if (options.gte != null) {
    conditions.push('key >= ?')
    params.push(options.gte)
  } else if (options.gt != null) {
    conditions.push('key > ?')
    params.push(options.gt)
  }

  if (options.lte != null) {
    conditions.push('key <= ?')
    params.push(options.lte)
  } else if (options.lt != null) {
    conditions.push('key < ?')
    params.push(options.lt)
  }

  return { conditions, params }
}

const selectQuery = (options, cursor) => {
  const { conditions, params } = rangeConditions(options)

  // Advance past the last key we served. This is what replaces a real cursor.
  if (cursor != null) {
    conditions.push(options.reverse ? 'key < ?' : 'key > ?')
    params.push(cursor)
  }

  let query = 'SELECT key, value FROM kv'
  if (conditions.length > 0) query += ` WHERE ${conditions.join(' AND ')}`
  query += options.reverse ? ' ORDER BY key DESC' : ' ORDER BY key ASC'
  return { query, params }
}

/**
 * Shared paging logic. abstract-level iterators differ only in what they yield,
 * so the fetch/buffer machinery lives here and each subclass maps a row.
 */
class Pager {
  constructor(db, client, options) {
    this.db = db
    this.client = client
    this.options = options
    this.buffer = []
    this.index = 0
    this.cursor = null
    this.exhausted = false
    // `limit` is the total across all pages, not per page. -1 / undefined mean no limit.
    this.remaining =
      options.limit != null && options.limit >= 0 ? options.limit : Infinity
  }

  async fill() {
    if (this.exhausted || this.remaining <= 0) return

    const pageSize = Math.min(PAGE_SIZE, this.remaining)
    const { query, params } = selectQuery(this.options, this.cursor)
    const stmt = this.client.prepare(`${query} LIMIT ?`).bind(...params, pageSize)
    const { results } = await stmt.all()

    this.buffer = results ?? []
    this.index = 0

    if (this.buffer.length > 0) {
      this.cursor = this.buffer[this.buffer.length - 1].key
    }
    // A short page means we've reached the end of the range.
    if (this.buffer.length < pageSize) this.exhausted = true
  }

  async take() {
    if (this.index >= this.buffer.length) {
      await this.fill()
      if (this.index >= this.buffer.length) return null
    }
    this.remaining--
    return this.buffer[this.index++]
  }
}

const defineIterator = (Base, map) =>
  class extends Base {
    constructor(db, options, client) {
      super(db, options)
      this.pager = new Pager(db, client, options)
    }

    _next(callback) {
      this.pager.take().then(
        (row) =>
          row
            ? this.db.nextTick(callback, null, ...map(row))
            : this.db.nextTick(callback, null, ...map(null)),
        (err) => this.db.nextTick(callback, err)
      )
    }

    _close(callback) {
      this.pager.buffer = []
      this.db.nextTick(callback)
    }
  }

const D1Iterator = defineIterator(AbstractIterator, (row) =>
  row ? [row.key, row.value] : [undefined, undefined]
)
const D1KeyIterator = defineIterator(AbstractKeyIterator, (row) =>
  row ? [row.key] : [undefined]
)
const D1ValueIterator = defineIterator(AbstractValueIterator, (row) =>
  row ? [row.value] : [undefined]
)

export class D1Level extends AbstractLevel {
  /**
   * @param {object} options
   * @param {D1Database} options.db  the D1 binding (env.DB)
   * @param {boolean} [options.readOnly]  refuse writes, as Tina does for protected branches
   */
  constructor(options) {
    // snapshots: false is a deliberate, honest declaration. A paged iterator
    // re-queries D1 to advance, so writes committed mid-iteration ARE visible —
    // there is no consistent read view across pages. abstract-level defaults
    // this to true (`manifest.snapshots !== false`), so it must be set
    // explicitly or consumers will assume a guarantee we cannot keep.
    // Note this differs from sqlite-level, whose better-sqlite3 cursor does
    // hold a consistent view for the life of the statement.
    super({ encodings: { utf8: true }, snapshots: false }, options)
    if (!options?.db) {
      throw new ModuleError('D1Level requires a `db` binding', {
        code: 'LEVEL_INVALID_ARGUMENT',
      })
    }
    this.client = options.db
    this.readOnly = options.readOnly ?? false
  }

  get type() {
    return 'd1'
  }

  _readOnlyError() {
    return new ModuleError('not authorized to write to branch', {
      code: 'LEVEL_READ_ONLY',
    })
  }

  async _open(options, callback) {
    try {
      // No legacy migration: sqlite-level's pre-2.0 backfill does not apply to a
      // database this adapter created. UNIQUE is declared up front.
      if (!this.readOnly) {
        await this.client
          .prepare('CREATE TABLE IF NOT EXISTS kv (key TEXT UNIQUE, value TEXT)')
          .run()
      }
      this.nextTick(callback)
    } catch (err) {
      this.nextTick(callback, err)
    }
  }

  async _close(callback) {
    // D1 bindings are managed by the runtime; nothing to release.
    this.nextTick(callback)
  }

  async _get(key, options, callback) {
    try {
      const row = await this.client
        .prepare('SELECT value FROM kv WHERE key = ?')
        .bind(key.toString())
        .first()

      if (row) return this.nextTick(callback, null, row.value)

      return this.nextTick(
        callback,
        new ModuleError(`Key ${key} was not found`, { code: 'LEVEL_NOT_FOUND' })
      )
    } catch (err) {
      this.nextTick(callback, err)
    }
  }

  async _getMany(keys, options, callback) {
    if (keys.length === 0) return this.nextTick(callback, null, [])

    try {
      const placeholders = keys.map(() => '?').join(', ')
      const { results } = await this.client
        .prepare(`SELECT key, value FROM kv WHERE key IN (${placeholders})`)
        .bind(...keys.map((k) => k.toString()))
        .all()

      const found = new Map((results ?? []).map((r) => [r.key, r.value]))
      // Must preserve request order, with undefined for misses.
      this.nextTick(
        callback,
        null,
        keys.map((k) => found.get(k.toString()))
      )
    } catch (err) {
      this.nextTick(callback, err)
    }
  }

  async _put(key, value, options, callback) {
    if (this.readOnly) return this.nextTick(callback, this._readOnlyError())

    try {
      await this.client
        .prepare(
          'INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value'
        )
        .bind(key.toString(), value.toString())
        .run()
      this.nextTick(callback)
    } catch (err) {
      this.nextTick(callback, err)
    }
  }

  async _del(key, options, callback) {
    if (this.readOnly) return this.nextTick(callback, this._readOnlyError())

    try {
      await this.client
        .prepare('DELETE FROM kv WHERE key = ?')
        .bind(key.toString())
        .run()
      this.nextTick(callback)
    } catch (err) {
      this.nextTick(callback, err)
    }
  }

  async _batch(operations, options, callback) {
    if (this.readOnly) return this.nextTick(callback, this._readOnlyError())
    if (operations.length === 0) return this.nextTick(callback)

    try {
      const put = this.client.prepare(
        'INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value'
      )
      const del = this.client.prepare('DELETE FROM kv WHERE key = ?')

      // D1's batch() is atomic, which matches the transaction sqlite-level uses.
      await this.client.batch(
        operations.map((op) =>
          op.type === 'put'
            ? put.bind(op.key.toString(), op.value.toString())
            : del.bind(op.key.toString())
        )
      )
      this.nextTick(callback)
    } catch (err) {
      this.nextTick(callback, err)
    }
  }

  async _clear(options, callback) {
    if (this.readOnly) return this.nextTick(callback, this._readOnlyError())

    try {
      const hasLimit = options.limit != null && options.limit >= 0
      const { conditions, params } = rangeConditions(options)
      const where = conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : ''

      if (!hasLimit) {
        await this.client.prepare(`DELETE FROM kv${where}`).bind(...params).run()
        return this.nextTick(callback)
      }

      // D1 does not ship SQLITE_ENABLE_UPDATE_DELETE_LIMIT, so select the keys
      // in range order first, then delete exactly those.
      const order = options.reverse ? 'DESC' : 'ASC'
      const { results } = await this.client
        .prepare(`SELECT key FROM kv${where} ORDER BY key ${order} LIMIT ?`)
        .bind(...params, options.limit)
        .all()

      const keys = (results ?? []).map((r) => r.key)
      if (keys.length > 0) {
        const placeholders = keys.map(() => '?').join(', ')
        await this.client
          .prepare(`DELETE FROM kv WHERE key IN (${placeholders})`)
          .bind(...keys)
          .run()
      }
      this.nextTick(callback)
    } catch (err) {
      this.nextTick(callback, err)
    }
  }

  _iterator(options) {
    return new D1Iterator(this, options, this.client)
  }

  _keys(options) {
    return new D1KeyIterator(this, options, this.client)
  }

  _values(options) {
    return new D1ValueIterator(this, options, this.client)
  }
}

export default D1Level
