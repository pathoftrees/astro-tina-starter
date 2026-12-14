/**
 * Stands up the D1 REST mock as a real HTTP server, so the actual `tinacms
 * build` indexing path can run against it end to end — real CLI, real
 * indexContent(), real D1HttpClient, real HTTP — with only the Cloudflare
 * network replaced.
 */
import { createServer } from 'node:http'
import { makeD1RestMock } from './d1-rest-mock.js'

const dbFile = process.argv[2] ?? '/tmp/tina-index-probe.sqlite'
const port = Number(process.argv[3] ?? 8910)
const mock = makeD1RestMock(dbFile)

const server = createServer(async (req, res) => {
  let body = ''
  for await (const chunk of req) body += chunk

  const response = await mock.fetch('http://local/query', { method: 'POST', body })
  const text = await response.text()
  res.writeHead(response.status, { 'content-type': 'application/json' })
  res.end(text)
})

server.listen(port, () => console.log(`d1-rest-mock listening on ${port} → ${dbFile}`))
process.on('SIGTERM', () => { server.close(); mock.close(); process.exit(0) })
