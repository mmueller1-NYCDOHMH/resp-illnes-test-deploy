/**
 * WastewaterVariantChart
 *
 * Highlight table (heatmap) of SARS-CoV-2 wastewater variant proportions,
 * per the design agreed with RPU/PHL (thread "COVID wastewater variants -
 * medium-term", Oct–Nov 2026; prototype: mmontesanonyc vis-display-sandbox
 * variants-heatmap.html):
 *  - one row per lineage, one column per week
 *  - rows sorted by the latest week's value (highest first), "Other" pinned last
 *  - cell color = proportion (sqrt-scaled COVID purples)
 *  - searchable by lineage name
 *  - sticky lineage column, weeks scroll horizontally on narrow screens
 *
 * Data: DATA_PATHS.wastewater, metric === "SARS-CoV-2 variants". RPU groups
 * lineages under 10% in every week into "Other" upstream. A week with no
 * sequencing comes through as empty/NA values (or, in older files, a
 * "No data this week"/"No sequencing data" placeholder row) and is shown as
 * "–", distinct from a real 0%.
 */

import React, { useEffect, useId, useMemo, useState } from "react";
import { loadCSVData } from "../../utils/loadCSVData";
import ChartFooter from "./ChartFooter";
import { tokens } from "../../styles/tokens";
import { DATA_PATHS } from "../../views/config/Data.config";
import { BASE_AXIS_LABEL_CONFIG } from "../../utils/vegaTheme";

const { colors, typography } = tokens;

const METRIC_NAME = "SARS-CoV-2 variants";
const NO_DATA_LABELS = new Set(["No data this week", "No sequencing data"]);
const OTHER_LABEL = "Other";

// White → COVID purples (tokens.colorScales.covid), same ramp as the prototype.
const RAMP = ["#ffffff", "#F8F1FC", "#EDE0F5", "#DEC4EF", "#BC6AE8", "#A020C8", "#8739B7", "#520583", "#1F003D"]
  .map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));

export function cellColor(v, max) {
  const t = Math.sqrt(Math.max(0, v) / (max || 1)) * (RAMP.length - 1);
  const i = Math.min(Math.floor(t), RAMP.length - 2);
  const f = t - i;
  const c = RAMP[i].map((a, k) => Math.round(a + (RAMP[i + 1][k] - a) * f));
  const lum = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  return { bg: `rgb(${c.join(",")})`, fg: lum < 140 ? colors.white : colors.gray900 };
}

const weekLabel = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
const fmt = (v) => (v == null ? "–" : `${v.toFixed(1)}%`);

/** rows → { dates, variants: [{ name, values[] }], max }, sorted per spec. */
export function buildTable(rows) {
  const noDataDates = new Set(
    rows.filter((r) => NO_DATA_LABELS.has(r.submetric)).map((r) => r.date?.getTime())
  );
  const real = rows.filter((r) => r.submetric && !NO_DATA_LABELS.has(r.submetric) && r.date);
  const times = [...new Set(rows.map((r) => r.date?.getTime()).filter(Number.isFinite))].sort((a, b) => a - b);

  const lookup = new Map(real.map((r) => [`${r.submetric}|${r.date.getTime()}`, r.valueNum]));
  const names = [...new Set(real.map((r) => r.submetric))];
  const variants = names.map((name) => ({
    name,
    values: times.map((t) => (noDataDates.has(t) ? null : lookup.get(`${name}|${t}`) ?? null)),
  }));

  // Sort on the latest week that has any sequencing data (a no-data latest week is all nulls).
  let last = times.length - 1;
  while (last > 0 && variants.every((v) => v.values[last] == null)) last--;
  variants.sort((a, b) => {
    if (a.name === OTHER_LABEL) return 1;
    if (b.name === OTHER_LABEL) return -1;
    return (b.values[last] ?? -1) - (a.values[last] ?? -1);
  });

  const max = Math.max(1, ...variants.flatMap((v) => v.values.filter((x) => x != null)));
  return { dates: times.map((t) => new Date(t)), variants, max };
}

// PNG/copy-image export: the on-screen table isn't a Vega view, so build an
// equivalent Vega-Lite heatmap with the same precomputed colors (scale: null).
function buildExportSpec({ dates, variants, max }) {
  if (!variants.length) return null;
  const weeks = dates.map(weekLabel);
  const values = variants.flatMap(({ name, values }) =>
    values.map((v, i) => {
      const c = v == null ? { bg: colors.gray200, fg: colors.gray600 } : cellColor(v, max);
      return { variant: name, week: weeks[i], label: fmt(v), bg: c.bg, fg: c.fg };
    })
  );
  const axis = { ...BASE_AXIS_LABEL_CONFIG, title: null, domain: false, ticks: false, labelAngle: 0 };
  return {
    background: colors.white,
    data: { values },
    width: weeks.length * 58,
    height: variants.length * 28,
    encoding: {
      x: { field: "week", type: "ordinal", sort: weeks, axis: { ...axis, orient: "top" } },
      y: { field: "variant", type: "nominal", sort: variants.map((v) => v.name), axis: { ...axis, labelFont: typography.heading } },
    },
    layer: [
      { mark: { type: "rect", stroke: colors.white, strokeWidth: 1 }, encoding: { color: { field: "bg", type: "nominal", scale: null } } },
      {
        mark: { type: "text", fontSize: 11, font: typography.body },
        encoding: { text: { field: "label" }, color: { field: "fg", type: "nominal", scale: null } },
      },
    ],
    config: { view: { stroke: null } },
  };
}

const WastewaterVariantChart = ({ onExportSpec, uploadDate }) => {
  const [allData, setAllData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState("");
  const searchId = useId();

  useEffect(() => {
    loadCSVData(DATA_PATHS.wastewater)
      .then((rows) => {
        setAllData(rows.filter((d) => d.metric === METRIC_NAME));
        setLoading(false);
      })
      .catch((err) => {
        console.error("[WastewaterVariantChart] CSV load failed:", err);
        setError(true);
        setLoading(false);
      });
  }, []);

  const table = useMemo(() => buildTable(allData), [allData]);

  useEffect(() => {
    onExportSpec?.(() => buildExportSpec(table));
  }, [onExportSpec, table]);

  if (loading) {
    return <div className="flex items-center justify-center h-48 text-md font-body text-[var(--gray-400)]">Loading variant data…</div>;
  }
  if (error) {
    return <div className="flex items-center justify-center h-48 text-md font-body text-[var(--gray-500)]">Variant data could not be loaded.</div>;
  }
  if (!table.variants.length) return null;

  const q = query.trim().toLowerCase();
  const shown = q ? table.variants.filter((v) => v.name.toLowerCase().includes(q)) : table.variants;
  const hasNull = table.variants.some((v) => v.values.includes(null));

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2 text-sm font-body text-[var(--gray-700)]" aria-hidden="true">
          <span>0%</span>
          <span
            className="inline-block h-3 w-32 rounded-sm border border-[var(--gray-300)]"
            style={{ background: `linear-gradient(to right, ${[0, 0.25, 0.5, 0.75, 1].map((f) => cellColor(f * f * table.max, table.max).bg).join(",")})` }}
          />
          <span>{Math.round(table.max)}%</span>
        </div>
        <label htmlFor={searchId} className="flex items-center gap-2 text-sm font-body text-[var(--gray-700)]">
          Search
          <input
            id={searchId}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter variants…"
            className="border border-[var(--gray-300)] rounded-md px-2 py-1 text-sm"
          />
        </label>
      </div>

      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Variant proportions table, scrollable">
        <table className="border-collapse text-sm font-body w-full">
          <caption className="sr-only">
            Proportion of SARS-CoV-2 variants in NYC wastewater by week ending date. Sorted by the most recent week; Other is listed last.
          </caption>
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-[1] bg-white text-left font-semibold px-2 py-1 border-b border-[var(--gray-300)]">
                Variant
              </th>
              {table.dates.map((d) => (
                <th key={d.getTime()} scope="col" className="font-semibold px-2 py-1 whitespace-nowrap border-b border-[var(--gray-300)]">
                  {weekLabel(d)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map(({ name, values }) => (
              <tr key={name}>
                <th scope="row" className="sticky left-0 z-[1] bg-white text-left font-semibold px-2 py-1 whitespace-nowrap">
                  {name}
                </th>
                {values.map((v, i) => {
                  const c = v == null ? { bg: "var(--gray-200)", fg: "var(--gray-600)" } : cellColor(v, table.max);
                  return (
                    <td
                      key={i}
                      className="text-center px-2 py-1 whitespace-nowrap border border-white tabular-nums"
                      style={{ background: c.bg, color: c.fg }}
                      aria-label={v == null ? "No data" : undefined}
                    >
                      {fmt(v)}
                    </td>
                  );
                })}
              </tr>
            ))}
            {!shown.length && (
              <tr>
                <td colSpan={table.dates.length + 1} className="px-2 py-3 text-[var(--gray-500)]">No variants match “{query}”.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <ChartFooter
        footnote={`Column dates are week ending.${hasNull ? " – indicates no sequencing data that week." : ""}`}
        uploadDate={uploadDate}
      />
    </div>
  );
};

export default WastewaterVariantChart;
