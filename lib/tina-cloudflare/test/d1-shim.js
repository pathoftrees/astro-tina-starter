/**
 * Minimal stand-in for Cloudflare's D1Database, backed by better-sqlite3.
 *
 * Exists so the official abstract-level conformance suite can run in plain Node
 * against the same code path that runs on Workers. It mimics D1's surface —
 * prepare/bind/first/all/run/batch — and nothing else. Not for production.
 *
 * Verified against the D1 client API docs:
 * https://developers.cloudflare.com/d1/worker-api/prepared-statements/
 */
import Database from 'better-sqlite3'

class D1PreparedStatement {
  constructor(db, sql, params = []) {
    this.db = db
    this.sql = sql
    this.params = params
  }

  bind(...params) {
    // D1's bind() returns a NEW statement rather than mutating in place.
    return new D1PreparedStatement(this.db, this.sql, params)
  }

  #stmt() {
    return this.db.prepare(this.sql)
  }

  async first(colName) {
    const row = this.#stmt().get(...this.params)
    if (row === undefined) return null
    return colName === undefined ? row : row[colName]
  }

  async all() {
    const results = this.#stmt().all(...this.params)
    return { results, success: true, meta: {} }
  }

  async run() {
    const info = this.#stmt().run(...this.params)
    return { success: true, meta: { changes: info.changes } }
  }
}

export class D1Shim {
  constructor(filename = ':memory:') {
    this.db = new Database(filename)
    this.db.pragma('journal_mode = WAL')
  }

  prepare(sql) {
    return new D1PreparedStatement(this.db, sql)
  }

  async batch(statements) {
    // D1 batches are atomic — all statements commit or none do.
    const run = this.db.transaction((stmts) =>
      stmts.map((s) => {
        const info = this.db.prepare(s.sql).run(...s.params)
        return { success: true, meta: { changes: info.changes } }
      })
    )
    return run(statements)
  }

  close() {
    this.db.close()
  }
}
