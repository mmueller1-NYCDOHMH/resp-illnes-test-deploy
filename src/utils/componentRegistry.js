/**
 * componentRegistry
 *
 * Maps string component names (as used in page config objects) to the actual
 * React components they refer to.
 *
 * Config sections declare components by name string:
 *   { renderAs: "custom", component: "StatGrid", ... }
 *
 * Previously this map lived inline inside ConfigDrivenPage and was re-declared
 * identically in CustomSection.  It is now the single source of truth.
 *
 * To add a new custom section component:
 *   1. Import it here
 *   2. Add a single entry below
 *   No other file needs to change.
 */

import dynamic from "next/dynamic";
import StatGrid from "../components/grids/StatGrid";
import DynamicParagraph from "../components/sections/DynamicParagraph";
import SeasonalBullet from "../components/bullets/SeasonalBullet";

// Leaflet maps touch `window` at module load time — must be client-only.
const NeighborhoodMap = dynamic(
  () => import("../components/maps/NeighborhoodMap"),
  { ssr: false }
);
const LabCasesNeighborhoodMap = dynamic(
  () => import("../components/maps/LabCasesNeighborhoodMap"),
  { ssr: false }
);
// Wastewater charts only appear on the Wastewater tab — load on demand.
const WastewaterChart = dynamic(() => import("../components/charts/WastewaterChart"), { ssr: false });
const WastewaterVariantChart = dynamic(() => import("../components/charts/WastewaterVariantChart"), { ssr: false });

const componentRegistry = {
  StatGrid,
  DynamicParagraph,
  SeasonalBullet,
  NeighborhoodMap,
  LabCasesNeighborhoodMap,
  WastewaterChart,
  WastewaterVariantChart,
};

export default componentRegistry;
