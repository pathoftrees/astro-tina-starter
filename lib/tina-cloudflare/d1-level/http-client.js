/**
 * Speaks D1's Worker binding API, but over the REST API.
 *
 * `D1Level` only ever calls `client.prepare(...)` and `client.batch(...)`, so
 * swapping the transport needs no change to the adapter — the same class backs
 * both the Worker (binding) and CI (HTTP). That is also how the conformance
 * suite runs against better-sqlite3.
 *
 * WHY THIS EXISTS
 * Indexing has to happen where the content files and the database are both
 * reachable. In a Worker the binding is available but the repo is not; in CI
 * the repo is checked out but there is no binding. Cloudflare documents the
 * REST API as "best suited for administrative use" because the global API rate
 * limit applies — indexing once per deploy is exactly that, and it keeps
 * indexing out of the request path entirely.
 *
 * Endpoint, verified against Cloudflare's API reference:
 *   POST /accounts/{account_id}/d1/database/{database_id}/query
 *   body: { sql, params }  |  { batch: [{ sql, params }] }
 *   → { success, errors, messages, result: [{ success, meta, results }] }
 *
 * The API token needs "D1 Read" and "D1 Write".
 */

const API_BASE = 'https://api.cloudflare.com/client/v4'

class D1HttpError extends Error {
  constructor(message, { status, errors } = {}) {
    super(message)
    this.name = 'D1HttpError'
    this.status = status
    this.errors = errors
  }
}

class D1HttpPreparedStatement {
  constructor(client, sql, params = []) {
    this.client = client
    this.sql = sql
    this.params = params
  }

  bind(...params) {
    // D1's bind() returns a NEW statement rather than mutating in place.
    return new D1HttpPreparedStatement(this.client, this.sql, params)
  }

  async #exec() {
    const [first] = await this.client._send({ sql: this.sql, params: this.params })
    return first
  }

  async first(colName) {
    const { results } = await this.#exec()
    const row = results?.[0]
    if (row === undefined) return null
    return colName === undefined ? row : row[colName]
  }

  async all() {
    const { results, meta } = await this.#exec()
    return { results: results ?? [], success: true, meta: meta ?? {} }
  }

  async run() {
    const { meta } = await this.#exec()
    return { success: true, meta: meta ?? {} }
  }
}

export class D1HttpClient {
  /**
   * @param {object} options
   * @param {string} options.accountId
   * @param {string} options.databaseId
   * @param {string} options.token       API token with D1 Read + D1 Write
   * @param {typeof fetch} [options.fetch]
   * @param {string} [options.endpoint]  override for testing
   * @param {number} [options.maxRetries] retries on 429/5xx (default 4)
   */
  constructor({ accountId, databaseId, token, fetch: fetchImpl, endpoint, maxRetries = 4 }) {
    if (!accountId || !databaseId || !token) {
      throw new Error('D1HttpClient requires accountId, databaseId and token')
    }
    this.fetch = fetchImpl ?? globalThis.fetch.bind(globalThis)
    this.token = token
    this.maxRetries = maxRetries
    this.endpoint =
      endpoint ?? `${API_BASE}/accounts/${accountId}/d1/database/${databaseId}/query`
  }

  /** @returns {Promise<Array<{results: any[], meta: object}>>} one entry per statement */
  async _send(body) {
    let lastError

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      if (attempt > 0) {
        // The global Cloudflare API rate limit applies here, and indexing sends
        // many batches in quick succession. Back off rather than hammer it.
        const delay = Math.min(2 ** attempt * 250, 8000)
        await new Promise((r) => setTimeout(r, delay))
      }

      let response
      try {
        response = await this.fetch(this.endpoint, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${this.token}`,
          },
          body: JSON.stringify(body),
        })
      } catch (err) {
        lastError = err
        continue
      }

      if (response.status === 429 || response.status >= 500) {
        lastError = new D1HttpError(`D1 API responded ${response.status}`, {
          status: response.status,
        })
        continue
      }

      const payload = await response.json().catch(() => null)

      if (!response.ok || !payload?.success) {
        // A 4xx other than 429 is a configuration or SQL problem; retrying it
        // just burns rate limit.
        throw new D1HttpError(
          payload?.errors?.map((e) => e.message).join('; ') ||
            `D1 API responded ${response.status}`,
          { status: response.status, errors: payload?.errors }
        )
      }

      return payload.result ?? []
    }

    throw lastError ?? new D1HttpError('D1 API unreachable')
  }

  prepare(sql) {
    return new D1HttpPreparedStatement(this, sql)
  }

  async batch(statements) {
    const results = await this._send({
      batch: statements.map((s) => ({ sql: s.sql, params: s.params })),
    })
    return results.map((r) => ({ success: true, meta: r.meta ?? {} }))
  }
}

export default D1HttpClient
