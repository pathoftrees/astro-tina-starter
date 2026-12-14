/*
 * Listens for clicks on the document, not on each element. The CMS editor
 * re-renders a page's sections from the server when it opens a page and after
 * edits, replacing these elements: listeners on the originals were lost, so in
 * the editor preview every service panel showed stacked and the tabs did
 * nothing. Delegated listeners survive a re-render.
 *
 * Loaded on every page through src/blocks/registry.client.ts, so a section
 * newly added in the editor works before the page is reloaded.
 */

/**
 * Click-to-play. Nothing from YouTube loads with the page; pressing
 * play swaps the still frame for the youtube-nocookie player, autoplaying.
 * Without this script the frame is an ordinary link to the video.
 */
document.addEventListener('click', (event) => {
  const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a.vid__play[data-video-id]')
  if (!link) return
  const id = link.dataset.videoId
  if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) return
  event.preventDefault()
  const iframe = document.createElement('iframe')
  iframe.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`
  iframe.title = link.dataset.videoTitle || 'Video'
  iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture'
  iframe.allowFullscreen = true
  iframe.className = 'vid__iframe'
  link.replaceWith(iframe)
})
