import { api } from "../api";
import { hasPendingBrowseFocus, tryRestoreBrowseFocus } from "../browseFocus";
import {
} from "../components/BookmarkModal";
import { createMediaCard } from "../components/MediaCard";
import { t } from "../i18n";
import { icons } from "../icons";
import { MediaItem } from "../types";
import {
  GRID_COLS_CLASS,
  GRID_ROWS_CLASS,
  appendGridPlaceholders,
  applyBrowsePageWidth,
  attachGridEdgePagination,
  attachHorizontalSwipe,
  attachWheelPagination,
  cn,
  copyTextWithFallback,
  escapeHtml,
  observeResponsiveGrid,
  renderSkeletonCards,
} from "../utils";
import type { ViewCleanup } from "./Home";


interface PulseStats {
  views: number;
  visitors: number;
}

let cachedSearchQuery = "";
let cachedSearchResults: MediaItem[] = [];
let cachedPulse: PulseStats | null = null;
let pulseFetchStarted = false;

declare global {
  interface Window {
    TvAppBridge?: {
      getVersionName?: () => string;
      getVersionCode?: () => number;
    };
  }
}

interface TvReleaseInfo {
  version: string;
  date: string;
  size: number;
}

const TV_RELEASE_CACHE_KEY = "tv_latest_release_cache_v2";
const TV_RELEASE_CACHE_TTL_MS = 60 * 60 * 1000;
const TV_RELEASE_API_URL =
  "https://api.github.com/repos/dxs1256/101movies/releases/latest";

function readTvReleaseCache(): { info: TvReleaseInfo; fresh: boolean } | null {
  try {
    const raw = localStorage.getItem(TV_RELEASE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      version?: unknown;
      date?: unknown;
      size?: unknown;
      ts?: unknown;
    };
    if (
      typeof parsed.version !== "string" ||
      !/^\d+\.\d+\.\d+/.test(parsed.version)
    ) {
      return null;
    }
    const size =
      typeof parsed.size === "number" && parsed.size > 0 ? parsed.size : 0;
    const info: TvReleaseInfo = {
      version: parsed.version,
      date: typeof parsed.date === "string" ? parsed.date : "",
      size,
    };
    const ts = typeof parsed.ts === "number" ? parsed.ts : 0;
    return { info, fresh: Date.now() - ts < TV_RELEASE_CACHE_TTL_MS };
  } catch {
    return null;
  }
}

let cachedTvRelease: TvReleaseInfo | null =
  readTvReleaseCache()?.info ?? null;
let tvReleaseFetchStarted = false;
let cachedSourceCount: number | null = null;
let sourceCountFetchStarted = false;

async function fetchTvRelease(force: boolean): Promise<boolean> {
  const cached = readTvReleaseCache();
  if (!force && cached?.fresh) {
    cachedTvRelease = cached.info;
    return true;
  }
  try {
    const res = await fetch(TV_RELEASE_API_URL, {
      headers: { Accept: "application/vnd.github+json" },
      cache: force ? "no-store" : "default",
    });
    if (!res.ok) return false;
    const data = (await res.json().catch(() => null)) as {
      tag_name?: unknown;
      published_at?: unknown;
      assets?: unknown;
    } | null;
    const tag = typeof data?.tag_name === "string" ? data.tag_name : "";
    const version = tag.replace(/^tv-v/i, "").replace(/^v/i, "");
    if (!/^\d+\.\d+\.\d+/.test(version)) return false;
    const date =
      typeof data?.published_at === "string"
        ? data.published_at.slice(0, 10)
        : "";
    let size = 0;
    if (Array.isArray(data?.assets)) {
      for (const asset of data.assets as Array<{
        name?: unknown;
        size?: unknown;
      }>) {
        if (
          asset?.name === "101movies-tv.apk" &&
          typeof asset.size === "number" &&
          asset.size > 0
        ) {
          size = asset.size;
          break;
        }
      }
    }
    cachedTvRelease = { version, date, size };
    try {
      localStorage.setItem(
        TV_RELEASE_CACHE_KEY,
        JSON.stringify({ version, date, size, ts: Date.now() })
      );
    } catch {}
    return true;
  } catch {
    return false;
  }
}

function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function formatApkSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  const kb = bytes / 1024;
  if (kb >= 1024) {
    return `${(kb / 1024).toFixed(1).replace(/\.0$/, "")} MB`;
  }
  return `${Math.max(1, Math.round(kb))} KB`;
}

function getLocalTvVersion(): string | null {
  try {
    const bridge =
      typeof window !== "undefined" ? window.TvAppBridge : undefined;
    const raw = bridge?.getVersionName?.();
    if (typeof raw === "string") {
      const v = raw.trim().replace(/^v/i, "");
      if (/^\d+\.\d+/.test(v)) return v;
    }
  } catch {}
  return null;
}

function formatCompactParts(val: number): { num: string; unit: string } {
  const n = Math.max(0, Math.round(val));
  if (n >= 1_000_000) {
    return {
      num: (n / 1_000_000).toFixed(1).replace(/\.0$/, ""),
      unit: "M",
    };
  }
  if (n >= 1_000) {
    return {
      num: (n / 1_000).toFixed(1).replace(/\.0$/, ""),
      unit: "K",
    };
  }
  return { num: String(n), unit: "" };
}

export function mount(container: HTMLElement): ViewCleanup {
  const ac = new AbortController();
  const { signal } = ac;

  const urlQuery =
    typeof window !== "undefined"
      ? (new URLSearchParams(window.location.search).get("q") || "").trim()
      : "";

  const SEARCH_PAGE_KEY = "search_page";
  const SEARCH_PAGE_QUERY_KEY = "search_page_query";

  function readSavedSearchPage(q: string): number {
    const trimmed = q.trim();
    if (!trimmed) return 0;
    try {
      const savedQ = sessionStorage.getItem(SEARCH_PAGE_QUERY_KEY) || "";
      if (savedQ !== trimmed) return 0;
      const n = parseInt(sessionStorage.getItem(SEARCH_PAGE_KEY) || "0", 10);
      return Number.isFinite(n) && n >= 0 ? n : 0;
    } catch {
      return 0;
    }
  }

  function saveSearchPage(q: string, p: number) {
    const trimmed = q.trim();
    try {
      if (!trimmed || p <= 0) {
        sessionStorage.removeItem(SEARCH_PAGE_KEY);
        sessionStorage.removeItem(SEARCH_PAGE_QUERY_KEY);
      } else {
        sessionStorage.setItem(SEARCH_PAGE_QUERY_KEY, trimmed);
        sessionStorage.setItem(SEARCH_PAGE_KEY, String(p));
      }
    } catch {}
  }

  let query = urlQuery || cachedSearchQuery;
  let results: MediaItem[] = urlQuery
    ? urlQuery === cachedSearchQuery && cachedSearchResults.length > 0
      ? cachedSearchResults
      : []
    : cachedSearchResults;
  let loading = false;
  let hasError = false;
  let page = readSavedSearchPage(query);
  let isComposing = false;

  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let searchAbort: AbortController | null = null;
  let gridRenderAbort: AbortController | null = null;
  let copyFeedbackTimer: ReturnType<typeof setTimeout> | null = null;

  let tvCardEl: HTMLElement | null = null;
  let tvChecking = false;
  let tvCheckFeedback: string | null = null;
  let tvCheckFeedbackTimer: ReturnType<typeof setTimeout> | null = null;

  function tvUpdateAvailable(): boolean {
    const local = getLocalTvVersion();
    if (!local || !cachedTvRelease) return false;
    return compareVersions(cachedTvRelease.version, local) > 0;
  }

  function paintTvInfo() {
    if (!tvCardEl) return;
    const local = getLocalTvVersion();
    const release = cachedTvRelease;
    const updateAvailable = tvUpdateAvailable();

    const head = document.createElement("div");
    head.className = "search-tv-head";

    const iconWrap = document.createElement("span");
    iconWrap.className = "search-tv-icon";
    iconWrap.innerHTML = icons.tv("search-tv-icon-svg", 20);
    head.appendChild(iconWrap);

    const title = document.createElement("span");
    title.className = "search-tv-title";
    title.textContent = t("search.tvAppLabel");
    head.appendChild(title);

    if (release) {
      const badge = document.createElement("span");
      badge.className = "search-tv-badge";
      badge.textContent = `v${release.version}`;
      head.appendChild(badge);
    }

    if (cachedSourceCount !== null && cachedSourceCount > 0) {
      const sources = document.createElement("span");
      sources.className = "search-tv-sources";
      sources.textContent = t("search.sourceCount", {
        count: cachedSourceCount,
      });
      head.appendChild(sources);
    }

    const metaParts: string[] = [];
    if (release?.date) {
      metaParts.push(t("search.tvReleasedOn", { date: release.date }));
    }
    if (release && release.size > 0) {
      metaParts.push(formatApkSize(release.size));
    }
    metaParts.push(t("search.tvBigScreen"));
    const meta = document.createElement("div");
    meta.className = "search-tv-meta";
    meta.textContent = metaParts.join(" · ");

    const children: HTMLElement[] = [head, meta];

    let statusText: string | null = null;
    let statusKind: "update" | "ok" | "muted" = "ok";
    if (tvChecking) {
      statusText = t("search.tvChecking");
      statusKind = "muted";
    } else if (tvCheckFeedback) {
      statusText = tvCheckFeedback;
      statusKind =
        tvCheckFeedback === t("search.tvCheckFailed")
          ? "muted"
          : updateAvailable
            ? "update"
            : "ok";
    } else if (local && release) {
      statusText = `${t("search.tvLocalVersion", { version: local })} · ${
        updateAvailable
          ? t("search.tvUpdateAvailable")
          : t("search.tvUpToDate")
      }`;
      statusKind = updateAvailable ? "update" : "ok";
    } else if (local) {
      statusText = t("search.tvLocalVersion", { version: local });
    } else if (release) {
      statusText = t("search.tvLatestVersion", { version: release.version });
    }

    if (statusText) {
      const statusLine = document.createElement("div");
      statusLine.className = "search-tv-status-line";
      const dot = document.createElement("span");
      dot.className =
        statusKind === "muted" ? "search-tv-dot is-muted" : "search-tv-dot";
      dot.setAttribute("aria-hidden", "true");
      const statusEl = document.createElement("span");
      statusEl.className =
        statusKind === "update"
          ? "search-tv-status-text is-update"
          : statusKind === "muted"
            ? "search-tv-status-text is-muted"
            : "search-tv-status-text";
      statusEl.textContent = statusText;
      statusLine.append(dot, statusEl);
      children.push(statusLine);
    }

    const actionsRow = document.createElement("div");
    actionsRow.className = "search-tv-actions";

    const downloadLink = document.createElement("a");
    downloadLink.className = updateAvailable
      ? "search-tv-download is-update"
      : "search-tv-download";
    downloadLink.href = "/downloads/101movies-tv.apk";
    downloadLink.setAttribute("download", "101movies-tv.apk");
    downloadLink.tabIndex = 0;
    downloadLink.setAttribute("aria-label", t("search.tvAppAria"));
    downloadLink.title = t("search.tvAppAria");
    downloadLink.innerHTML = `${icons.download(
      "search-tv-download-icon",
      15
    )}<span>${escapeHtml(t("search.tvAppBadge"))}</span>`;
    actionsRow.appendChild(downloadLink);

    const checkBtn = document.createElement("button");
    checkBtn.type = "button";
    checkBtn.className = "search-tv-check-btn";
    checkBtn.disabled = tvChecking;
    checkBtn.textContent = tvChecking
      ? t("search.tvChecking")
      : t("search.tvCheckUpdate");
    checkBtn.addEventListener("click", () => {
      void handleTvCheckUpdate();
    });
    actionsRow.appendChild(checkBtn);

    children.push(actionsRow);

    tvCardEl.replaceChildren(...children);
  }

  async function handleTvCheckUpdate() {
    if (tvChecking) return;
    tvChecking = true;
    tvCheckFeedback = null;
    paintTvInfo();
    const ok = await fetchTvRelease(true);
    tvChecking = false;
    if (signal.aborted) return;
    if (!ok) {
      tvCheckFeedback = t("search.tvCheckFailed");
    } else if (getLocalTvVersion()) {
      tvCheckFeedback = tvUpdateAvailable()
        ? t("search.tvUpdateAvailable")
        : t("search.tvUpToDate");
    } else if (cachedTvRelease) {
      tvCheckFeedback = t("search.tvLatestVersion", {
        version: cachedTvRelease.version,
      });
    }
    paintTvInfo();
    if (tvCheckFeedbackTimer) clearTimeout(tvCheckFeedbackTimer);
    tvCheckFeedbackTimer = setTimeout(() => {
      tvCheckFeedback = null;
      tvCheckFeedbackTimer = null;
      paintTvInfo();
    }, 4000);
  }

  let gridState = observeResponsiveGrid(
    false,
    (next) => {
      gridState = next;
      applyBrowsePageWidth(root, next);
      renderStage();
    },
    signal
  );

  // Build static shell
  const root = document.createElement("div");
  root.className = "browse-page";
  applyBrowsePageWidth(root, gridState);

  const topBar = document.createElement("div");
  topBar.className = "top-bar top-bar--single-row";

  const spacer = document.createElement("div");
  spacer.className = "search-spacer";

  const searchBoxWrap = document.createElement("div");
  searchBoxWrap.className = "search-box-wrap";

  const searchBox = document.createElement("div");
  searchBox.className = "search-box";
  searchBox.insertAdjacentHTML("beforeend", icons.search("search-icon"));

  const input = document.createElement("input");
  input.type = "text";
  input.name = "search-query";
  input.className = "search-input";
  input.placeholder = t("search.placeholder");
  input.value = query;
  input.tabIndex = 0;
  input.setAttribute("aria-label", t("search.aria"));

  const clearBtn = document.createElement("button");
  clearBtn.type = "button";
  clearBtn.className = "search-clear-btn";
  clearBtn.setAttribute("aria-label", t("search.clearAria"));
  clearBtn.tabIndex = 0;
  clearBtn.innerHTML = `<span class="search-clear-inner">${icons.x("", 14, 2)}</span>`;

  searchBox.append(input);
  searchBoxWrap.appendChild(searchBox);

  const rightWrap = document.createElement("div");
  rightWrap.className = "top-bar-right";
  rightWrap.style.marginLeft = "auto";

  const prevBtn = document.createElement("button");
  prevBtn.type = "button";
  prevBtn.className = "page-nav-btn";
  prevBtn.setAttribute("aria-label", t("common.prevPage"));
  prevBtn.innerHTML = icons.chevronLeft("page-nav-icon");

  const nextBtn = document.createElement("button");
  nextBtn.type = "button";
  nextBtn.className = "page-nav-btn";
  nextBtn.setAttribute("aria-label", t("common.nextPage"));
  nextBtn.innerHTML = icons.chevronRight("page-nav-icon");

  rightWrap.append(prevBtn, nextBtn);
  topBar.append(spacer, searchBoxWrap, rightWrap);

  const stage = document.createElement("div");
  stage.className = "browse-stage";

  root.append(topBar, stage);
  container.replaceChildren(root);

  function syncClearButton() {
    if (query.length > 0) {
      if (!clearBtn.parentElement) {
        searchBox.appendChild(clearBtn);
      }
    } else if (clearBtn.parentElement) {
      clearBtn.remove();
    }
  }

  function focusInputWithoutScroll() {
    try {
      input.focus({ preventScroll: true });
    } catch {
      try {
        input.focus();
      } catch {}
    }
  }

  clearBtn.addEventListener(
    "click",
    () => {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      if (copyFeedbackTimer) {
        clearTimeout(copyFeedbackTimer);
        copyFeedbackTimer = null;
      }
      searchAbort?.abort();
      searchAbort = null;
      isComposing = false;
      cachedSearchQuery = "";
      cachedSearchResults = [];
      query = "";
      results = [];
      loading = false;
      hasError = false;
      page = 0;
      saveSearchPage("", 0);
      input.value = "";
      syncSearchUrl("");
      syncClearButton();
      renderStage();
      focusInputWithoutScroll();
    },
    { signal }
  );

  const goPrev = () => {
    if (!loading && page > 0) {
      page -= 1;
      saveSearchPage(cachedSearchQuery || query, page);
      renderStage();
    }
  };

  const goNext = () => {
    const itemsPerPage = gridState.colsPerRow * gridState.rowsPerPage;
    const totalPages = Math.ceil(results.length / itemsPerPage);
    if (!loading && page < totalPages - 1) {
      page += 1;
      saveSearchPage(cachedSearchQuery || query, page);
      renderStage();
    }
  };

  prevBtn.addEventListener("click", goPrev, { signal });
  nextBtn.addEventListener("click", goNext, { signal });
  attachHorizontalSwipe(stage, goNext, goPrev, signal);
  attachWheelPagination(root, goNext, goPrev, signal);
  attachGridEdgePagination(
    root,
    stage,
    () => page,
    () => loading,
    goNext,
    goPrev,
    signal
  );

  function syncSearchUrl(raw: string) {
    if (typeof window === "undefined") return;
    const trimmed = raw.trim();
    const nextPath = trimmed
      ? `/search?q=${encodeURIComponent(trimmed)}`
      : "/search";
    const curPath = `${window.location.pathname}${window.location.search}`;
    if (curPath !== nextPath) {
      window.history.replaceState(window.history.state, "", nextPath);
    }
    try {
      sessionStorage.setItem("last_browse_path", nextPath);
    } catch {}
  }

  function executeSearch(trimmed: string) {
    if (signal.aborted || !trimmed) return;
    if (searchAbort) {
      searchAbort.abort();
      searchAbort = null;
    }

    loading = true;
    hasError = false;
    renderStage();

    const reqAbort = new AbortController();
    searchAbort = reqAbort;
    const reqSignal = reqAbort.signal;

    api
      .search(trimmed, reqSignal)
      .then((data) => {
        if (signal.aborted || reqSignal.aborted) return;
        const filtered = data.filter(
          (item) =>
            item.media_type === "movie" ||
            item.media_type === "tv" ||
            !item.media_type
        );
        cachedSearchQuery = trimmed;
        cachedSearchResults = filtered;
        results = filtered;
        hasError = false;
      })
      .catch(() => {
        if (signal.aborted || reqSignal.aborted) return;
        results = [];
        hasError = true;
      })
      .finally(() => {
        if (!signal.aborted && !reqSignal.aborted) {
          loading = false;
          renderStage();
        }
      });
  }

  function handleQueryChange(nextVal: string) {
    query = nextVal;
    syncClearButton();

    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    if (searchAbort) {
      searchAbort.abort();
      searchAbort = null;
    }

    const trimmed = query.trim();
    if (trimmed === cachedSearchQuery && cachedSearchResults.length > 0) {
      results = cachedSearchResults;
      loading = false;
      hasError = false;
      page = readSavedSearchPage(trimmed);
      syncSearchUrl(trimmed);
      renderStage();
      return;
    }

    page = 0;
    saveSearchPage(trimmed, 0);
    hasError = false;

    const isShortNonCjk =
      trimmed.length < 2 && !/[\u4e00-\u9fff]/.test(trimmed);
    if (trimmed.length === 0 || isShortNonCjk) {
      if (trimmed.length === 0) {
        cachedSearchQuery = "";
        cachedSearchResults = [];
      }
      results = [];
      loading = false;
      syncSearchUrl(trimmed);
      renderStage();
      return;
    }

    loading = true;
    renderStage();

    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      if (signal.aborted) return;
      syncSearchUrl(trimmed);
      executeSearch(trimmed);
    }, 550);
  }

  input.addEventListener(
    "compositionstart",
    () => {
      isComposing = true;
    },
    { signal }
  );

  input.addEventListener(
    "compositionend",
    () => {
      isComposing = false;
      handleQueryChange(input.value);
    },
    { signal }
  );

  input.addEventListener(
    "input",
    (e: Event) => {
      if (isComposing || (e as InputEvent).isComposing) {
        query = input.value;
        syncClearButton();
        return;
      }
      handleQueryChange(input.value);
    },
    { signal }
  );

  function renderStage() {
    if (signal.aborted) return;
    if (gridRenderAbort) {
      gridRenderAbort.abort();
      gridRenderAbort = null;
    }

    syncClearButton();

    const itemsPerPage = gridState.colsPerRow * gridState.rowsPerPage;
    const totalPages = Math.ceil(results.length / itemsPerPage);

    if (page >= totalPages && totalPages > 0) {
      page = Math.max(0, totalPages - 1);
      saveSearchPage(cachedSearchQuery || query, page);
    }

    prevBtn.disabled = loading || page <= 0;
    nextBtn.disabled = loading || page >= totalPages - 1;

    if (loading) {
      const grid = document.createElement("div");
      grid.className = cn(
        "media-grid",
        GRID_COLS_CLASS[gridState.colsPerRow] || "grid-cols-6",
        GRID_ROWS_CLASS[gridState.rowsPerPage] || "grid-rows-2",
        gridState.compactMeta && "is-compact-meta"
      );
      grid.style.maxHeight = gridState.maxGridHeight
        ? `${gridState.maxGridHeight}px`
        : "";
      renderSkeletonCards(grid, itemsPerPage);
      stage.replaceChildren(grid);
      return;
    }

    const visibleResults = results.slice(
      page * itemsPerPage,
      (page + 1) * itemsPerPage
    );

    if (visibleResults.length > 0) {
      const grid = document.createElement("div");
      grid.className = cn(
        "media-grid",
        GRID_COLS_CLASS[gridState.colsPerRow] || "grid-cols-6",
        GRID_ROWS_CLASS[gridState.rowsPerPage] || "grid-rows-2",
        gridState.compactMeta && "is-compact-meta"
      );
      grid.style.maxHeight = gridState.maxGridHeight
        ? `${gridState.maxGridHeight}px`
        : "";

      gridRenderAbort = new AbortController();
      const placeholderCount = Math.max(0, itemsPerPage - visibleResults.length);

      const preferZhTitle = /[\u4e00-\u9fff]/.test(cachedSearchQuery || query);
      const frag = document.createDocumentFragment();
      visibleResults.forEach((item, index) => {
        frag.appendChild(
          createMediaCard({
            item,
            colsPerRow: gridState.colsPerRow,
            isPriority: index < gridState.colsPerRow,
            showMediaType: true,
            preferZhTitle,
            signal: gridRenderAbort!.signal,
          })
        );
      });
      appendGridPlaceholders(frag, placeholderCount);
      grid.appendChild(frag);
      stage.replaceChildren(grid);
      tryRestoreBrowseFocus(grid);
      return;
    }

    const emptyWrap = document.createElement("div");
    emptyWrap.className = "empty-state";
    const trimmed = query.trim();

    if (hasError && trimmed.length > 0) {
      emptyWrap.innerHTML = `<p class="empty-state-title">${escapeHtml(
        t("search.errorTitle")
      )}</p><p class="empty-state-desc">${escapeHtml(t("search.errorDesc"))}</p>`;
    } else if (trimmed.length > 0 && (trimmed.length >= 2 || /[\u4e00-\u9fff]/.test(trimmed))) {
      emptyWrap.innerHTML = `<p class="empty-state-title">${escapeHtml(
        t("search.noResultsTitle", { query: trimmed })
      )}</p><p class="empty-state-desc">${escapeHtml(t("search.noResultsDesc"))}</p>`;
    } else {
      const emptyStack = document.createElement("div");
      emptyStack.className = "search-empty-stack";

      const pulseWrap = document.createElement("div");
      pulseWrap.className = "search-pulse-card";

      if (cachedPulse && (cachedPulse.views > 0 || cachedPulse.visitors > 0)) {
        const header = document.createElement("div");
        header.className = "search-pulse-header";

        const eyebrow = document.createElement("div");
        eyebrow.className = "search-pulse-eyebrow";
        eyebrow.innerHTML = `<span class="search-pulse-dot" aria-hidden="true"></span><span>${escapeHtml(
          t("search.statsUpdated")
        )}</span>`;

        const tag = document.createElement("span");
        tag.className = "search-pulse-tag";
        tag.textContent = t("search.statsTraffic");

        header.append(eyebrow, tag);

        const metricsRow = document.createElement("div");
        metricsRow.className = "search-pulse-metrics";

        const viewsParts = formatCompactParts(cachedPulse.views);
        const viewsStat = document.createElement("div");
        viewsStat.className = "search-pulse-stat";
        viewsStat.innerHTML = `<span class="search-pulse-num tabular-nums">${escapeHtml(
          viewsParts.num
        )}${
          viewsParts.unit
            ? `<span class="search-pulse-unit">${escapeHtml(viewsParts.unit)}</span>`
            : ""
        }</span><span class="search-pulse-label">${escapeHtml(
          t("search.statsViews")
        )}</span>`;

        const statDivider = document.createElement("div");
        statDivider.className = "search-pulse-divider";
        statDivider.setAttribute("aria-hidden", "true");

        const visitorsParts = formatCompactParts(cachedPulse.visitors);
        const visitorsStat = document.createElement("div");
        visitorsStat.className = "search-pulse-stat";
        visitorsStat.innerHTML = `<span class="search-pulse-num tabular-nums">${escapeHtml(
          visitorsParts.num
        )}${
          visitorsParts.unit
            ? `<span class="search-pulse-unit">${escapeHtml(visitorsParts.unit)}</span>`
            : ""
        }</span><span class="search-pulse-label">${escapeHtml(
          t("search.statsVisitors")
        )}</span>`;

        metricsRow.append(viewsStat, statDivider, visitorsStat);
        pulseWrap.append(header, metricsRow);
        emptyStack.appendChild(pulseWrap);
      }

      const tvCard = document.createElement("div");
      tvCard.className = "search-tv-card";
      tvCardEl = tvCard;
      emptyStack.appendChild(tvCard);
      paintTvInfo();

      emptyWrap.appendChild(emptyStack);
    }
    stage.replaceChildren(emptyWrap);
  }

  syncClearButton();

  if (!tvReleaseFetchStarted && typeof window !== "undefined") {
    tvReleaseFetchStarted = true;
    void fetchTvRelease(false).then(() => {
      if (!signal.aborted) paintTvInfo();
    });
  }

  if (!sourceCountFetchStarted && typeof window !== "undefined") {
    sourceCountFetchStarted = true;
    fetch("/api/app-info", { cache: "default" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { sourceCount?: unknown } | null) => {
        const count = Number(data?.sourceCount || 0);
        if (Number.isFinite(count) && count > 0) {
          cachedSourceCount = count;
          if (!signal.aborted) paintTvInfo();
        } else {
          sourceCountFetchStarted = false;
        }
      })
      .catch(() => {
        sourceCountFetchStarted = false;
      });
  }

  if (!pulseFetchStarted && typeof window !== "undefined") {
    pulseFetchStarted = true;
    fetch("/api/stats", { cache: "default" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { views?: unknown; visitors?: unknown } | null) => {
        const views = Number(data?.views || 0);
        const visitors = Number(data?.visitors || 0);
        if (
          Number.isFinite(views) &&
          Number.isFinite(visitors) &&
          (views > 0 || visitors > 0)
        ) {
          cachedPulse = { views, visitors };
          if (
            !signal.aborted &&
            !loading &&
            results.length === 0 &&
            query.trim().length === 0
          ) {
            renderStage();
          }
        } else {
          pulseFetchStarted = false;
        }
      })
      .catch(() => {
        pulseFetchStarted = false;
      });
  }

  if (
    urlQuery &&
    (urlQuery !== cachedSearchQuery || cachedSearchResults.length === 0)
  ) {
    syncSearchUrl(urlQuery);
    executeSearch(urlQuery);
  } else {
    renderStage();
  }

  // Auto-focus empty search input on mount without scrolling container
  if (query.trim().length === 0 && results.length === 0 && !hasPendingBrowseFocus()) {
    focusInputWithoutScroll();
  }

  return {
    destroy() {
      ac.abort();
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      if (copyFeedbackTimer) {
        clearTimeout(copyFeedbackTimer);
        copyFeedbackTimer = null;
      }
      if (tvCheckFeedbackTimer) {
        clearTimeout(tvCheckFeedbackTimer);
        tvCheckFeedbackTimer = null;
      }
      tvCardEl = null;
      searchAbort?.abort();
      gridRenderAbort?.abort();
      container.replaceChildren();
    },
  };
}
