/**
 * ConfigDrivenPage
 *
 * Thin orchestrator.  Reads a page config object and wires together:
 *   - usePageState  (virus / view / dataType UI controls)
 *   - usePageData   (config hydration + CSV fetch)
 *   - DataPageLayout + TrendSummaryContainer
 *     (NOT TopControls — that component is dead code, see code-audit notes)
 *   - SectionRenderer per visible section
 *
 * All per-section data logic lives in useSectionData.
 * All render logic lives in ChartSection / CustomSection.
 * Section visibility filtering lives in sectionVisibility.js.
 */

'use client';

import React, { useRef, useState, useEffect } from "react";
import PropTypes from "prop-types";

import { usePageState } from "../hooks/usePageState";
import usePageData from "../hooks/usePageData";

import DataPageLayout from "./DataPageLayout";
import TrendSummaryContainer from "./TrendSummaryContainer";
import SectionRenderer from "./SectionRenderer";
import PageSidebar from "./PageSidebar";
import { getRankedJumpLinks } from "../../utils/rankFeaturedLinks";
import PageSkeleton from "./PageSkeleton";
import MarkdownRenderer from "../contentUtils/MarkdownRenderer";

import SeasonalBullet from "../bullets/SeasonalBullet";

import { isSectionVisible } from "../../utils/sectionVisibility";
import { getLatestWeek } from "../../utils/trendUtils";
import { getText, resolveText } from "../../utils/contentUtils";
import {
  exportVegaImage,
  copyVegaImageToClipboard,
  exportVegaSpecImage,
  copyVegaSpecImageToClipboard,
} from "../../utils/exportChartImage";
import componentRegistry from "../../utils/componentRegistry";
import { isParagraphDataStale, DEFAULT_STALE_DAYS } from "../../utils/staleness";
import { virusAccentColors } from "../../styles/tokens";

import {
  viewDisplayLabels,
  viewDisplayLabelsPreposition,
  virusDisplayLabelsArticle,
  virusLowercaseDisplay,
} from "../../utils/pageConstants";



// ── Main component ────────────────────────────────────────────────────────────

const ConfigDrivenPage = ({ config }) => {
  const { titleKey, subtitleKey, summary, controls = {} } =
    config;

  // ── UI state (virus, view, dataType toggles) ──────────────────────────────
  const pageState = usePageState(config.data, controls);
  const {
    activeVirus = "COVID-19",
    view = "visits",
    dataType = "ed",
    setDataType = () => {},
    setView = () => {},
    setVirus = () => {},
  } = pageState;

  // ── Virus accent color — sets --page-accent on <html> for global theming ──
  // Source of truth is virusAccentColors in tokens.js (colorScales[virus][2])
  useEffect(() => {
    const color = virusAccentColors[activeVirus] ?? "#1E40AF";
    document.documentElement.style.setProperty("--page-accent", color);
    return () => document.documentElement.style.removeProperty("--page-accent");
  }, [activeVirus]);

  // ── Warm the sidebar's Quick Links data ───────────────────────────────────
  // PERF: PageSidebar only mounts after the page's own data has loaded, so
  // its CSV fetches used to start in a second round-trip. Kicking the
  // (cached, de-duplicated) ranking off on mount runs them in parallel with
  // the page data instead.
  useEffect(() => {
    getRankedJumpLinks().catch(() => {});
  }, []);

  // ── Data hydration ────────────────────────────────────────────────────────
  const hydratedConfig = usePageData(config, { activeVirus, view, dataType });

  // ── Deep-link / hash scroll ───────────────────────────────────────────────
  // Tracks window.location.hash to scroll to section anchors set by the
  // sidebar Jump-to links and ProgressRail. Replaces useLocation().hash
  // from react-router-dom (next/navigation has no hash hook).
  const [hash, setHash] = useState('');
  useEffect(() => {
    const updateHash = () => setHash(window.location.hash);
    updateHash();
    window.addEventListener('hashchange', updateHash);
    return () => window.removeEventListener('hashchange', updateHash);
  }, []);

  useEffect(() => {
    if (!hydratedConfig || !hash) return;
    const id = hash.slice(1);
    // One rAF to let the section render commit, then scroll
    const raf = requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return () => cancelAnimationFrame(raf);
  }, [hydratedConfig, hash]);

  // ── Vega PNG export ───────────────────────────────────────────────────────
  const vegaViewRefs = useRef({});
  // Multi-panel small-multiples sections (e.g. WastewaterVariantChart's
  // per-variant grid) register a spec-getter here instead of a single view —
  // there's no one Vega view that represents "the whole grid" to hand to
  // exportVegaImage/copyVegaImageToClipboard. When a section has one, PNG/
  // copy-image use it (building a fresh combined spec each click, since
  // panel data/scale-mode can change) and fall back to vegaViewRefs
  // otherwise. See exportChartImage.js's renderSpecToCanvas.
  const vegaSpecGetterRefs = useRef({});

  const handleNewView = (sectionKey) => (vegaView) => {
    vegaViewRefs.current[sectionKey] = vegaView;
  };

  const handleNewExportSpec = (sectionKey) => (specGetter) => {
    vegaSpecGetterRefs.current[sectionKey] = specGetter;
  };

  const handleDownloadPNG = (sectionKey, fileName, title, subtitle) => () => {
    const specGetter = vegaSpecGetterRefs.current[sectionKey];
    const spec = specGetter?.();
    if (spec) {
      exportVegaSpecImage(spec, "png", fileName.slice(0, -4), { title, subtitle });
      return;
    }
    const vegaView = vegaViewRefs.current[sectionKey];
    if (vegaView) exportVegaImage(vegaView, "png", fileName.slice(0, -4), { title, subtitle });
  };

  const handleCopyImage = (sectionKey, title, subtitle) => () => {
    const specGetter = vegaSpecGetterRefs.current[sectionKey];
    const spec = specGetter?.();
    if (spec) return copyVegaSpecImageToClipboard(spec, { title, subtitle });
    return copyVegaImageToClipboard(vegaViewRefs.current[sectionKey], { title, subtitle });
  };

  // ── Group selection state (shared across sections) ────────────────────────
  const [groupSelections, setGroupSelections] = useState({});
  const updateGroup = (key, val) =>
    setGroupSelections((prev) => ({ ...prev, [key]: val }));


  // ── Section nav links (drives sidebar progress indicator) ────────────────
  // Computed before the loading guard so it's always available after hydration.
  // Uses anchorId when present (home page overrides), otherwise section.id.
  // Sections with `hideWhenStale` drop out entirely (card + nav link) once
  // their metric's latest row is older than the component's staleDays.
  const isShown = (s) =>
    isSectionVisible(s, { activeVirus, dataType }) &&
    !(
      s.hideWhenStale &&
      isParagraphDataStale(hydratedConfig?.data?.__raw, {
        metricName: s.componentProps?.metricName,
        staleDays: s.componentProps?.staleDays ?? DEFAULT_STALE_DAYS,
      })
    );

  const sectionLinks = hydratedConfig
    ? (hydratedConfig.sections || [])
        .filter(isShown)
        .filter((s) => s.navLabel)
        .map((s) => ({ id: s.anchorId || s.id, label: s.navLabel }))
    : [];

  // ── Loading guard ─────────────────────────────────────────────────────────
  if (!hydratedConfig) return <PageSkeleton />;

  const { data = {}, sections: hydratedSections = [] } = hydratedConfig;

  // ── Shared text variables ─────────────────────────────────────────────────
  const pageTextVars = {
    virus: activeVirus,
    view,
    dataType,
    viewLabel: viewDisplayLabels[view],
    viewLabelPreposition: viewDisplayLabelsPreposition[view],
    virusLabelArticle: virusDisplayLabelsArticle[activeVirus],
    virusLowercase: virusLowercaseDisplay[activeVirus],
  };

  const latestDate = getLatestWeek(data);
  const resolvedTitleKey =
    typeof titleKey === "object" ? titleKey[dataType] : titleKey;
  const resolvedSubtitleKey =
    typeof subtitleKey === "object" ? subtitleKey[dataType] : subtitleKey;

  // ── Summary box (TrendSummaryContainer) ──────────────────────────────────
  const resolvedSummary =
    summary && (summary.ed || summary.lab || summary.death || summary.cases)
      ? summary[dataType] || summary.default || {}
      : summary || {};

  const resolvedSummaryMarkdownPath =
    typeof resolvedSummary?.markdownPath === "object"
      ? resolvedSummary.markdownPath[`${dataType}_${view}`] ||
        resolvedSummary.markdownPath[dataType] ||
        resolvedSummary.markdownPath.default
      : resolvedSummary?.markdownPath;

  // ── Summary / overview content ────────────────────────────────────────────
  // Rendered inside DataPageLayout's `subtitle` slot, so it lives in the same
  // white header card as the title (like the home page's header card),
  // rather than in its own separate tinted box below it.
  const summaryBullets = Array.isArray(resolvedSummary?.bullets)
    ? resolvedSummary.bullets.map((b) => {
        if (b.renderAs === "custom" && b.component && componentRegistry[b.component]) {
          const Cmp = componentRegistry[b.component];
          const slice = b.dataSourceKey ? data?.[b.dataSourceKey] : undefined;
          const cfg = { id: b.id, ...(b.componentProps || {}) };
          return (
            <Cmp
              key={b.id}
              config={cfg}
              dataSource={slice}
              pageState={{ virus: activeVirus, dataType }}
              as={b.componentProps?.as}
              className={b.componentProps?.className}
            />
          );
        }
        const slice =
          b.dataSourceKey && data?.[b.dataSourceKey] ? data[b.dataSourceKey] : undefined;
        return (
          <SeasonalBullet
            key={b.id}
            config={b}
            dataSource={slice}
            pageState={{ virus: activeVirus, dataType }}
          />
        );
      })
    : null;

  const summaryOverview = resolvedSummaryMarkdownPath ? (
    <TrendSummaryContainer
      sectionTitle={resolveText(resolvedSummary.titleKey || resolvedSummary.title)}
      markdownPath={resolvedSummaryMarkdownPath}
      virus={activeVirus}
      view={view}
      virusLowercase={virusLowercaseDisplay[activeVirus]}
      virusLabelArticle={virusDisplayLabelsArticle[activeVirus]}
      metricLabel={resolvedSummary.metricLabel}
      {...(resolvedSummary.showTrendArrow ? { trendDirection: "up" } : {})}
    >
      {summaryBullets}
    </TrendSummaryContainer>
  ) : null;

  // ── Page context passed to section renderers ──────────────────────────────
  const pageContext = {
    data,
    activeVirus,
    view,
    dataType,
    setView,
    groupSelections,
    updateGroup,
    hydratedConfig,
    latestDate,
    // Display dictionaries (used by SectionRenderer for textVars)
    viewDisplayLabels,
    viewDisplayLabelsPreposition,
    virusDisplayLabelsArticle,
    virusLowercaseDisplay,
  };

  const updateNoteKey = config.layout?.updateNoteKey;

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <>
      <DataPageLayout
        title={resolveText(resolvedTitleKey, pageTextVars)}
        subtitle={
          config.subtitleMarkdownPath
            ? <MarkdownRenderer filePath={config.subtitleMarkdownPath} showTitle={false} />
            : summaryOverview || resolveText(resolvedSubtitleKey, pageTextVars)
        }
        pageBackground={config.layout?.pageBackground}
        contentGap={config.layout?.contentGap}
        contentMaxWidth={config.layout?.contentMaxWidth}
        headerBackground={config.layout?.headerBackground}
        sectionLinks={sectionLinks}
        showProgressRail={config.layout?.showProgressRail !== false}
        sidebar={
          config.showSidebar === false ? null : (
            <PageSidebar
              activeVirus={activeVirus}
              onVirusChange={setVirus}
              dataType={dataType}
              onDataTypeChange={setDataType}
              view={view}
              onViewChange={setView}
              controls={controls}
              uploadDate={hydratedConfig?.uploadDate}
              updateNote={updateNoteKey ? getText(updateNoteKey) : undefined}
            />
          )
        }
      >
        {/* Content cross-fade wrapper — remounts on virus or dataType change */}
        <div key={`${activeVirus}-${dataType}`} className="content-fade">

        {/* Sections */}
        {hydratedSections
          .filter(isShown)
          .map((section, idx) => {
            const sectionKey = section.id || idx;
            return (
              <SectionRenderer
                key={sectionKey}
                section={section}
                sectionKey={sectionKey}
                customComponents={componentRegistry}
                pageContext={pageContext}
                onNewView={handleNewView}
                onDownloadPNG={handleDownloadPNG}
                onCopyImage={handleCopyImage}
                onExportSpec={handleNewExportSpec}
              />
            );
          })}

        </div>{/* end content-fade */}
      </DataPageLayout>
    </>
  );
};

ConfigDrivenPage.propTypes = {
  config: PropTypes.object.isRequired,
};

export default ConfigDrivenPage;
