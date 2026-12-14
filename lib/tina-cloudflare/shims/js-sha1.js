/**
 * Drop-in replacement for js-sha1@0.6.0, aliased in at bundle time for Workers.
 *
 * WHY THIS EXISTS
 * js-sha1 resolves its config object as:
 *
 *     var root = typeof window === 'object' ? window : {}
 *     var NODE_JS = !root.JS_SHA1_NO_NODE_JS && typeof process === 'object' && process.versions.node
 *
 * Workers has no `window`, so `root` is a throwaway `{}` and the library's own
 * `JS_SHA1_NO_NODE_JS` opt-out is unreachable — you cannot set a property on an
 * object it creates internally. With `nodejs_compat` enabled, `process.versions.node`
 * IS present, so NODE_JS is true and the module runs:
 *
 *     var crypto = eval("require('crypto')")
 *
 * which Workers rejects with "Code generation from strings disallowed".
 *
 * The alternatives were worse: defining a global `window` to unlock the opt-out
 * would make every other library in the bundle believe it is in a browser.
 *
 * @tinacms/graphql only ever calls `sha.hex(string)` (4 call sites, all hashing
 * folder/collection names for index keys). The other output types are provided
 * for parity so a future Tina version doesn't fail silently.
 *
 * Output is verified identical to node:crypto's SHA-1 — see test/sha1.js.
 */
import { sha1 } from '@noble/hashes/legacy.js'
import { bytesToHex } from '@noble/hashes/utils.js'

const encode = (message) =>
  typeof message === 'string'
    ? new TextEncoder().encode(message)
    : message instanceof ArrayBuffer
      ? new Uint8Array(message)
      : message

const hex = (message) => bytesToHex(sha1(encode(message)))
const array = (message) => Array.from(sha1(encode(message)))
const arrayBuffer = (message) => sha1(encode(message)).buffer

const api = hex
api.hex = hex
api.array = array
api.digest = array
api.arrayBuffer = arrayBuffer

// js-sha1 exposes an incremental API. Tina does not use it; fail loudly rather
// than return a wrong hash if that ever changes.
api.create = () => {
  throw new Error(
    'js-sha1 shim: incremental create()/update() is not implemented. ' +
      'Add it in shims/js-sha1.js if Tina starts using it.'
  )
}
api.update = api.create

export default api
