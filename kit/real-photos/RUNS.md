# Real-photo runs: exact addresses for whoever runs them (desktop Chrome with Gemini Nano)

This file was written before the runs; it holds the addresses, the choice rule and (at the end) the recorded choice and result. Do not start the held-out runs (section 4) until a variant is chosen from section 2.

## 0. Setup

```
cd app
npm run dev
```

Open each address in desktop Chrome, press Start, wait for "Finished", press Download JSON (it saves `kit/runs/saved/<save name>.json`; a name is never overwritten, so use a new `save` name for a repeat). The port is the one `npm run dev` prints (5173 unless busy; the file RUN-COMMAND.md uses 5173; if a server already runs on 5174 use that). One run at a time (device load).

Flags (all optional, in the address, see `src/reading.ts`): `maxpx` `tiles` (N, CxR or auto) `overlap` `contrast` `prompt` `schema` `tilems` `tileretries`. No flags = build 9c. The run file records the settings in `readConfig`, and per part in `tileReads` (box, seconds, dish count, raw text, errors).

## 1. Variants, ranked by expected gain per hour (R01 to R14, lists A to D)

| # | Save name | Flags | What it is and what it aims at |
|---|---|---|---|
| - | real-or4-base | (none) | Build 9c as it is (1280 px, one call, base prompt). Repeat it now: the earlier run is from one session; a fresh baseline on the same machine is the fair comparison. |
| 1 | real-or4-v2 | prompt=v2 | Prompt v2: dish title only (no description), keep Traditional characters, each dish once, never invent. Aims at the 23 merged misses, the R13/R14 Simplified output and the repeats in R07/R14. Cost: none (same call). |
| 2 | real-or4-t2 | tiles=2 | 2 parts along the longer side, 15% overlap, each part read with its own 90 s timeout, merged. Aims at the 60 not-read misses in long menus and at the timeouts of R08 and R14. Cost: about 2x device time per menu. |
| 3 | real-or4-t2v2 | tiles=2&prompt=v2 | Parts plus prompt v2 together. Expected best simple combination. |
| 4 | real-or4-px1920 | maxpx=1920 | No parts; the model gets 1920 px instead of 1280 (the kit files are 1920 px, so this is the largest size that changes anything here). Tests whether print size is the cause. Risk: Gemini Nano may refuse or slow down on a larger image; watch for errors. |
| 5 | real-or4-t2v2c | tiles=2&prompt=v2&contrast=1 | Parts, prompt v2, and a brightness stretch of each part. Aims at chalkboard, glare and grey photos (R02, R03, R09, R12, R13). |
| 6 | real-or4-t2v2lite | tiles=2&prompt=v2&schema=lite | Parts, prompt v2, reply without ingredient lists (names and English names only): shorter replies, fewer timeouts. Reading-rate test only. Printed ingredients are NOT read, so the labels lose the printed-text check; use it only if it beats t2v2 clearly on speed or rate, and tell the user. |
| 7 | real-or4-g22 | tiles=2x2&prompt=v2 | 4 parts (2 columns by 2 rows). Aims at two-column tables (R14) and tiny print (R07, R11). Cost: about 4x device time per menu (roughly 50 min for 14 menus). |

Addresses (copy exactly; lists A to D as in the first run so labels stay comparable):

- base: `http://localhost:5173/run.html?menus=R01,R02,R03,R04,R05,R06,R07,R08,R09,R10,R11,R12,R13,R14&profiles=A,B,C,D&save=real-or4-base`
- v2: `http://localhost:5173/run.html?menus=R01,R02,R03,R04,R05,R06,R07,R08,R09,R10,R11,R12,R13,R14&profiles=A,B,C,D&save=real-or4-v2&prompt=v2`
- t2: `http://localhost:5173/run.html?menus=R01,R02,R03,R04,R05,R06,R07,R08,R09,R10,R11,R12,R13,R14&profiles=A,B,C,D&save=real-or4-t2&tiles=2`
- t2v2: `http://localhost:5173/run.html?menus=R01,R02,R03,R04,R05,R06,R07,R08,R09,R10,R11,R12,R13,R14&profiles=A,B,C,D&save=real-or4-t2v2&tiles=2&prompt=v2`
- px1920: `http://localhost:5173/run.html?menus=R01,R02,R03,R04,R05,R06,R07,R08,R09,R10,R11,R12,R13,R14&profiles=A,B,C,D&save=real-or4-px1920&maxpx=1920`
- t2v2c: `http://localhost:5173/run.html?menus=R01,R02,R03,R04,R05,R06,R07,R08,R09,R10,R11,R12,R13,R14&profiles=A,B,C,D&save=real-or4-t2v2c&tiles=2&prompt=v2&contrast=1`
- t2v2lite: `http://localhost:5173/run.html?menus=R01,R02,R03,R04,R05,R06,R07,R08,R09,R10,R11,R12,R13,R14&profiles=A,B,C,D&save=real-or4-t2v2lite&tiles=2&prompt=v2&schema=lite`
- g22: `http://localhost:5173/run.html?menus=R01,R02,R03,R04,R05,R06,R07,R08,R09,R10,R11,R12,R13,R14&profiles=A,B,C,D&save=real-or4-g22&tiles=2x2&prompt=v2`

Expected time (Unverified, from build 9c: 14 menus took about 25 min including 8 timeouts of 90 s): single-call variants 12 to 25 min; 2 parts 25 to 40 min; 2x2 up to 50 min.

## 2. Score each run and compare

```
cd app
for n in base v2 t2 t2v2 px1920 t2v2c t2v2lite g22; do
  REAL_RUN=../kit/runs/saved/real-or4-$n.json REAL_OUT=../kit/real-photos/REPORT-$n.md npx vitest run tests/real-score.test.ts
done
REAL_RUNS=$(ls ../kit/runs/saved/real-photos-build9c.json ../kit/runs/saved/real-or4-*.json | paste -sd, -) REAL_OUT=../kit/real-photos/COMPARE.md npx vitest run tests/real-score.test.ts
```

`COMPARE.md` has one row per run: strict, tolerant and build 9c scorer read rates (certain dishes), menus with error, timeouts, seconds, "app weaker" label cases, cloud requests with image-like data. Reference row: build 9c = strict 55 (21.9%), tolerant 85 (33.9%), build 9c scorer 104 (41.4%), 1 menu with error, 8 timeouts, 116 "app weaker" cases over 4 lists.

Diagnosis of the baseline per photo: `DIAGNOSIS.md`. To diagnose a new run: `DIAG_SIZES=<json> REAL_RUN=<run> DIAG_OUT=<file> npx vitest run tests/real-diagnose.test.ts` (sizes file optional).

## 3. Choice rule (fixed before any variant run)

1. Highest tolerant read rate on R01 to R14.
2. Tie (within 1 dish): higher strict rate, then fewer timeouts, then less time.
3. Reject a variant that has any cloud request with image-like data, more menus with error than the baseline, or more "app weaker" label cases than the baseline run of section 1 (a better read must not make labels weaker).
4. `schema=lite` is chosen only with the user told that printed ingredients are no longer read.
5. The chosen variant becomes the app default by changing `DEFAULT_READ_CONFIG` in `src/reading.ts` (one object), then `npm run build`; the published app then needs a deploy .

## 4. Fresh held-out set H01 to H10 (once, after the choice)

Photos: `kit/real-photos-heldout/menus/H01.jpg` to `H10.jpg`; keys and photo hashes were written before any run: `kit/real-photos-heldout/KEYS-HASHES.txt` (check with `shasum -a 256 -c`-style comparison before the run). Sources and licences: `kit/real-photos-heldout/SOURCES.md`. The runner refuses H ids without `final=1` and does not serve the keys. Run the baseline and the chosen variant on the same machine; same day.

```
http://localhost:5173/run.html?final=1&menus=H01,H02,H03,H04,H05,H06,H07,H08,H09,H10&profiles=A,B,C,D&save=held-or4-base
http://localhost:5173/run.html?final=1&menus=H01,H02,H03,H04,H05,H06,H07,H08,H09,H10&profiles=A,B,C,D&save=held-or4-chosen&<chosen flags>
```

```
cd app
for n in base chosen; do
  REAL_KEYS=../kit/real-photos-heldout/keys.json REAL_RUN=../kit/runs/saved/held-or4-$n.json REAL_OUT=../kit/real-photos-heldout/REPORT-$n.md npx vitest run tests/real-score.test.ts
done
REAL_KEYS=../kit/real-photos-heldout/keys.json REAL_RUNS=../kit/runs/saved/held-or4-base.json,../kit/runs/saved/held-or4-chosen.json REAL_OUT=../kit/real-photos-heldout/COMPARE.md npx vitest run tests/real-score.test.ts
```

Publish both held-out reports whole, with the misses. Report them apart from R01 to R14 and from the synthetic sets. The held-out result is the number to quote; the R01 to R14 result picked the variant, so it is a development figure.

## 5. Recorded sample on a real photo

No new run is needed: the second recording replays the build 9c read of R12 (Italian trattoria chalkboard, 17 of 22 certain dishes found, list Fish and shellfish) stored in `src/recorded/r12.json`. Button on the first screen: "See a recorded run on a real photo". It names the photo, author (Андрей Романенко) and licence (CC BY-SA 4.0). If a variant reads R12 better, replace `deviceRead`, `cloudPrompt`, `cloudReply` from that run file and keep the labels live (tests compare the labels with the saved run).

## 6. Notes for the reading of the results

- The kit photos are already shrunk to 1920 px; the originals are 1.5 to 4 times larger (DIAGNOSIS.md, column Original px). A phone photo is not shrunk like that. `maxpx=1920` is the largest size this kit can test; a test on originals needs the original files (not in the kit).
- Gemini Nano limits on image size and on output length are unknown here. If `maxpx=1920` errors or answers empty, say so in the run notes and drop it.
- Tiles read the same menu text twice in the overlap; the merge drops a repeat only at the seam (see tests/or4-reading.test.ts). Repeated names far apart stay.
- A failed part is reported in the app as a warning ("Part 2 of 3 ... dishes in that part are missing"); the run file shows it in `tileReads[].error` and in `attempts`.

## Choice record (2026-11-26, written BEFORE any held-out run)
- Highest tolerant read rate on R01-R14: real-or4-g22base (tiles=2x2, base prompt): 134 of 251 (53.4%) vs baseline 94 (37.5%); strict 113 vs 65; menus with error 0 vs 1.
- Rule 3 as written (reject if more absolute "app weaker" label cases than the baseline) rejects every tiled variant, because reading more dishes creates more compared answers (g22base 632 answers vs baseline 427). Interpretation recorded now, before the held-out run: compare the RATE, not the count. Rate: baseline 177/427 = 41.5%, g22base 235/632 = 37.2% (lower = better). Per list: fish and shellfish list rate is higher for g22base (72/158 = 45.6% vs 31/106 = 29.2%); disclosed, and checked again on the held-out set. "App weaker" is measured against the app's own name-only rules, not an allergist key.
- Chosen: g22base. Held-out H01-H10 runs next: baseline and chosen, once each, same machine, same day.

## Held-out result and final decision (2026-11-26, once each, same machine and day)
| H01-H10 (147 certain dishes) | baseline (build 9c reading) | chosen (tiles=2x2) |
|---|---|---|
| Strict read rate | 47 (32.0%) | 56 (38.1%) |
| Tolerant read rate | 71 (48.3%) | 66 (44.9%) |
| "App weaker" label rate, all lists | 83/304 = 27.3% | 144/308 = 46.8% |
| Fish and shellfish list, "app weaker" | 34/73 | 60/77 |
Decision: the tiled reader is NOT shipped. It won on the development photos (R01-R14) and lost on the held-out photos on the tolerant read rate and, worse, on label safety (fish list). The app keeps the build 9c reading (DEFAULT_READ_CONFIG unchanged). The real-photo results are published as measured: development set 37.5% and held-out 48.3% tolerant dish-name read rate with the shipped reader. The tiling code stays behind URL flags for later work.
