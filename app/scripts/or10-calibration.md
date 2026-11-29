# OR10 calibration of the photo check (src/photoCheck.ts)

Rule, written before the numbers: no real photo the reader read well may get a warning. Thresholds sit well outside the real photos' range on each measure.
Method: `python3 scripts/or10-dump-gray.py <dir> [mode]` writes each real photo as 8-bit brightness at long side 640 (PIL bicubic; the page uses the browser canvas, so the figures can differ a little), then `npx vite-node scripts/or10-calibrate.ts <dir>` runs the app's own `measurePhoto` and `photoWarning` on them.
Photos: the 24 real photos of the kit (real-photos R01 to R14, real-photos-heldout H01 to H10). Read well = the reader found 60% or more of the key's certain dishes (same rule as or6b-calibrate.ts): R01, R04, R05, R06, R12, H01, H03, H04, H10 (9). Read poorly: 12. No usable read: R13, R14, H08.

## Real photos, as they are

thresholds: {"minLong":700,"minShort":360,"minBright":140,"minSharp":300}
| Photo | Reader | long | short | bright99 | sharp | warning |
|---|---|---|---|---|---|---|
| H01 | read well | 1920 | 1446 | 240 | 4345.7 | - |
| H02 | read poorly | 2550 | 1920 | 207 | 2582.8 | - |
| H03 | read well | 2048 | 1536 | 222 | 1625.2 | - |
| H04 | read well | 2160 | 1381 | 239 | 1579.1 | - |
| H05 | read poorly | 2048 | 1536 | 252 | 2732.7 | - |
| H06 | read poorly | 2550 | 1920 | 226 | 1703.4 | - |
| H07 | read poorly | 2560 | 1920 | 208 | 2304.6 | - |
| H08 | no usable read | 2560 | 1920 | 175 | 2475.0 | - |
| H09 | read poorly | 1920 | 1440 | 230 | 3289.3 | - |
| H10 | read well | 1920 | 1440 | 232 | 7405.6 | - |
| R01 | read well | 2399 | 1920 | 230 | 1751.4 | - |
| R02 | read poorly | 2560 | 1920 | 253 | 5754.7 | - |
| R03 | read poorly | 2560 | 1920 | 246 | 2633.2 | - |
| R04 | read well | 2590 | 1920 | 250 | 5603.1 | - |
| R05 | read well | 1600 | 1200 | 240 | 2231.1 | - |
| R06 | read well | 2560 | 1920 | 209 | 2472.3 | - |
| R07 | read poorly | 1920 | 1446 | 224 | 2227.9 | - |
| R08 | read poorly | 2550 | 1920 | 219 | 878.0 | - |
| R09 | read poorly | 1200 | 814 | 255 | 2741.3 | - |
| R10 | read poorly | 1920 | 1440 | 191 | 3142.4 | - |
| R11 | read poorly | 1931 | 1920 | 254 | 9393.6 | - |
| R12 | read well | 2550 | 1920 | 218 | 2520.6 | - |
| R13 | no usable read | 1920 | 1394 | 248 | 3868.1 | - |
| R14 | no usable read | 1920 | 1440 | 220 | 3058.3 | - |

warned: 0 of 24; read well and warned: 0 of 9; read poorly and warned: 0 of 12; no usable read and warned: 0 of 3

## Made-up degradation of the same photos: blur2

(blurN = Gaussian blur of N px at 1920 px long side, darkN = every pixel times N/100)

warned: 7 of 24; read well and warned: 2 of 9; read poorly and warned: 4 of 12; no usable read and warned: 1 of 3

## Made-up degradation of the same photos: blur3

(blurN = Gaussian blur of N px at 1920 px long side, darkN = every pixel times N/100)

warned: 23 of 24; read well and warned: 8 of 9; read poorly and warned: 12 of 12; no usable read and warned: 3 of 3

## Made-up degradation of the same photos: blur6

(blurN = Gaussian blur of N px at 1920 px long side, darkN = every pixel times N/100)

warned: 24 of 24; read well and warned: 9 of 9; read poorly and warned: 12 of 12; no usable read and warned: 3 of 3

## Made-up degradation of the same photos: dark70

(blurN = Gaussian blur of N px at 1920 px long side, darkN = every pixel times N/100)

warned: 2 of 24; read well and warned: 0 of 9; read poorly and warned: 1 of 12; no usable read and warned: 1 of 3

## Made-up degradation of the same photos: dark50

(blurN = Gaussian blur of N px at 1920 px long side, darkN = every pixel times N/100)

warned: 24 of 24; read well and warned: 9 of 9; read poorly and warned: 12 of 12; no usable read and warned: 3 of 3

## Reading

- Real photos: 0 of 24 warned; 0 of 9 read-well photos warned. Smallest long side among them is 1200 px, lowest 99th-percentile brightness 175 (H08), lowest Laplacian variance 878 (R08).
- Thresholds: long side under 700 px or short side under 360 px = small; 99th-percentile brightness under 140 = dark; Laplacian variance under 300 = blurry. Margins to the real photos: 1.7x on size, 35 grey levels on light, 2.9x on focus.
- Made-up degradation caught: blur of 3 px or more on 23 to 24 of 24 photos; half brightness on 24 of 24; 70% brightness on 2 of 24 (a mildly dim photo is not warned). Blur of 2 px warns on 7 of 24: a softened photo, warned only when it is soft enough to fall under the threshold.
- Unverified: phone photos (the kit photos are 1920 px or 1200 px, taken by others, not by a phone camera in a dim restaurant); the browser canvas's own downscale (a different filter from PIL's bicubic). The margins above are the allowance for that.
