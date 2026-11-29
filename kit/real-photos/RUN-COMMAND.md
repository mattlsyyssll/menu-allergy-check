# Run the 14 real photos (needs desktop Chrome with Gemini Nano)

The runner needs the on-device model, so it cannot run headless on this machine. Steps:

```
cd app
npm run dev
```

Open in desktop Chrome (Gemini Nano ready, Firebase config present so the cloud step runs):

```
http://localhost:5173/run.html?menus=R01,R02,R03,R04,R05,R06,R07,R08,R09,R10,R11,R12,R13,R14&profiles=A,B,C,D
```

Press Start. When it ends, save the run with the page's save button (it writes `kit/runs/saved/<name>.json`; name it `real-photos-build9c`). Then score it (the scorer reads the first list's dish names for the read rate and all four lists for labels):

```
cd app
REAL_RUN=../kit/runs/saved/real-photos-build9c.json REAL_OUT=../kit/real-photos/REPORT.md npx vitest run tests/real-score.test.ts
```

`REPORT.md` is the result. Publish it whole, with the misses. Report these results apart from the synthetic sets (held-out sets 1 to 5). Expected time: 14 menus at about 50 s each is about 12 minutes (the older figure, 49 s per menu, was measured on one Mac).
Scorer self-test (no browser): the same command without REAL_RUN; a perfect fake read scores 100% and a half-dropped read about 50%.
