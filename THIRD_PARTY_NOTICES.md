# Third-party notices

This repository redistributes the following third-party components. Each component remains under its own license; the project's AGPL-3.0 license does not replace those terms.

| Component | Version | Location | License | Copyright |
| --- | --- | --- | --- | --- |
| hls.js (light build) | 1.7.4 | `public/vendor/hls.light-1.7.4.min.js` | Apache-2.0 (see `licenses/Apache-2.0.txt` and `public/vendor/hls.js.LICENSE.txt`) | Copyright (c) 2017 Dailymotion |
| @websr/websr | 0.1.1 | `public/upscaler/websr.js` | MIT (see `public/upscaler/websr.LICENSE.txt`) | Copyright (c) 2023 Sam Bhattacharyya |
| @websr/webgl | 0.1.0 | `public/upscaler/websr-webgl.js` | MIT (see `public/upscaler/websr-webgl.LICENSE.txt`) | Copyright (c) 2025-2026 Sam Bhattacharyya |
| FreeSurround AudioWorklet port | - | `public/audio/surround-worklet.js` | GPL-3.0-or-later (license header retained in file) | Copyright (C) 2007-2010 Christian Kothe; Copyright (C) 2014-2015 Team Kodi |

## Modifications

- The minified files under `public/vendor` and `public/upscaler` are unmodified upstream build artifacts; a license banner comment was prepended to each.
- `public/audio/surround-worklet.js` is a JavaScript port of Kodi's adsp.freesurround and retains its original GPL license header.
