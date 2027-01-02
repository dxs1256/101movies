import { MEDIA_CATEGORIES, type MediaCategoryOption } from "./types";

export type UiLang = "en" | "zh";

// The UI is Simplified Chinese only. The union keeps "en" because the
// episode-label matcher still normalizes English source labels; nothing
// user-facing switches languages anymore.
let currentLang: UiLang = "zh";
const listeners = new Set<(lang: UiLang) => void>();

export function syncDocumentLang(): void {
  if (typeof document === "undefined" || !document.documentElement) return;
  document.documentElement.lang = "zh-CN";
}

syncDocumentLang();

// Clean up any language preference left over from the bilingual era.
try {
  if (typeof window !== "undefined" && window.localStorage) {
    window.localStorage.removeItem("ui_lang");
  }
} catch {}

export function getLang(): UiLang {
  return currentLang;
}

export function isZh(): boolean {
  return currentLang === "zh";
}

export function onLangChange(
  listener: (lang: UiLang) => void,
  signal?: AbortSignal
): () => void {
  listeners.add(listener);
  const cleanup = () => {
    listeners.delete(listener);
  };
  if (signal) {
    if (signal.aborted) {
      cleanup();
    } else {
      signal.addEventListener("abort", cleanup, { once: true });
    }
  }
  return cleanup;
}

const CATEGORY_ZH_MAP: Record<string, string> = {
  all: "全部",
  hk: "国产",
  jp: "日本",
  kr: "韩国",
  action: "动作",
  scifi: "科幻",
  comedy: "喜剧",
  drama: "剧情",
  animation: "动画",
  thriller: "惊悚",
  crime: "犯罪",
  mystery: "悬疑",
  horror: "恐怖",
  romance: "爱情",
};

export function getLocalizedCategories(): MediaCategoryOption[] {
  return MEDIA_CATEGORIES.map((cat) => ({
    id: cat.id,
    label: CATEGORY_ZH_MAP[cat.id] || cat.label,
  }));
}

export const TMDB_GENRE_ZH_MAP: Record<number, string> = {
  28: "动作",
  12: "冒险",
  16: "动画",
  35: "喜剧",
  80: "犯罪",
  99: "纪录片",
  18: "剧情",
  10751: "家庭",
  14: "奇幻",
  36: "历史",
  27: "恐怖",
  10402: "音乐",
  9648: "悬疑",
  10749: "爱情",
  878: "科幻",
  10770: "电视电影",
  53: "惊悚",
  10752: "战争",
  37: "西部",
  10759: "动作冒险",
  10762: "儿童",
  10763: "新闻",
  10764: "真人秀",
  10765: "科幻奇幻",
  10766: "肥皂剧",
  10767: "脱口秀",
  10768: "战争政治",
};

export function getLocalizedGenreName(
  genre: { id: number; name: string }
): string {
  return TMDB_GENRE_ZH_MAP[genre.id] || genre.name;
}

export function formatEpisodeLabel(
  rawName: string,
  index: number,
  lang: UiLang = currentLang
): string {
  const trimmed = rawName.trim();

  // Format air-date variety episodes (e.g. "20230730", "20260905回顾特辑", "2026428特别加更")
  const fullDateMatch = trimmed.match(
    /^((?:19|20)\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(.*)$/
  );
  if (fullDateMatch) {
    const datePart = `${fullDateMatch[1]}-${fullDateMatch[2]}-${fullDateMatch[3]}`;
    const suffix = fullDateMatch[4].trim();
    return suffix ? `${datePart} ${suffix}` : datePart;
  }

  const shortMonthDateMatch = trimmed.match(
    /^((?:19|20)\d{2})([1-9])(0[1-9]|[12]\d|3[01])([\u4e00-\u9fff].+)$/
  );
  if (shortMonthDateMatch) {
    return `${shortMonthDateMatch[1]}-0${shortMonthDateMatch[2]}-${shortMonthDateMatch[3]} ${shortMonthDateMatch[4].trim()}`;
  }

  if (lang === "zh") {
    if (!trimmed) return `第${index + 1}集`;
    if (/^\d{1,4}$/.test(trimmed)) return `第${parseInt(trimmed, 10)}集`;
    const enEpMatch = trimmed.match(/^Ep\s*0*(\d+)$/i);
    if (enEpMatch) return `第${enEpMatch[1]}集`;
    const zhEpMatch = trimmed.match(/^第\s*0*(\d+)\s*([集期话回])$/);
    if (zhEpMatch) return `第${zhEpMatch[1]}${zhEpMatch[2]}`;
    if (/^Full$/i.test(trimmed)) return "正片";
    if (/^Trailer$/i.test(trimmed)) return "预告";
    return trimmed;
  }

  if (!trimmed) return `Ep ${index + 1}`;
  const epMatch = trimmed.match(/^第\s*0*(\d+)\s*[集期话回]$/);
  if (epMatch) {
    return `Ep ${epMatch[1]}`;
  }
  if (/^\d{1,4}$/.test(trimmed)) {
    return `Ep ${parseInt(trimmed, 10)}`;
  }
  if (/^(正片|高清|超清|蓝光|HD|Full|BD|TC|1080[pP]|720[pP]|4[kK])$/i.test(trimmed)) {
    return trimmed
      .replace("正片", "Full")
      .replace("高清", "HD")
      .replace("超清", "FHD")
      .replace("蓝光", "Blu-ray");
  }
  if (trimmed.includes("预告")) {
    return "Trailer";
  }
  return trimmed;
}

const MESSAGES = {
  zh: {
    "nav.aria": "主导航",
    "nav.trending": "热门",
    "nav.rankings": "榜单",
    "nav.history": "历史",
    "nav.saved": "收藏",
    "nav.search": "搜索",
    "type.all": "全部",
    "type.movies": "电影",
    "type.shows": "剧集",
    "type.movieSingular": "电影",
    "type.showSingular": "剧集",
    "type.tvSeriesLabel": "剧集",
    "type.aria": "内容类型",
    "common.untitled": "未命名",
    "common.prevPage": "上一页",
    "common.nextPage": "下一页",
    "common.scrollCatsLeft": "向左滚动分类",
    "common.scrollCatsRight": "向右滚动分类",
    "common.scrollYearsNew": "滚动至更新年份",
    "common.scrollYearsOld": "滚动至更早年份",
    "home.errorTitle": "内容加载失败",
    "home.errorDesc": "点击当前选中的分类可重新加载。",
    "home.emptyTitle": "暂无相关影视",
    "home.emptyDesc": "请尝试切换其他分类或类型。",
    "rankings.errorTitle": "{year} 年榜单加载失败",
    "rankings.errorDesc": "点击当前年份或分类可重试。",
    "rankings.emptyTitle": "暂无 {year} 年榜单内容",
    "rankings.emptyDesc": "请尝试选择其他年份或切换分类。",
    "search.placeholder": "电影、剧集、演员...",
    "search.aria": "搜索电影、剧集与演员",
    "search.clearAria": "清空搜索",
    "search.emptyHint": "输入片名搜索电影或剧集...",
    "search.statsUpdated": "每小时更新",
    "search.statsTraffic": "7天流量",
    "search.statsViews": "浏览量",
    "search.statsVisitors": "访客数",
    "search.contactTitle": "联系",
    "search.copyEmailAria": "复制邮箱地址",
    "search.copied": "已复制",
    "search.bookmarkBadge": "防迷路",
    "search.bookmarkAria": "打开永久防迷路页 101go.pages.dev",
    "search.noResultsTitle": "未找到与“{query}”相关的影视",
    "search.noResultsDesc": "请检查拼写或尝试更换其他关键词。",
    "search.errorTitle": "搜索暂时不可用",
    "search.errorDesc": "请检查网络后稍后再试。",
    "collection.sync": "同步",
    "collection.synced": "已同步",
    "collection.syncPaused": "已暂停",
    "collection.syncAriaOff": "跨设备同步",
    "collection.syncAriaOn": "已开启设备同步",
    "collection.syncAriaPaused": "设备同步已暂停（今日额度已用完）",
    "collection.clear": "清空",
    "history.filterAria": "观看历史筛选",
    "history.clearTitle": "清空历史",
    "history.removeLabel": "从历史移除",
    "history.emptyAllTitle": "暂无观看记录",
    "history.emptyAllDesc": "开始观看电影或剧集后，进度将保存在这里方便续播。",
    "history.emptyMoviesTitle": "暂无电影观看记录",
    "history.emptyShowsTitle": "暂无剧集观看记录",
    "history.emptyFilteredDesc": "请尝试切换筛选标签或观看更多影片。",
    "saved.filterAria": "收藏筛选",
    "saved.clearTitle": "清空收藏",
    "saved.removeLabel": "取消收藏",
    "saved.emptyAllTitle": "暂无收藏影片",
    "saved.emptyAllDesc": "打开任意电影或剧集详情页点击收藏即可添加到这里。",
    "saved.emptyMoviesTitle": "暂无收藏电影",
    "saved.emptyShowsTitle": "暂无收藏剧集",
    "saved.emptyFilteredDesc": "请尝试切换筛选标签或在详情页收藏更多影片。",
    "sync.title": "设备同步",
    "sync.closeAria": "关闭同步弹窗",
    "sync.subtitleSynced": "观看历史与收藏列表实时同步",
    "sync.subtitleUnpaired": "无需账号即可跨设备同步历史与收藏",
    "sync.bannerSynced": "已与您的设备保持同步",
    "sync.bannerPaused": "同步已暂停 · {time}后恢复",
    "sync.labelAddDevice": "添加新设备",
    "sync.labelThisDevice": "本设备配对码",
    "sync.generating": "生成中...",
    "sync.expiresIn": "有效期 {time}",
    "sync.codeExpired": "配对码已过期",
    "sync.refreshCode": "重新获取配对码",
    "sync.hintSynced": "在其他设备上输入此配对码即可加入同步",
    "sync.hintUnpaired": "在另一台设备上输入此 8 位配对码",
    "sync.pairLabel": "输入其他设备的配对码",
    "sync.pairAria": "输入 8 位字母数字配对码",
    "sync.pairAutoHint": "输入全部 8 位字母数字后自动完成配对",
    "sync.pairing": "正在配对并合并列表...",
    "sync.stop": "停止同步",
    "sync.keep": "保留本地数据",
    "sync.clearDisconnect": "清空并断开",
    "sync.errFetch": "无法连接同步服务器。",
    "sync.errInvalidCode": "配对码无效或已过期。",
    "sync.errFourDigits": "请输入有效的 8 位字母数字配对码（不区分大小写）。",
    "sync.errRateLimited": "尝试次数过多，请 1 分钟后再试。",
    "sync.errCreateFailed": "生成配对码失败。",
    "sync.errDailyLimit": "今日同步额度已用完，请在{time}后重试。",
    "sync.errNetworkPair": "配对时发生网络错误，请重试。",
    "player.back": "返回",
    "player.backAria": "返回",
    "player.infoOpenAria": "查看影片详情",
    "player.seasonCountSingle": "共 1 季",
    "player.seasonsCount": "共 {count} 季",
    "player.upscale": "超分",
    "player.upscaleAria": "AI 超分",
    "player.surround51Aria": "5.1 环绕声",
    "player.surround71Aria": "7.1 环绕声",
    "player.danmaku": "弹幕",
    "player.danmakuAriaOn": "弹幕 (D)",
    "player.danmakuAriaOff": "弹幕 (D)",
    "player.enterFullscreenAria": "全屏 (F)",
    "player.exitFullscreenAria": "退出全屏 (F)",
    "player.enterPipAria": "画中画",
    "player.exitPipAria": "退出画中画",
    "player.playAria": "播放 (空格)",
    "player.pauseAria": "暂停 (空格)",
    "player.nextEpisodeAria": "下一集",
    "player.muteAria": "静音 (M)",
    "player.unmuteAria": "取消静音 (M)",
    "player.volumeAria": "音量",
    "player.seekAria": "播放进度",
    "player.endsAt": "{time} 结束",
  "player.speedAria": "倍速",
  "player.moreAria": "更多操作",
  "player.gestureSeekBackShort": "-10秒",
  "player.gestureSeekForwardShort": "+10秒",
  "player.gestureSecondsUnit": "秒",
  "player.gestureVolume": "音量 {val}%",
  "player.gestureBrightness": "亮度 {val}%",
  "player.gestureSpeedBoost": "{rate} 倍速播放中",
    "player.speed": "播放速度",
    "player.upscaleLabel": "AI 超分",
    "player.save": "收藏",
    "player.saved": "已收藏",
    "player.imdbAria": "打开 IMDb 页面",
    "player.episodes": "选集",
    "player.seasonEpisodes": "第{season}季 · 选集",
    "player.seasonName": "第{season}季",
    "player.selectEpisode": "剧集",
    "player.selectSeasonEpisode": "季与剧集",
    "player.epsCount": "共 {count} 集",
    "player.sortNewestAria": "切换为最新集数在前",
    "player.sortOldestAria": "切换为最早集数在前",
    "player.autoNext": "自动连播",
    "player.autoNextAriaOn": "自动连播：已开启",
    "player.autoNextAriaOff": "自动连播：已关闭",
    "player.closeEpisodesAria": "关闭选集列表",
    "player.noStreams": "暂未找到可用播放源。",
    "player.streamInterrupted": "播放中断，可重试当前线路或切换其他线路。",
    "player.nextServer": "切换线路",
    "player.retry": "重试",
    "player.prevServersAria": "上一组线路",
    "player.nextServersAria": "下一组线路",
    "player.highPing": "高延迟",
    "player.minutes": "{mins} 分钟",
    "player.resume": "续播",
    "player.resumeAt": "续播 · {time}",
    "player.resumeEp": "续播 {ep}",
    "player.resumeEpAt": "续播 {ep} · {time}",
    "player.manualSearchAria": "手动搜索或切换资源",
    "player.manualSearchTitle": "切换匹配资源",
    "player.manualSearchPlaceholder": "输入中文或英文片名...",
    "player.manualSearchBtn": "搜索",
    "player.manualSearching": "正在搜索片源...",
    "player.manualNoMatches": "未找到可播放资源，请尝试其他关键词。",
    "player.loadingSeason": "正在加载第{season}季...",
    "player.seasonNotFound": "未找到第{season}季资源，可点击右上角搜索手动切换。",
    "player.searchFallback": "手动搜索",
    "player.douban": "豆瓣",
    "player.doubanAria": "在豆瓣查看",
    "player.customSourceTag": "手动",
    "player.serverLabel": "线路 {num}",
    "player.backToSearchAria": "返回搜索结果",
    "player.resetManualAria": "恢复默认匹配",
    "player.copied": "已复制",
    "move.badge": "新域名",
    "move.posterSub": "网站已迁移",
    "move.posterCta": "立即前往",
    "move.cardTitle": "已迁移至 101movies.cc",
    "move.cardSubtitle": "新域名",
    "move.cardAria": "网站已迁移至 101movies.cc，点击查看迁移选项",
    "move.modalTitle": "已迁移至 101movies.cc",
    "move.modalSubtitle": "全新独立域名",
    "move.modalDesc":
      "欢迎收藏新域名 101movies.cc。由于浏览器本地记录按域名隔离，如需保留观看历史与收藏列表，请先使用 8 位同步码同步后再前往新站。",
    "move.modalSyncTip":
      "点击下方同步获取 8 位配对码，前往 101movies.cc 的历史或收藏页输入即可迁移。",
    "move.goBtn": "前往 101movies.cc",
    "move.syncBtn": "先同步历史与收藏",
    "move.syncBtnSynced": "查看 8 位同步码",
    "move.closeAria": "关闭提示",
    "guide.title": "收藏防迷路网址",
    "guide.subtitle": "防止域名变更或失联",
    "guide.desc":
      "建议收藏永久入口 101go.pages.dev，若域名变更或无法访问可随时找回。此网址也随时可在「搜索」页找到。",
    "guide.copy": "复制",
    "guide.copied": "已复制",
    "guide.copyAria": "复制永久防迷路网址 101go.pages.dev",
    "guide.openAria": "在新标签页打开 101go.pages.dev",
    "guide.dismiss": "知道了",
    "guide.closeAria": "关闭防迷路提示",
  },
} as const;

export type I18nKey = keyof typeof MESSAGES.zh;

export function t(
  key: I18nKey,
  vars?: Record<string, string | number>
): string {
  const dict = MESSAGES.zh;
  let str: string = dict[key] ?? String(key);
  if (vars) {
    for (const k of Object.keys(vars)) {
      str = str.split(`{${k}}`).join(String(vars[k]));
    }
  }
  return str;
}
