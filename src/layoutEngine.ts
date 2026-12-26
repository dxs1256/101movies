export type BrowseDensity = "mobile" | "compact" | "regular";

export interface BrowseLayoutMetrics {
  density: BrowseDensity;
  isMobile: boolean;
  isCompactDesktop: boolean;
  px: number;
  py: number;
  colGap: number;
  rowGap: number;
  fullTextH: number;
  compactTextH: number;
  topBarH: number;
  botClear: number;
  mediaTabW: number;
  filterTabW: number;
  yearPillW: number;
  navTabGap: number;
  maxNavTabW: number;
  langBtnW: number;
}

export interface GridLayoutConfig {
  cols: number;
  rows: number;
  maxGridHeight?: number;
  maxPageWidth?: number;
  compactMeta: boolean;
}

export interface ResponsiveGridState {
  colsPerRow: number;
  rowsPerPage: number;
  maxGridHeight?: number;
  maxPageWidth?: number;
  compactMeta: boolean;
  isMobileView: boolean;
  isCompactDesktop: boolean;
  density: BrowseDensity;
  metrics: BrowseLayoutMetrics;
}

export const GRID_COLS_CLASS: Record<number, string> = {
  2: "grid-cols-2",
  3: "grid-cols-3",
  4: "grid-cols-4",
  5: "grid-cols-5",
  6: "grid-cols-6",
  7: "grid-cols-7",
  8: "grid-cols-8",
  9: "grid-cols-9",
  10: "grid-cols-10",
};

export const GRID_ROWS_CLASS: Record<number, string> = {
  1: "grid-rows-1",
  2: "grid-rows-2",
  3: "grid-rows-3",
  4: "grid-rows-4",
};

// Show the year subtitle only once natural poster ratio reaches 1.42;
// capping compact-meta posters at 1.42 keeps poster height strictly non-decreasing across the transition.
const COMPACT_META_RATIO = 1.42;
const CAP_TARGET_RATIO = 1.45;
const MIN_RATIO = 1.15;
const IDEAL_RATIO = 1.5;
const MAX_RATIO = 1.75;
const MAX_COLS = 10;
const MAX_ROWS = 4;
const MAX_ITEMS = 20;

export function isCompactDesktopHeight(
  width: number,
  height: number
): boolean {
  return width >= 640 && height <= 780;
}

export function getBrowseMetrics(
  width: number,
  rawHeight: number,
  twoRowMobileHeader = false
): BrowseLayoutMetrics {
  const isMobile = width < 640;
  const isCompactDesktop = !isMobile && isCompactDesktopHeight(width, rawHeight);
  const narrowRegular = !isMobile && !isCompactDesktop && width < 768;
  const density: BrowseDensity = isMobile
    ? "mobile"
    : isCompactDesktop
    ? "compact"
    : "regular";

  const px = isMobile ? 32 : isCompactDesktop || narrowRegular ? 48 : 64;
  const py = isMobile || isCompactDesktop ? 12 : narrowRegular ? 16 : 20;
  const colGap = isMobile ? 12 : isCompactDesktop || narrowRegular ? 20 : 28;
  const rowGap = isMobile ? 10 : isCompactDesktop ? 14 : narrowRegular ? 16 : 20;
  const fullTextH = isMobile ? 38 : isCompactDesktop ? 40 : 48;
  const compactTextH = isMobile ? 22 : isCompactDesktop ? 24 : 28;
  const topBarH = isMobile
    ? twoRowMobileHeader
      ? 96
      : 50
    : isCompactDesktop
    ? 50
    : 66;
  const botClear = isMobile || isCompactDesktop ? 54 : narrowRegular ? 74 : 78;

  const mediaTabW = isMobile ? 72 : isCompactDesktop ? 76 : 88;
  const filterTabW =
    width < 520 ? 58 : width < 768 || isCompactDesktop ? 72 : 84;
  const yearPillW = isMobile ? 54 : 64;
  const navTabGap = isMobile ? 4 : isCompactDesktop ? 6 : 8;
  const maxNavTabW = isMobile ? 72 : isCompactDesktop ? 112 : 132;
  const langBtnW = isCompactDesktop ? 36 : 42;

  return {
    density,
    isMobile,
    isCompactDesktop,
    px,
    py,
    colGap,
    rowGap,
    fullTextH,
    compactTextH,
    topBarH,
    botClear,
    mediaTabW,
    filterTabW,
    yearPillW,
    navTabGap,
    maxNavTabW,
    langBtnW,
  };
}

/**
 * Constraint-based 2D browse grid solver driven purely by available stage geometry
 * and poster legibility bounds (zero screen-class branches).
 */
export function getGridLayout(
  width: number,
  height: number,
  twoRowMobileHeader = false,
  rawHeight = height
): GridLayoutConfig {
  const m = getBrowseMetrics(width, rawHeight, twoRowMobileHeader);
  const availH = Math.max(140, height - m.topBarH - m.botClear - m.py * 2);
  const fullAvailW = Math.max(240, width - m.px);

  // Automatic horizontal cap when the stage is wider than max columns need for healthy ~1.45 framing.
  let availW = fullAvailW;
  let maxPageWidth: number | undefined;
  const twoRowPosterH = (availH - m.rowGap - 2 * m.fullTextH) / 2;
  const oneRowPosterH = availH - m.fullTextH;
  const capRows = twoRowPosterH >= 150 ? 2 : 1;
  const capCols = Math.min(MAX_COLS, Math.floor(MAX_ITEMS / capRows));
  const capPosterH = Math.max(
    110,
    capRows === 2 ? twoRowPosterH : oneRowPosterH
  );
  const maxGridW = Math.round(
    capCols * (capPosterH / CAP_TARGET_RATIO) + (capCols - 1) * m.colGap
  );
  if (fullAvailW > maxGridW + 12) {
    availW = maxGridW;
    maxPageWidth = maxGridW + m.px;
  }

  const baseMinCardW = m.isMobile ? 136 : m.isCompactDesktop ? 136 : 150;

  let best: {
    cols: number;
    rows: number;
    gridH: number;
    score: number;
    cardW: number;
    ratio: number;
  } | null = null;

  for (let rows = 1; rows <= MAX_ROWS; rows++) {
    const rawPosterH =
      (availH - (rows - 1) * m.rowGap - rows * m.fullTextH) / rows;
    if (rawPosterH < 100) continue;

    const effectiveMinCardW =
      rows === 1 && rawPosterH < 240
        ? Math.min(baseMinCardW, Math.max(108, rawPosterH / 1.45))
        : baseMinCardW;

    const maxColsForRows = Math.min(MAX_COLS, Math.floor(MAX_ITEMS / rows));
    for (let cols = 2; cols <= maxColsForRows; cols++) {
      const cardW = (availW - (cols - 1) * m.colGap) / cols;
      if (cardW < effectiveMinCardW) continue;

      const rawRatio = rawPosterH / cardW;
      if (rawRatio < MIN_RATIO) continue;

      const posterH = Math.min(cardW * MAX_RATIO, rawPosterH);
      const gridH = rows * (posterH + m.fullTextH) + (rows - 1) * m.rowGap;
      const fill = gridH / availH;
      const ratio = posterH / cardW;
      const distortion = Math.abs(ratio - IDEAL_RATIO);
      const compactPenalty =
        ratio < COMPACT_META_RATIO ? (COMPACT_META_RATIO - ratio) * 1.4 : 0;
      const rowPenalty =
        rows === 1 ? 0.9 : rows === 2 ? 0 : rows === 3 ? 0.14 : 0.22;
      const densityBonus = Math.log(cols * rows) / Math.LN2 * 0.42;
      const score =
        fill * 2.4 -
        distortion * 0.85 -
        compactPenalty -
        rowPenalty +
        densityBonus;

      if (!best || score > best.score) {
        best = { cols, rows, gridH: Math.round(gridH), score, cardW, ratio };
      }
    }
  }

  if (!best) {
    const rows = availH < 320 ? 1 : 2;
    const rawPosterH = Math.max(
      80,
      (availH - (rows - 1) * m.rowGap - rows * m.fullTextH) / rows
    );
    const idealCols = Math.round(
      (availW + m.colGap) / (Math.max(110, rawPosterH / IDEAL_RATIO) + m.colGap)
    );
    const cols = Math.max(
      2,
      Math.min(MAX_COLS, Math.floor(MAX_ITEMS / rows), idealCols)
    );
    const cardW = (availW - (cols - 1) * m.colGap) / cols;
    const ratio = rawPosterH / cardW;
    const compactMeta = ratio < COMPACT_META_RATIO;
    let maxGridHeight: number | undefined;
    if (compactMeta) {
      const rawCompH =
        (availH - (rows - 1) * m.rowGap - rows * m.compactTextH) / rows;
      const actualH = Math.min(cardW * COMPACT_META_RATIO, rawCompH);
      const compGridH = Math.round(
        rows * (actualH + m.compactTextH) + (rows - 1) * m.rowGap
      );
      if (compGridH < availH - 2) {
        maxGridHeight = compGridH;
      }
    }
    return { cols, rows, maxGridHeight, maxPageWidth, compactMeta };
  }

  const compactMeta = best.ratio < COMPACT_META_RATIO;
  let finalGridH = best.gridH;
  if (compactMeta) {
    const rawCompH =
      (availH - (best.rows - 1) * m.rowGap - best.rows * m.compactTextH) /
      best.rows;
    const posterH = Math.min(best.cardW * COMPACT_META_RATIO, rawCompH);
    finalGridH = Math.round(
      best.rows * (posterH + m.compactTextH) + (best.rows - 1) * m.rowGap
    );
  }

  return {
    cols: best.cols,
    rows: best.rows,
    maxGridHeight: finalGridH < availH - 2 ? finalGridH : undefined,
    maxPageWidth,
    compactMeta,
  };
}

export function applyBrowsePageWidth(
  root: HTMLElement,
  state: ResponsiveGridState
): void {
  root.style.maxWidth = state.maxPageWidth ? `${state.maxPageWidth}px` : "";
}

export function applyBrowseGridLayout(
  grid: HTMLElement,
  state: ResponsiveGridState
): void {
  const colsCls = GRID_COLS_CLASS[state.colsPerRow] || "grid-cols-6";
  const rowsCls = GRID_ROWS_CLASS[state.rowsPerPage] || "grid-rows-2";
  grid.className = state.compactMeta
    ? `media-grid ${colsCls} ${rowsCls} is-compact-meta`
    : `media-grid ${colsCls} ${rowsCls}`;
  grid.style.setProperty("--grid-cols", String(state.colsPerRow));
  grid.style.setProperty("--grid-rows", String(state.rowsPerPage));
  grid.style.setProperty("--grid-col-gap", `${state.metrics.colGap}px`);
  grid.style.setProperty("--grid-row-gap", `${state.metrics.rowGap}px`);
  grid.style.maxHeight = state.maxGridHeight ? `${state.maxGridHeight}px` : "";
}

export interface PillTrackLayoutTarget {
  root: HTMLElement;
  setPillWidth: (width: number, smooth?: boolean, autoWidth?: boolean) => void;
}

export interface TopBarLayoutOptions {
  topBar: HTMLElement;
  leftEl: HTMLElement;
  rightEl: HTMLElement;
  track: PillTrackLayoutTarget;
  itemCount: number;
  getDensity: () => BrowseDensity;
  signal: AbortSignal;
}

/**
 * Self-measuring top bar controller. Observes only `topBar`, `leftEl`, and `rightEl`
 * (never the center track) to avoid ResizeObserver loops while computing exact
 * pill sizing and true-center eligibility.
 */
export function attachTopBarLayout(opts: TopBarLayoutOptions): {
  sync: () => void;
} {
  const { topBar, leftEl, rightEl, track, itemCount, getDensity, signal } = opts;
  let rafId: number | null = null;
  let mountRafId: number | null = null;
  let lastBarW = -1;
  let lastLeftW = -1;
  let lastRightW = -1;
  let lastDensity: BrowseDensity | "" = "";

  const measureAndApply = (force: boolean) => {
    if (signal.aborted) return;

    const density = getDensity();
    if (density === "mobile") {
      topBar.classList.remove("is-center-absolute");
      track.setPillWidth(72, false, true);
      lastDensity = density;
      lastBarW = topBar.clientWidth;
      lastLeftW = leftEl.getBoundingClientRect().width || leftEl.offsetWidth;
      lastRightW = rightEl.getBoundingClientRect().width || rightEl.offsetWidth;
      return;
    }

    let barW = topBar.clientWidth;
    if (barW <= 0) {
      barW = typeof window !== "undefined" ? window.innerWidth : 1280;
      if (mountRafId === null && typeof requestAnimationFrame === "function") {
        mountRafId = requestAnimationFrame(() => {
          mountRafId = null;
          measureAndApply(true);
        });
      }
    }

    const leftW = leftEl.getBoundingClientRect().width || leftEl.offsetWidth;
    const rightW = rightEl.getBoundingClientRect().width || rightEl.offsetWidth;

    if (
      !force &&
      barW === lastBarW &&
      Math.abs(leftW - lastLeftW) < 0.5 &&
      Math.abs(rightW - lastRightW) < 0.5 &&
      density === lastDensity
    ) {
      return;
    }

    lastBarW = barW;
    lastLeftW = leftW;
    lastRightW = rightW;
    lastDensity = density;

    const isCompact = density === "compact";
    const fallbackPad = isCompact ? 24 : 32;
    let padL = fallbackPad;
    let padR = fallbackPad;
    if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
      const cs = window.getComputedStyle(topBar);
      const parsedL = parseFloat(cs.paddingLeft);
      const parsedR = parseFloat(cs.paddingRight);
      if (Number.isFinite(parsedL)) padL = parsedL;
      if (Number.isFinite(parsedR)) padR = parsedR;
    }

    const innerW = Math.max(0, barW - padL - padR);
    const flowAvailW = Math.max(0, innerW - leftW - rightW - 24);
    const centerAvailW = Math.max(
      0,
      barW - 2 * Math.max(padL + leftW, padR + rightW) - 24
    );

    const minUniform = isCompact ? 70 : 78;
    const maxUniform = isCompact ? 76 : 84;
    const chrome = isCompact ? 8 : 10;
    const gapTotal = Math.max(0, itemCount - 1) * 4;
    const minUniformTotalW = itemCount * minUniform + gapTotal + chrome;

    if (centerAvailW >= minUniformTotalW) {
      const w = Math.min(
        maxUniform,
        Math.floor((centerAvailW - chrome - gapTotal) / Math.max(1, itemCount))
      );
      track.setPillWidth(w, false, false);
      topBar.classList.add("is-center-absolute");
    } else if (flowAvailW >= minUniformTotalW) {
      const w = Math.min(
        maxUniform,
        Math.floor((flowAvailW - chrome - gapTotal) / Math.max(1, itemCount))
      );
      track.setPillWidth(w, false, false);
      topBar.classList.remove("is-center-absolute");
    } else {
      track.setPillWidth(minUniform, false, true);
      const inner = track.root.querySelector(".pill-track-inner") as HTMLElement | null;
      const scrollW = inner ? inner.scrollWidth : 0;
      const naturalW = scrollW + chrome;
      if (scrollW > 0 && naturalW + 8 <= centerAvailW) {
        topBar.classList.add("is-center-absolute");
      } else {
        topBar.classList.remove("is-center-absolute");
      }
    }
  };

  const scheduleMeasure = () => {
    if (rafId !== null || signal.aborted) return;
    if (typeof requestAnimationFrame === "function") {
      rafId = requestAnimationFrame(() => {
        rafId = null;
        measureAndApply(false);
      });
    } else {
      measureAndApply(false);
    }
  };

  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(scheduleMeasure);
    ro.observe(topBar);
    ro.observe(leftEl);
    ro.observe(rightEl);
    signal.addEventListener(
      "abort",
      () => {
        ro.disconnect();
      },
      { once: true }
    );
  } else {
    window.addEventListener("resize", scheduleMeasure, { signal });
  }

  if (typeof document !== "undefined" && (document as any).fonts?.ready) {
    (document as any).fonts.ready
      .then(() => {
        if (!signal.aborted) {
          measureAndApply(true);
        }
      })
      .catch(() => {});
  }

  signal.addEventListener(
    "abort",
    () => {
      if (rafId !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (mountRafId !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(mountRafId);
        mountRafId = null;
      }
    },
    { once: true }
  );

  return {
    sync: () => measureAndApply(true),
  };
}
