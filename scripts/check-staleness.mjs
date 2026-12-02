// Self-check for the "hide stale section" rule. Run: npm test
import assert from "node:assert/strict";
import { isParagraphDataStale, DEFAULT_STALE_DAYS } from "../src/utils/staleness.js";

const metric = "Respiratory panel results";
const now = new Date(2026, 11, 2); // Dec 2, 2026
const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const row = (daysOld, m = metric) =>
  ({ metric: m, date: iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysOld)) });
const opts = { uploadDate: now };

assert.equal(DEFAULT_STALE_DAYS, 21);
assert.equal(isParagraphDataStale([row(20)], opts), false, "20 days old shows");
assert.equal(isParagraphDataStale([row(22)], opts), true, "22 days old hides");
assert.equal(isParagraphDataStale([], opts), true, "no rows hides");
assert.equal(isParagraphDataStale(undefined, opts), true, "missing data hides");
assert.equal(isParagraphDataStale([row(1, "Other metric")], opts), true, "other metrics don't count");
assert.equal(isParagraphDataStale([row(40), row(3)], opts), false, "newest row wins");

console.log("staleness checks passed");
