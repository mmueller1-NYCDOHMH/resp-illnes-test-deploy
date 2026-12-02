// src/utils/contentSource.js
//
// Where editable copy (markdown + text JSON) is loaded from.
//
//   LOCAL  (default) — the files shipped with the build: public/content/*.md
//                      is fetched from this site, and src/content/text/*.json
//                      + src/data/*.json are compiled into the bundle.
//                      Always used by `next dev`.
//
//   GITHUB           — the same files are fetched straight from the GitHub
//                      repo at page load, so a commit updates the live site
//                      without rebuilding or re-uploading anything.
//                      Enabled only when a production build is made with
//                      NEXT_PUBLIC_CONTENT_BASE_URL set to the repo's raw
//                      root, e.g.
//                      https://raw.githubusercontent.com/<org>/<repo>/main/
//
// In GITHUB mode the bundled copies stay in the build as a fallback, so the
// site still renders if GitHub is unreachable.

const RAW_BASE =
  process.env.NODE_ENV === 'production'
    ? (process.env.NEXT_PUBLIC_CONTENT_BASE_URL || '').trim()
    : '';

/** Repo raw root with a trailing slash, or "" in LOCAL mode. */
export const CONTENT_BASE_URL = RAW_BASE ? RAW_BASE.replace(/\/*$/, '/') : '';

export const isRemoteContent = Boolean(CONTENT_BASE_URL);

/** Full GitHub URL for a path relative to the repo root (null in LOCAL mode). */
export const remoteRepoUrl = (repoPath) =>
  isRemoteContent ? `${CONTENT_BASE_URL}${String(repoPath).replace(/^\/+/, '')}` : null;

/**
 * GitHub URL for a markdown path as used in page configs
 * ("content/modals/x.md", with or without a leading slash or the deploy
 * base path in front). Returns null in LOCAL mode or for other paths.
 */
export const remoteMarkdownUrl = (filePath) => {
  if (!isRemoteContent || !filePath || /^https?:\/\//i.test(filePath)) return null;
  const m = /(?:^|\/)(content\/.+)$/.exec(String(filePath));
  return m ? `${CONTENT_BASE_URL}public/${m[1]}` : null;
};

/** fetch() JSON/text with a timeout so a slow GitHub never hangs the page. */
export async function fetchRemote(url, { as = 'text', timeout = 4000 } = {}) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: 'no-cache' });
    if (!res.ok) throw new Error(`${res.status} for ${url}`);
    return as === 'json' ? await res.json() : await res.text();
  } finally {
    clearTimeout(id);
  }
}
