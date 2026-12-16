English | [简体中文](README.zh.md)

# 101Movies

Minimalist movie, TV, and anime browser with an HLS player built in Vanilla TypeScript and CSS. Zero UI frameworks.

> **About this fork:** This is a personal fork of [dexterchock/101movies](https://github.com/dexterchock/101movies), deployed at [101movies-8df.pages.dev](https://101movies-8df.pages.dev/) on Cloudflare Pages with Cloudflare D1 storage. It keeps the upstream player and UI, with the deployment-specific configuration and Android TV packaging described below.

![101Movies Preview](docs/preview.png)

## Player Features

![101Movies Player Controls](docs/ui-player-controls.svg)

* **Seek Preview** *(Desktop)*: Hover or scrub thumbnails directly above the progress bar
* **5.1 / 7.1 Surround** *(Desktop, 6+ channels)*: Native Web Audio upmixer with fullscreen support and automatic multichannel passthrough
* **AI 2× Upscale** *(Desktop, WebGPU / WebGL2)*: Real time Anime4K upscaling with automatic anime and live action weights
* **Danmaku** *(Desktop, Chinese UI)*: Lightweight 2D Canvas overlay in the upper area

## Seasons, Sources & Sync

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/ui-episodes.svg" width="100%" alt="Multi Season Integration and Source Switching" />
      <p><strong>Multi Season &amp; Sources in One Page</strong></p>
      <ul>
        <li>Merges multi season shows into one unified page</li>
        <li>Next Episode control, Auto Next, and exact resume</li>
        <li>Auto failover, retry, and Switch Match search</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <img src="docs/ui-sync.svg" width="100%" alt="No Account 4 Digit Device Sync" />
      <p><strong>Cross Device Sync (No Account)</strong></p>
      <ul>
        <li>Pair phone, PC, and TV with a 4 digit code</li>
        <li>Syncs History (with timestamps) and Saved list</li>
        <li>Merges lists automatically on first pair</li>
        <li>Backed by this fork's own Cloudflare D1 database (<code>101movies-sync</code>); a single device also auto-backs up without pairing first</li>
      </ul>
    </td>
  </tr>
</table>

## Highlights

* **Spliced Ad Filtering**: Private `.m3u8` filter plus client side MPEG TS PTS ad skipping
* **No Ads, No Accounts, No Tracking**: Zero popups, zero sign ups, zero analytics tracking
* **Minimal OLED UI**: Pure `#000000` layout with TMDB trending, rankings, search, and EN / 简体中文 switcher
* **Every Screen**: Runs on phones, tablets, desktops, PWAs, and Samsung Tizen 4.0 / Chromium 56 TVs

![101Movies Social Preview](public/og-image.png)

## This fork's configuration

* **Playback sources:** 78 VOD sources are configured in `wrangler.toml` under `[vars]` as `VOD_SITES_JSON`. Source labels in the player show each source's real configured name.
* **Storage:** Cloudflare D1 databases are bound in `wrangler.toml` (`DB` → `101movies-sync` for device sync and danmaku cache, `CATALOG_DB` → `101movies-catalog`).
* **Search page:** The Search tab shows a TV info card with the latest Android TV APK version, release date, source count, and a check-for-updates button.

## Android TV app

This fork ships its own Android TV APK (package `org.situ.movies101tv`). It is a lightweight WebView shell that opens this site, with D-pad navigation, Back-button handling, and a version bridge so the Search page can compare the installed version against the latest release (bridge included from v1.0.1).

* **Download:** [101movies-8df.pages.dev/downloads/101movies-tv.apk](https://101movies-8df.pages.dev/downloads/101movies-tv.apk) or the [GitHub Releases](https://github.com/dxs1256/101movies/releases) page. The site build fetches the latest release APK into `/downloads/` automatically.
* **Releases:** Pushing a `tv-v*` tag runs the `Android TV Release` GitHub Actions workflow, which stamps the version from the tag, builds and signs the APK, and publishes it as a GitHub Release.
* **Install:** Sideload the APK on an Android TV / Google TV device or TV box, then pair it with the web version using the 4-digit sync code to share history and saved items.

## Run locally

Requires Node.js 22+ and a free [TMDB API key](https://www.themoviedb.org/settings/api).

```bash
npm install
```

In this fork, the production source list and D1 bindings live in `wrangler.toml`; for local development, provide your own values via `.env` instead:

Add `.env`:

```env
TMDB_API_KEY=your_tmdb_api_key
VOD_SITES_JSON='[{"id":"example","name":"Server 1","api":"https://example.com/api.php/provide/vod","enabled":true,"tier":3}]'

# Optional
# VOD_PROXY_SECRET=your_random_secret
# DANMU_API_URL=https://your-danmu.example.com/token
```

```bash
npm run dev
```

## Disclaimer

This repository contains only the frontend UI, metadata helpers, and player utilities. It does not host or bundle any video files or third party streaming sources. Playback source endpoints are configuration supplied by whoever deploys the site.

## Contact

For questions or feedback about this fork, please open an issue in [this repository's Issues](https://github.com/dxs1256/101movies/issues).

## License

[AGPL-3.0](LICENSE)
