// src/utils/staleness.js
// Explicit .js extension so scripts/check-staleness.mjs can import this under plain Node.
import { parseLocalISO } from "./trendUtils.js";

/** Hide a data-driven section once its latest row is older than this many days. */
export const DEFAULT_STALE_DAYS = 21;

/**
 * True when `rows` has no `metricName` row newer than `staleDays` before
 * `uploadDate` (or now). Empty/missing data counts as stale.
 */
export function isParagraphDataStale(
  rows,
  {
    metricName = "Respiratory panel results",
    staleDays = DEFAULT_STALE_DAYS,
    uploadDate = null,
  } = {}
) {
  if (!rows || rows.length === 0) return true;

  const latest = rows
    .filter((r) => r.metric === metricName && r.date)
    .map((r) => parseLocalISO(r.date))
    .filter((d) => d && !Number.isNaN(d.getTime()))
    .sort((a, b) => b - a)[0];

  if (!latest) return true;

  const referenceTime = uploadDate ? new Date(uploadDate).getTime() : Date.now();
  if (!referenceTime || Number.isNaN(referenceTime)) return true;

  return (referenceTime - latest.getTime()) / (1000 * 60 * 60 * 24) > staleDays;
}
