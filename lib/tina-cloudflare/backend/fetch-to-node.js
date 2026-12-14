/**
 * Adapts Tina's Node-style backend handler to the Fetch API that Astro on
 * Cloudflare Workers provides.
 *
 * `TinaNodeBackend` returns `async (req, res) => void` written against Node's
 * http objects. Workers has no such objects. Rather than reach for a general
 * Node-compat http shim, this implements exactly the surface Tina touches,
 * enumerated from @tinacms/datalayer's source:
 *
 *   req: url, method, headers, body        (4 properties)
 *   res: statusCode, write(), end()        (3 members)
 *
 * That is the whole contract. Keeping the shim to it means we can read it in
 * one sitting and it has no hidden behaviour — which matters, because this sits
 * directly in the authenticated write path to the site's git repository.
 *
 * If a future Tina version reaches for res.setHeader() or streams a response,
 * this will fail loudly at that call rather than silently misbehave.
 */

/**
 * @param {Function} handler  the value returned by TinaNodeBackend(...)
 * @returns {(request: Request) => Promise<Response>}
 */
export function fetchHandlerFor(handler) {
  return async function handleFetch(request) {
    const url = new URL(request.url)

    // Tina explicitly requires req.body to be ALREADY PARSED — it checks
    // req.body.query and logs "make sure you have a body parser set up" if it
    // is missing. Only POST carries a body on these routes.
    let body
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      const raw = await request.text()
      if (raw) {
        try {
          body = JSON.parse(raw)
        } catch {
          return Response.json({ error: 'Invalid JSON body' }, { status: 400 })
        }
      }
    }

    const req = {
      // Tina does `req.url.startsWith('/') ? req.url.slice(1) : req.url` and
      // then `new URL(path, 'http://' + req.headers.host)`, so this must be the
      // path plus search, not the absolute URL.
      url: url.pathname + url.search,
      method: request.method,
      headers: Object.fromEntries(request.headers),
      body,
    }

    const chunks = []
    let settle
    const finished = new Promise((resolve) => {
      settle = resolve
    })

    const res = {
      statusCode: 200,
      write(chunk) {
        if (chunk != null) chunks.push(typeof chunk === 'string' ? chunk : String(chunk))
        return true
      },
      end(chunk) {
        if (chunk != null) chunks.push(typeof chunk === 'string' ? chunk : String(chunk))
        settle()
        return this
      },
    }

    // Tina calls res.end() synchronously before returning, so either signal is
    // sufficient — but a route that returns WITHOUT ending would hang the
    // request forever if we only awaited `finished`. Race them directly; note
    // that chaining the handler onto `finished` (rather than racing) would
    // reintroduce exactly that hang, since both branches would then wait on the
    // same unresolved promise.
    await Promise.race([finished, Promise.resolve(handler(req, res))])

    // Guard against a status Tina left undefined — see the errorCode note in
    // auth/cloudflare-access.js. `new Response` throws on an invalid status,
    // which would turn a 401 into a 500.
    const status =
      Number.isInteger(res.statusCode) && res.statusCode >= 200 && res.statusCode <= 599
        ? res.statusCode
        : 500

    return new Response(chunks.join('') || null, {
      status,
      headers: { 'content-type': 'application/json' },
    })
  }
}

export default fetchHandlerFor
