# Balance X

Version **1.1.0**, app ID **1141726**. Black watch face with white Balance 3 digits for round-screen Amazfit watches: 480×480 (Balance 2 family, Balance 3, Balance, Active Max, Cheetah Pro, T-Rex 3 family and others), 466×466 (Active 3 Premium, Cheetah 2 Pro, T-Rex 3 Pro 44 mm, T-Rex Dual Solar) and 454×454 (T-Rex 2, Cheetah Round, T-Rex Ultra). Each target ships native-resolution artwork under `assets/r480`, `assets/r466` and `assets/r454`; widget geometry is written in a 480-pixel reference space and scaled at runtime from the device width.

## Face and editor settings

The centre uses the white Balance 3 numerals. The face draws layered glow and field-arc artwork, curved rim complications, weather icon/frames, temperature, a battery bar overlay and a heart-rate rail with a sliding dot.

Long-press the face and open the pencil/edit screen. The compact 24px Infocal-Classic-style editor has 9 rows:

- **Top, Top right, Bottom right, Bottom, Bottom left, Top left** — six independent edge complication slots. Each opens a native full-screen list with the 12 Infocal Classic fields: Date, World time, Distance, Battery, Steps, Next sun event, Calories, Heart rate, Temperature, Sunrise, Sunset, Empty. Defaults: Date, World time, Distance, Battery, Steps, Next sun event.
- **Main** — 21 colours. Index 0 is the original green; recolours the glow, field arcs, weather icon, battery overlays and heart dot through pre-generated variants.
- **Accent** — 21 colours (original white first). Recolours all rim complication text (`rim/text/{accent}/*`).
- **AOD** — Time (default) or Full. Full draws the tick ring and the six rim texts in grey from the last awake snapshot, restored cold from `balance21-aod.bin`.

Edge fields render in the accent colour, e.g. `FRI 27 NOV`, `EST 04:09`, `DIST 6.4 KM`, `BATT 78%`, `STEPS 8496`, `SET 15:42`, `CAL 1234`, `HR 56`, `TEMP 21C`, `RISE 07:12`.

## Balance Timer and companion apps

Companion: **Balance Timer**, app ID **1139772**. Any edge slot set to **World time** shows the first world clock normally (`EST` + time, with the New York/Washington DST-aware fallback) and switches to a curved `TMR MM:SS` / `TMR H:MM:SS` countdown while Balance Timer runs. Tapping that slot opens Balance Timer when installed. Tapping the heart-rate area opens **Health Overview** (app ID 1139582) when installed. Launches are checked with `getAppIdByName` so nothing happens if the companion app is absent.

The runtime uses the modern API 2.0 bridge in `modern-adapter.txt` (`@zos/ui`, `@zos/sensor`, `@zos/router`, `@zos/fs`, `@zos/device` and guarded `@zos/share-storage`). API 2.0 keeps T-Rex 2 (API 2.1) compatibility; on firmware without share-storage the World time slot shows world time only. Only an active countdown gets a one-second interval; intervals stop in AOD, on pause/destroy and when the countdown ends. It shares timer state through storage key `balance21-timer` (same protocol as Timers Arrow).

## Build

```powershell
npm install
npm run generate
npm test
npm run build
npm run verify
npm run preview
```

`npm run generate` rebuilds `watchface/index.js` from `baseline-runtime.txt` and `modern-adapter.txt` (via `scripts/balance21-timer-runtime.cjs`). `npm run artwork` regenerates `assets/r480` with `scripts/artwork-layers.cjs` (requires the local Windows Arial font) and rescales `assets/r466`/`assets/r454`; committed assets mean normal builds do not need those fonts. `npm run build` builds all declared targets; `npm run verify [zab]` checks packaged assets, device sources and editor rows. `npm run preview` uploads a developer preview and regenerates `install-qr.png` and `preview-url.txt`.

## History

- 1.0.x: original Balance X for Balance 2 (480×480).
- **1.1.0**: configurable six-slot edge complications with native field lists, Main/Accent colour settings, three native resolutions (480/466/454), modern API bridge and compact 9-row editor.
