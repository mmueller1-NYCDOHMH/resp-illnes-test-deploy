// src/utils/pathUtils.js

// NEXT_PUBLIC_BASE_PATH is set in next.config.js: "" in dev/Netlify,
// "/assets/doh/respiratory-illness-data" on the agency host.
const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";

/** "assets/logo.svg" → "<base>/assets/logo.svg" */
export const resolveAsset = (path) =>
  path ? `${BASE}/${path.replace(/^\/+/, "")}` : "";

/**
 * Same as resolveAsset, for content files (markdown, JSON). Some callers pass
 * an already-resolved path, so a doubled base path is collapsed.
 */
export const resolveContentPath = (path) =>
  path
    ? resolveAsset(path).replace(/(\/assets\/doh\/respiratory-illness-data){2,}/, "$1")
    : "";
