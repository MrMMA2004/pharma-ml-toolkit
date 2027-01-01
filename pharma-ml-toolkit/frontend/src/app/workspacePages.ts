import { lazy } from "react";

/**
 * The workspace page chunks — one dynamic boundary per workspace.
 *
 * The shell imports only this module; each workspace's page (and the
 * Plotly / Three.js libraries it pulls in) is fetched the first time
 * that workspace is selected.  Before this split every page was a
 * static import in App.tsx, so the startup bundle carried all ten
 * workspaces plus the full charting and 3D engines even though the
 * shell opens on Introduction.
 */
export const IntroductionPage = lazy(() =>
  import("@/features/introduction/IntroductionPage").then((m) => ({
    default: m.IntroductionPage,
  })),
);

export const DatasetsPage = lazy(() =>
  import("@/features/datasets/DatasetsPage").then((m) => ({
    default: m.DatasetsPage,
  })),
);

export const MLPage = lazy(() =>
  import("@/features/ml/MLPage").then((m) => ({ default: m.MLPage })),
);

export const DLPage = lazy(() =>
  import("@/features/dl/DLPage").then((m) => ({ default: m.DLPage })),
);

export const GenerativePage = lazy(() =>
  import("@/features/generative/GenerativePage").then((m) => ({
    default: m.GenerativePage,
  })),
);

export const DockingPage = lazy(() =>
  import("@/features/docking/DockingPage").then((m) => ({
    default: m.DockingPage,
  })),
);

export const PKPDPage = lazy(() =>
  import("@/features/pkpd/PKPDPage").then((m) => ({ default: m.PKPDPage })),
);

export const MDPage = lazy(() =>
  import("@/features/md/MDPage").then((m) => ({ default: m.MDPage })),
);

export const VisualizationPage = lazy(() =>
  import("@/features/visualization/VisualizationPage").then((m) => ({
    default: m.VisualizationPage,
  })),
);

export const BacteriologyPage = lazy(() =>
  import("@/features/bacteriology/BacteriologyPage").then((m) => ({
    default: m.BacteriologyPage,
  })),
);
