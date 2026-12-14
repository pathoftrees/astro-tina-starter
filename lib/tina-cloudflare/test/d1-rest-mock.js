/**
 * A fake Cloudflare D1 REST endpoint backed by better-sqlite3.
 *
 * Lets the official abstract-level conformance suite run through the real
 * D1HttpClient — exercising the HTTP request/response envelope, not just the
 * SQL — without touching a live database or burning API rate limit.
 *
 * Envelope matches Cloudflare's documented shape:
 *   { sql, params } | { batch: [{sql, params}] }
 *   → { success, errors, messages, result: [{ success, meta, results }] }
 */
import Database from 'better-sqlite3'

export function makeD1RestMock(filename = ':memory:') {
  const db = new Database(filename)
  db.pragma('journal_mode = WAL')

  const state = { calls: 0, failNext: 0, failStatus: 429 }

  const runOne = ({ sql, params = [] }) => {
    const stmt = db.prepare(sql)
    if (stmt.reader) {
      const results = stmt.all(...params)
      return { success: true, meta: { rows_read: results.length }, results }
    }
    const info = stmt.run(...params)
    return { success: true, meta: { changes: info.changes }, results: [] }
  }

  const fetch = async (_url, init) => {
    state.calls++

    if (state.failNext > 0) {
      state.failNext--
      return new Response('rate limited', { status: state.failStatus })
    }

    const body = JSON.parse(init.body)

    try {
      const result = body.batch
        ? db.transaction((stmts) => stmts.map(runOne))(body.batch)
        : [runOne(body)]
      return Response.json({ success: true, errors: [], messages: [], result })
    } catch (err) {
      return Response.json(
        { success: false, errors: [{ code: 7500, message: err.message }], messages: [], result: [] },
        { status: 400 }
      )
    }
  }

  return { fetch, db, state, close: () => db.close() }
}
