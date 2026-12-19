# Balance X

Version **1.0.8**, app ID **1141726**. Watch face for Amazfit Balance 2 (480x480, Zepp OS API 4.0+), with all six Balance 2 device sources declared (classic and latest firmware).

Balance X uses the white Balance 3 digits in the centre. The curved rim shows the date, world clock (EST.), steps, distance and battery bars, with weather and heart-rate dot rails above and below the time. The AOD editor offers a full or lean AOD view.

Companion: **Balance Timer**, app ID **1139772**. Tap the right-hand rim panel to open the timer app. When no timer is active the panel shows the EST. world clock; while Balance Timer runs, the same curved glyphs show `TMR MM:SS` or `TMR H:MM:SS`. Stopped, finished or invalid state returns to world time. It shares timer state through storage key `balance21-timer` (same protocol as Balance 2.1 Timer).

`npm run generate` rebuilds `watchface/index.js` from `baseline-runtime.txt`, `modern-adapter.txt` and `metrics.json`. `scripts/artwork.cjs` regenerates the committed assets under `assets/active-max/`; it needs the locally installed Windows Arial font and a rim font path in the `RIM_FONT` environment variable. Committed assets mean normal builds do not need those fonts.

Build and check:

```powershell
npm install
npm test
npm run build
npm run verify
npm run preview
```

`npm run build` writes the installation package to `dist/*.zab`. `npm run preview` uploads a developer preview and regenerates `install-qr.png` and `preview-url.txt`.
