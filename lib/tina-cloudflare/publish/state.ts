/**
 * Publish state for the draft/publish workflow.
 *
 * BRANCH MODEL
 *   content  — TinaCMS commits here, one commit per save. No builds.
 *   main     — the production branch. Nothing pushes to it except Publish.
 *   Publish  — fast-forwards main to content: one push, one build.
 *
 * `main` is therefore a precise record of what was actually live and when,
 * and which batch of `content` commits went out together.
 *
 * WHY A SEPARATE TABLE
 * This deliberately does NOT live in Tina's `kv` table. `indexContent()` calls
 * `contentLevel.clear()` when it swaps the index, so a deploy would wipe the
 * flag and the UI would silently claim everything is published.
 */

export type PublishStatus = 'clean' | 'dirty' | 'publishing' | 'failed'

export interface PublishState {
  status: PublishStatus
  updatedAt: number
  startedAt: number | null
  error: string | null
  publishedSha: string | null
}

/**
 * A publish that never reports back — a Worker eviction mid-request, say —
 * would otherwise leave `publishing` set forever and the button dead. After
 * this long, a new publish may take over.
 */
export const STALE_PUBLISH_MS = 10 * 60 * 1000

const TABLE = `CREATE TABLE IF NOT EXISTS publish_state (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  started_at INTEGER,
  error TEXT,
  published_sha TEXT
)`

const ROW = 'singleton'

export class PublishStateStore {
  private db: any

  // Plain assignment rather than a `constructor(private db)` parameter
  // property: Node's native TypeScript support is strip-only, and parameter
  // properties need real transformation. Avoiding them keeps these files
  // runnable with bare `node`, so the tests need no extra toolchain.
  constructor(db: any) {
    this.db = db
  }

  async init() {
    await this.db.prepare(TABLE).run()
    await this.db
      .prepare(
        `INSERT INTO publish_state (id, status, updated_at, started_at, error, published_sha)
         VALUES (?, 'clean', ?, NULL, NULL, NULL)
         ON CONFLICT(id) DO NOTHING`
      )
      .bind(ROW, Date.now())
      .run()
  }

  async get(): Promise<PublishState> {
    await this.init()
    const row = await this.db
      .prepare('SELECT status, updated_at, started_at, error, published_sha FROM publish_state WHERE id = ?')
      .bind(ROW)
      .first()

    return {
      status: (row?.status as PublishStatus) ?? 'clean',
      updatedAt: row?.updated_at ?? 0,
      startedAt: row?.started_at ?? null,
      error: row?.error ?? null,
      publishedSha: row?.published_sha ?? null,
    }
  }

  /**
   * Marks unpublished changes. Called on every content write and media upload.
   *
   * Deliberately does NOT interrupt an in-flight publish: a save landing while
   * a publish runs must stay dirty afterwards, because that save is not in the
   * commit being published. Overwriting `publishing` here would lose that and
   * the change would sit unpublished with the UI claiming otherwise.
   */
  async markDirty() {
    await this.init()
    await this.db
      .prepare(
        `UPDATE publish_state SET status = 'dirty', updated_at = ?
         WHERE id = ? AND status != 'publishing'`
      )
      .bind(Date.now(), ROW)
      .run()
  }

  /**
   * Compare-and-set claim on publishing. Returns false if another publish
   * already holds it — this is what prevents a double publish from a
   * double-clicked button or two open tabs.
   *
   * The claim is a single conditional UPDATE rather than read-then-write, so
   * two concurrent requests cannot both observe 'dirty' and both proceed.
   */
  async tryStartPublish(now = Date.now()): Promise<boolean> {
    await this.init()
    const res = await this.db
      .prepare(
        `UPDATE publish_state
            SET status = 'publishing', started_at = ?, updated_at = ?, error = NULL
          WHERE id = ?
            AND (status != 'publishing' OR started_at IS NULL OR started_at < ?)`
      )
      .bind(now, now, ROW, now - STALE_PUBLISH_MS)
      .run()

    return (res?.meta?.changes ?? 0) > 0
  }

  /**
   * Records which commit was published while REMAINING in `publishing`.
   * The publish completes only once that build is observed serving.
   */
  async recordPublishedSha(sha: string) {
    await this.db
      .prepare(
        `UPDATE publish_state SET published_sha = ?, updated_at = ?
          WHERE id = ? AND status = 'publishing'`
      )
      .bind(sha, Date.now(), ROW)
      .run()
  }

  async finishPublish(sha: string | null) {
    await this.db
      .prepare(
        `UPDATE publish_state
            SET status = 'clean', updated_at = ?, started_at = NULL, error = NULL, published_sha = ?
          WHERE id = ? AND status = 'publishing'`
      )
      .bind(Date.now(), sha, ROW)
      .run()
  }

  async failPublish(message: string) {
    await this.db
      .prepare(
        `UPDATE publish_state
            SET status = 'failed', updated_at = ?, started_at = NULL, error = ?
          WHERE id = ?`
      )
      // Truncated: this is surfaced in the admin UI, and a GitHub API error
      // body can be very long.
      .bind(Date.now(), message.slice(0, 500), ROW)
      .run()
  }
}
