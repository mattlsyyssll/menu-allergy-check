# "See it on your photo": the crop check

What it measures: for each dish the app returned on three real menu photos, did the on-device text program find the dish on the photo, and does the crop shown to the parent show that dish. The crop is cut on the device from the parent's own photo and is never sent anywhere.

| File | What it holds |
|---|---|
| `results-desktop.json` | The final run (rule version 3): per photo, the dishes returned, the crop found or not, the matched text and the crop file |
| `results-desktop-rule-v1.json`, `results-desktop-rule-v2.json` | The two earlier versions of the matching rule on the same photos (43 and 55 crops found), kept so the changes can be seen |
| `crops/` | Every crop shown in the final run (`<photo>-<dish number>.jpg`) |
| `sheets/`, `sheets-v3-new/` | Contact sheets of the crops, used for the check by eye (`index.json` lists each crop) |
| `run-crops.mjs`, `dump-lines.mjs`, `make-sheets.mjs`, `shots.mjs` | The scripts: run the built page in Chromium with the network blocked, print the text lines read, make the sheets, make screenshots |

Result (final rule): 69 crops found for 97 dishes on 3 photos (35 of 35 on an English photo, 34 of 48 on a Chinese photo, 0 of 14 on a Japanese photo, which the text program reads poorly). Checked by eye on the sheets: 67 of the 69 crops show that dish; 2 point at the wrong place (`crops/Q01-25.jpg`, `crops/Q01-26.jpg`: the outline sits on the burger text, not on the Sides rows). No request left the page (0 external requests).

Limits: the matching rule was tuned on these three photos after the first runs, so the figures are measured on the photos used to build it, not on held-out photos. In two-column menus the outline covers the whole row, so the neighbouring dish is outlined too. A dish that is not found shows "Not found in the text this device read; check the menu yourself." and is never hidden.

Re-run (Node 22 or newer): build the app (`cd app && npm ci && npm run build`), serve `dist/` (`npx vite preview --port 4173`), then `node ../kit/w5-crops/run-crops.mjs http://127.0.0.1:4173 desktop Q01,Q04,Q07`. The text program needs the model files that `npm run fetch-assets` downloads. The dish lists come from `kit/browser-run/desktop-run.json`; the photos are in `kit/real-photos-fresh4/menus/`.

The individual crops are packed in crops.tar.gz (69 images); the contact sheets in sheets/ show them all. Unpack with: tar -xzf crops.tar.gz
