// Content is split by domain for easier editing.
// All keys are merged here so getText("overview.title") keeps working unchanged.
// To add a new domain file: import it below and add it to `bundled`.
import nav        from "../content/text/nav.json";
import overview   from "../content/text/overview.json";
import dataPages  from "../content/text/data-pages.json";
import about      from "../content/text/about.json";
import bundledFooterLinks from "../data/footerLinks.json";
import bundledAboutCards  from "../data/aboutCards.json";
import { isRemoteContent, remoteRepoUrl, fetchRemote } from "./contentSource";

// name → { path in the repo, copy compiled into this build }
const bundled = {
  nav:         { path: "src/content/text/nav.json",        data: nav },
  overview:    { path: "src/content/text/overview.json",   data: overview },
  dataPages:   { path: "src/content/text/data-pages.json", data: dataPages },
  about:       { path: "src/content/text/about.json",      data: about },
  footerLinks: { path: "src/data/footerLinks.json",        data: bundledFooterLinks },
  aboutCards:  { path: "src/data/aboutCards.json",         data: bundledAboutCards },
};
const TEXT_PARTS = ["nav", "overview", "dataPages", "about"];

// Current copy. Starts as the bundled files; in GITHUB mode
// loadRemoteContent() swaps in the repo's latest version.
const current = Object.fromEntries(
  Object.entries(bundled).map(([name, { data }]) => [name, data])
);

const text = {};
const rebuildText = () => {
  for (const k of Object.keys(text)) delete text[k];
  for (const part of TEXT_PARTS) Object.assign(text, current[part]);
};
rebuildText();

export const getFooterLinks = () => current.footerLinks;
export const getAboutCards  = () => current.aboutCards;

let remoteLoad = null;
/**
 * GITHUB mode only (see contentSource.js): fetch the latest text JSON from
 * the repo and swap it in. Resolves to true when anything differs from what
 * is currently shown, so the caller can re-render. Any file that fails to
 * load or parse keeps its bundled copy. No-op (false) in LOCAL mode.
 */
export function loadRemoteContent() {
  if (!isRemoteContent) return Promise.resolve(false);
  if (!remoteLoad) {
    remoteLoad = Promise.all(
      Object.entries(bundled).map(async ([name, { path }]) => {
        try {
          const data = await fetchRemote(remoteRepoUrl(path), { as: "json" });
          if (!data || typeof data !== "object") return false;
          if (JSON.stringify(data) === JSON.stringify(current[name])) return false;
          current[name] = data;
          return true;
        } catch (err) {
          console.warn(`[content] Using bundled ${path} (${err.message})`);
          return false;
        }
      })
    ).then((changes) => {
      const changed = changes.some(Boolean);
      if (changed) rebuildText();
      return changed;
    });
  }
  return remoteLoad;
}

export const getText = (path, fallback = path) => {
  const result = path.split(".").reduce((acc, key) => acc?.[key], text);
  if (result === undefined) {
    console.warn(`[getText] Missing text key: ${path}`);
  }
  return result ?? fallback;
};

/**
 * Replace {token} placeholders in a string with values from a variables map.
 */
export const interpolateTokens = (value, vars = {}) => {
  if (typeof value !== "string") return value;
  return value.replace(/{(\w+)}/g, (_, key) => vars[key] ?? `{${key}}`);
};

/**
 * Deep-clone an object, replacing all string values that contain {token}
 * placeholders with their resolved counterparts.
 */
export const interpolateObject = (obj, vars = {}) =>
  JSON.parse(JSON.stringify(obj), (_, v) => interpolateTokens(v, vars));

/**
 * Resolve a text key or raw string with optional variable interpolation.
 * If `input` looks like a dotted key (e.g. "page.section.title"), it is
 * first looked up via getText before interpolation.
 */
export const resolveText = (input, variables = {}) => {
  const raw =
    typeof input === "string" && input.includes(".") ? getText(input) : input;
  return typeof raw === "string"
    ? raw.replace(/{(\w+)}/g, (_, key) => variables[key] ?? `{${key}}`)
    : raw;
};

/**
 * HTML-injecting resolver for StatGrid summary text.
 * Wraps each interpolated value in <span class="dynamic-label">.
 * Used with dangerouslySetInnerHTML.
 */
export const resolveHTMLLabels = (input, vars = {}) => {
  if (typeof input !== "string") return input;
  return input.replace(/{(\w+)}/g, (_, key) => {
    const raw = vars[key];
    const val =
      raw === null || raw === undefined || raw === "null" || raw === "undefined"
        ? ""
        : String(raw);
    const cleaned = val.replace(/\bnull\b|\bundefined\b/gi, "").replace(/\s+/g, " ").trim();
    return `<span class="dynamic-label">${cleaned}</span>`;
  });
};

/**
 * HTML-injecting resolver for DataPageLayout headers.
 * Key-aware injection:
 *  - "virus" → plain cleaned string (no wrapper)
 *  - "trend" → <span class="trend-text trend-{dir} bg-highlight">
 *  - other   → <span class="dynamic-text">
 * Used with dangerouslySetInnerHTML.
 */
export const resolvePageHTML = (input, vars = {}) => {
  if (typeof input !== "string") return input;
  return input.replace(/{(\w+)}/g, (_, key) => {
    const raw = vars[key];
    let val =
      raw === null || raw === undefined || raw === "null" || raw === "undefined"
        ? ""
        : String(raw);
    if (key === "virus")
      return val.replace(/\bnull\b|\bundefined\b/gi, "").replace(/\s+/g, " ").trim();
    if (key === "trend") {
      val = val.replace(/\bnull\b|\bundefined\b/gi, "").replace(/\s+/g, " ").trim();
      return `<span class="trend-text trend-${vars.trendDirection || "neutral"} bg-highlight">${val}</span>`;
    }
    val = val.replace(/\bnull\b|\bundefined\b/gi, "").replace(/\s+/g, " ").trim();
    return `<span class="dynamic-text">${val}</span>`;
  });
};
