/**
 * Where the UI is mounted inside the app: `<prefix>/web/`.
 *
 * The trailing slash is load-bearing. A document's relative URLs resolve
 * against its own URL, so the UI is only served from the directory form; the
 * slash-less form redirects here (see createApp).
 *
 * Shared because the Vite dev server serves the UI from this path and the
 * backend proxies to it, so the two cannot disagree about where it lives.
 */
export const WEB_BASE_URL = "/web/";
