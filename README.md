# 101Movies

极简风格的电影、剧集与动漫浏览及 HLS 播放器，使用原生 TypeScript 和 CSS 编写，无任何 UI 框架。

> **关于本 fork：** 这是 [dexterchock/101movies](https://github.com/dexterchock/101movies) 的个人 fork，部署在 [101movies-8df.pages.dev](https://101movies-8df.pages.dev/)（Cloudflare Pages + Cloudflare D1）。播放器与界面沿用上游，部署相关的配置与 Android TV 打包见下文。

![101Movies Preview](docs/preview.png)

## 播放器功能

![101Movies 播放器控制栏](docs/ui-player-controls.svg)

* **进度条预览** *(桌面端)*：悬停或拖动进度条直接预览画面缩略帧
* **5.1 / 7.1 环绕声** *(桌面端，6 声道及以上)*：原生 Web Audio 上混，支持全屏生效与多声道直通
* **AI 2× 超分** *(桌面端，WebGPU / WebGL2)*：实时 Anime4K 画质增强，自动切换动漫与真人模型
* **轻量弹幕** *(桌面端，中文界面)*：2D Canvas 渲染在画面上方区域，不挡字幕

## 多季、多源与跨设备同步

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/ui-episodes.svg" width="100%" alt="多季整合与多源切换界面" />
      <p><strong>单页多季整合与多源切换</strong></p>
      <ul>
        <li>多季剧集与番剧整合在同一页面</li>
        <li>支持下一集、自动连播与精确续播</li>
        <li>支持自动容灾、重试与手动搜索切换匹配</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <img src="docs/ui-sync.svg" width="100%" alt="免账号 8 位码跨设备同步界面" />
      <p><strong>免账号跨设备同步</strong></p>
      <ul>
        <li>使用 8 位临时配对码（去掉易混淆的 0/O、1/I）连接手机、电脑与电视；配对接口按 IP 限流</li>
        <li>同步观看历史（含精确进度）与收藏列表</li>
        <li>首次配对自动合并双方记录</li>
        <li>同步数据存于本 fork 自建的 Cloudflare D1 数据库（<code>101movies-sync</code>）；单设备无需先配对也会自动备份</li>
      </ul>
    </td>
  </tr>
</table>

## 核心亮点

* **浏览器端去广告**：通过 TS PTS 跳转跳过片头与插播片段；仓库只包含公开的开源实现，不再包含构建期注入的闭源 `.m3u8` 过滤覆盖层
* **无广告、免账号、零追踪**：无任何广告弹窗，无需注册，不追踪用户行为
* **极简 OLED 纯黑界面**：纯黑 `#000000` 设计，集成 TMDB 趋势、榜单、搜索与中英双语
* **全平台兼容**：适配手机、平板、电脑、PWA 及 Samsung Tizen 4.0 / Chromium 56 智能电视

![101Movies Social Preview](public/og-image.png)

## 本 fork 的配置

* **播放源：** 78 个 VOD 源配置在 `wrangler.toml` 的 `[vars]` 中（`VOD_SITES_JSON`），播放器里显示各源的真实名称。
* **存储：** `wrangler.toml` 中绑定了 Cloudflare D1 数据库（`DB` → `101movies-sync`，用于设备同步与弹幕缓存；`CATALOG_DB` → `101movies-catalog`）。
* **搜索页：** Search 页有 TV 信息卡，显示 Android TV APK 最新版本、发布日期与片源数量，并可检查更新。

## Android TV 电视端

本 fork 提供自有 Android TV APK（包名 `org.situ.movies101tv`），是打开本站的轻量 WebView 壳，支持遥控器方向键导航、返回键处理，并带版本桥，Search 页可对比本机版本与最新版（版本桥自 v1.0.1 起提供）。

* **下载：** [101movies-8df.pages.dev/downloads/101movies-tv.apk](https://101movies-8df.pages.dev/downloads/101movies-tv.apk) 或 [GitHub Releases](https://github.com/dxs1256/101movies/releases) 页面。站点构建时会自动把最新版 Release 的 APK 拉到 `/downloads/`。
* **发版：** 推送 `tv-v*` 标签会触发 `Android TV Release` GitHub Actions 工作流，按标签盖版本号、编译签名并发布为 GitHub Release。
* **安装：** 在 Android TV / Google TV 设备或电视盒子上侧载 APK，再用 8 位同步码与网页端配对，即可共享观看历史与收藏。

## 本地运行

需要 Node.js 22+ 和免费的 [TMDB API 密钥](https://www.themoviedb.org/settings/api)。

```bash
npm install
```

本 fork 的线上源配置与 D1 绑定写在 `wrangler.toml` 里；本地开发时请改用 `.env` 提供你自己的配置：

创建 `.env`：

```env
TMDB_API_KEY=your_tmdb_api_key
VOD_SITES_JSON='[{"id":"example","name":"Server 1","api":"https://example.com/api.php/provide/vod","enabled":true,"tier":3}]'

# 必需：VOD 代理签名密钥，至少 32 个字符（例如用 `openssl rand -hex 32` 生成）。
# 未配置时 /api/vod/proxy 返回 503，解析结果不会带可播放的代理地址。
VOD_PROXY_SECRET=replace_with_at_least_32_random_characters

# 可选配置
# DANMU_API_URL=https://your-danmu.example.com/token
# 本地无 TMDB 密钥时回退的远端 API 源（留空则不回退，不会内置任何线上域名）
# VITE_REMOTE_API_ORIGIN=https://your-primary.example.com
# 主 API 限流/故障时的备用 API 源（仅构建期生效，不再接受 localStorage 覆盖）
# VITE_BACKUP_API_ORIGIN=https://your-backup.example.com
```

```bash
npm run dev
```

## 免责声明

本仓库仅包含前端界面、元数据工具及播放器辅助代码，不托管也不内置任何视频文件或第三方播放源。播放源接口属于部署者自行提供的配置。

## 联系

关于本 fork 的问题或建议，请在本仓库的 [Issues](https://github.com/dxs1256/101movies/issues) 中提出。

## 开源协议

[AGPL-3.0](LICENSE)
