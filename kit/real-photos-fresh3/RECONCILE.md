# Set P (fresh3) key reconciliation (2026-11-27, before any model read of P01-P12)

Codex (GPT-6, `codex exec`, read-only, images + keys-to-check.md on stdin prompt) checked 214 entries: confirmed 197, wrong 15, not-a-dish 2, missing 45 (CODEX-KEY-CHECK.md). My decisions, each looked at on the image where noted:

| Photo | Codex finding | Decision | Why |
|---|---|---|---|
| P03 | "Phở bò nấm trúng" wrong, printed "trứng" | accepted, alt changed | spelling; "trứng" = egg, fits the dish |
| P03 | 42 missing rows (curry, rice bowl, wok fried rice/noodles, vermicelli rows) | NOT added | these rows are protein options of one heading dish (chicken / beef / prawn / tofu), not named dishes; same decision as G03 (Classic Dishes price options). Key note says so. Effect: a model that lists them is not penalised (extra rows are not scored); a model that omits them loses nothing. |
| P04 | 東京醬油叉燒麵 etc. wrong (printed 焼) | partly accepted | looked at crops: the Chinese side prints 叉燒 (燒), the Japanese side prints 叉焼 (焼). Key keeps the Chinese spelling as name and adds the 焼 spelling as alt for items 2, 4, 7, 8, 9, 12, 15 |
| P04 | #1 alt 東京醬油拉麵 not printed | accepted | alt removed; the printed line is 東京醬油らーめん |
| P05 | "Le Greque" alt not printed | accepted | alt removed |
| P05 | missing "Artisanale" (galette on the Specials board) | accepted | printed, added as certain |
| P07 | 湯 not a dish | kept as uncertain (not counted) | a section label with a flat price |
| P08 | 極品仙梅湯 is a drink | accepted | moved to uncertain (drinks are not keyed) |
| P08 | missing 滷蛋 | accepted | top glyph of the 13 plaque reads 滷; added as certain |
| P08 | missing 蒜味香腸禮盒 | kept uncertain | glyph 蒜/辣 not decidable at this blur |
| P08 | six uncertain spellings (唐山豬肉片, 鯖魚一夜干, 筍絲羹, 白菜羹, 蹄膀) | accepted for the uncertain entries | uncertain entries are not counted either way |
| P02 | none | - | "Petrale Sole Doré" kept uncertain (an announcement line) |

Result: 199 certain dishes (P01 18, P02 11, P03 36, P04 15, P05 30, P06 14, P07 8, P08 22, P09 9, P10 11, P11 10, P12 15), 17 uncertain. Codex confirmed 197 of 214 entries (92.1%) before reconciliation. No model read of any P photo happened before the hash in KEYS-HASHES.txt.
