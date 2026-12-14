import React, { useCallback, useEffect, useRef, useState } from 'react'

/**
 * The Publish screen.
 *
 * Saves commit to `content` and build nothing. This is where the owner decides
 * to put them live, which fast-forwards `main` and triggers exactly one build.
 *
 * Written for someone non-technical: it says what will happen in plain words,
 * names the pages that will change, and never shows a git concept. The word
 * "branch" does not appear.
 */

type Status = 'clean' | 'dirty' | 'publishing' | 'failed'

interface PublishInfo {
  status: Status
  updatedAt: number
  publishedSha: string | null
  error: string | null
  files: string[]
  commits: number
  diverged: boolean
  checkFailed: string | null
  startedAt?: number | null
  buildSha?: string
}

const API = '/api/tina/publish'

/** `content/pages/home.md` → `home` — editors think in pages, not paths. */
const pageName = (path: string) => {
  const file = path.split('/').pop() ?? path
  return file.replace(/\.(md|mdx|json)$/, '')
}

const isImage = (path: string) => /\.(png|jpe?g|webp|avif|gif|svg)$/i.test(path)

const timeAgo = (ts: number) => {
  if (!ts) return null
  const mins = Math.round((Date.now() - ts) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'} ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? '' : 's'} ago`
  const days = Math.round(hrs / 24)
  return `${days} day${days === 1 ? '' : 's'} ago`
}

export const PublishScreen: React.FC<{ close?: () => void }> = () => {
  const [info, setInfo] = useState<PublishInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [requestError, setRequestError] = useState<string | null>(null)
  const polling = useRef<ReturnType<typeof setInterval> | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch(API)
      if (!res.ok) throw new Error(`Could not read publish status (${res.status})`)
      setInfo(await res.json())
      setRequestError(null)
    } catch (err: any) {
      setRequestError(err?.message ?? 'Could not read publish status')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  /**
   * Poll only while publishing. A build takes two or three minutes and the owner
   * will be watching this screen; polling when idle would be pointless traffic
   * through an authenticated endpoint.
   */
  useEffect(() => {
    if (info?.status === 'publishing' && !polling.current) {
      polling.current = setInterval(load, 4000)
    }
    if (info?.status !== 'publishing' && polling.current) {
      clearInterval(polling.current)
      polling.current = null
    }
    return () => {
      if (polling.current) {
        clearInterval(polling.current)
        polling.current = null
      }
    }
  }, [info?.status, load])

  const publish = async () => {
    setInfo((prev) => (prev ? { ...prev, status: 'publishing' } : prev))
    try {
      const res = await fetch(API, { method: 'POST' })
      const body = await res.json().catch(() => ({}))
      // 409 means another publish already holds the claim — reload rather than
      // surface a conflict the owner cannot act on.
      if (!res.ok && res.status !== 409) {
        setRequestError(body?.error ?? `Publish failed (${res.status})`)
      }
    } catch (err: any) {
      setRequestError(err?.message ?? 'Publish failed')
    } finally {
      load()
    }
  }

  if (loading) return <Shell><p style={S.muted}>Checking for changes…</p></Shell>

  if (requestError && !info) {
    return (
      <Shell>
        <Banner tone="error" title="Could not check for changes">{requestError}</Banner>
      </Shell>
    )
  }

  const s = info!
  const busy = s.status === 'publishing'

  /**
   * A publish now stays `publishing` until the new build is observed serving,
   * so a failed build would otherwise sit here silently until the 10-minute
   * stale claim expires. After six minutes, say so: a normal publish takes two
   * or three, even for a site of a hundred-odd pages and several hundred
   * images (whose local build alone is about 80 seconds).
   */
  const slow = busy && !!s.startedAt && Date.now() - s.startedAt > 6 * 60 * 1000
  const hasChanges = s.status !== 'clean' || s.files.length > 0

  return (
    <Shell>
      {s.checkFailed && (
        <Banner tone="error" title="Could not check your changes">
          {s.checkFailed} Nothing is lost — please try again shortly, and tell
          your developer if it keeps happening.
        </Banner>
      )}

      {s.diverged && (
        <Banner tone="error" title="Publishing is blocked">
          Someone has changed the live site outside this editor. Your developer
          needs to sort this out before you can publish — nothing you have saved
          is lost.
        </Banner>
      )}

      {s.status === 'failed' && !s.diverged && (
        <Banner tone="error" title="The last publish did not work">
          {s.error ?? 'Something went wrong.'}
          {/* A build that failed is not fixed by publishing again, and the
              message already says who to tell. */}
          {!/did not go live/.test(s.error ?? '') && ' You can try again.'}
        </Banner>
      )}

      {requestError && <Banner tone="error" title="Something went wrong">{requestError}</Banner>}

      {busy && !slow && (
        <Banner tone="busy" title="Publishing…">
          Your changes are going live now. This usually takes two or three minutes.
          You can leave this page — it will finish on its own.
        </Banner>
      )}

      {busy && slow && (
        <Banner tone="warn" title="Still publishing">
          This is taking longer than usual. Your changes are saved and nothing
          is lost. If it has not finished in a few more minutes, tell your
          developer.
        </Banner>
      )}

      {!busy && !hasChanges && !s.checkFailed && (
        <Banner tone="ok" title="Everything is published">
          Your live site matches what you see here.
          {s.updatedAt ? ` Last published ${timeAgo(s.updatedAt)}.` : ''}
        </Banner>
      )}

      {!busy && hasChanges && (
        <Banner tone="warn" title="You have changes that are not live yet">
          Saved changes stay private until you publish them.
        </Banner>
      )}

      {/* Above the list, not below it: a first publish of a whole site can list
          so many items that it pushes the button off the screen with no way to
          scroll to it. */}
      <div style={{ marginTop: 16 }}>
        <button
          onClick={publish}
          disabled={busy || !hasChanges || s.diverged || !!s.checkFailed}
          style={{
            ...S.button,
            ...(busy || !hasChanges || s.diverged || s.checkFailed ? S.buttonDisabled : {}),
          }}
        >
          {busy ? 'Publishing…' : 'Publish changes'}
        </button>
        {!hasChanges && !busy && (
          <span style={{ ...S.muted, marginLeft: 12 }}>Nothing to publish right now.</span>
        )}
      </div>
      {s.files.length > 0 && (
        <section style={{ marginTop: 24 }}>
          <h3 style={S.h3}>
            What will go live ({s.files.length} {s.files.length === 1 ? 'item' : 'items'})
          </h3>
          <ul style={S.list}>
            {s.files.map((f) => (
              <li key={f} style={S.item}>
                <span style={S.badge}>{isImage(f) ? 'Image' : 'Page'}</span>
                <span>{isImage(f) ? f.split('/').pop() : pageName(f)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Shell>
  )
}

const Shell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={S.shell}>
    <h2 style={S.h2}>Publish</h2>
    <p style={S.muted}>
      Changes you save are kept private until you publish them. Publishing
      rebuilds your live website, which takes two or three minutes.
    </p>
    <div style={{ marginTop: 20 }}>{children}</div>
  </div>
)

const TONES = {
  ok: { bg: '#ECFDF5', border: '#A7F3D0', fg: '#065F46' },
  warn: { bg: '#FFFBEB', border: '#FDE68A', fg: '#92400E' },
  error: { bg: '#FEF2F2', border: '#FECACA', fg: '#991B1B' },
  busy: { bg: '#EFF6FF', border: '#BFDBFE', fg: '#1E40AF' },
}

const Banner: React.FC<{
  tone: keyof typeof TONES
  title: string
  children: React.ReactNode
}> = ({ tone, title, children }) => {
  const t = TONES[tone]
  return (
    <div style={{ background: t.bg, border: `1px solid ${t.border}`, color: t.fg, ...S.banner }}>
      <strong style={{ display: 'block', marginBottom: 4 }}>{title}</strong>
      <span>{children}</span>
    </div>
  )
}

const S: Record<string, React.CSSProperties> = {
  // The screen scrolls, and the list scrolls inside it, whatever Tina's own
  // container does with overflow.
  shell: { padding: 32, maxWidth: 720, fontFamily: 'system-ui, sans-serif', height: '100%', overflowY: 'auto', boxSizing: 'border-box' },
  h2: { fontSize: 24, fontWeight: 600, margin: 0 },
  h3: { fontSize: 14, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4, color: '#6B7280', margin: '0 0 10px' },
  muted: { color: '#6B7280', fontSize: 14, lineHeight: 1.5, margin: '8px 0 0' },
  banner: { borderRadius: 8, padding: '14px 16px', fontSize: 14, lineHeight: 1.5, marginBottom: 12 },
  list: { listStyle: 'none', padding: 0, margin: 0, border: '1px solid #E5E7EB', borderRadius: 8, maxHeight: '50vh', overflowY: 'auto' },
  item: { display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderBottom: '1px solid #F3F4F6', fontSize: 14 },
  badge: { fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4, color: '#6B7280', background: '#F3F4F6', borderRadius: 4, padding: '2px 6px' },
  button: { background: '#2F4F4F', color: '#fff', border: 0, borderRadius: 8, padding: '11px 20px', fontSize: 15, fontWeight: 600, cursor: 'pointer' },
  buttonDisabled: { background: '#D1D5DB', color: '#6B7280', cursor: 'not-allowed' },
}

export default PublishScreen
