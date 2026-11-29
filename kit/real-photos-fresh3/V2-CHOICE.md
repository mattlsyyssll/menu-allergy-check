# Lite route v2: chosen on the USED sets only (R dev 14 photos, F 12, G 12), before any lite read of P

Pooled tolerant rate on R+F+G (938 certain dishes). "local" = the read passes through the app's own `localClean` (src/reading.ts line 347 runs it on every read in the app); "raw" = names as the model returned them (the convention of the earlier reports). Merged candidates are concatenated read by read and then de-duplicated by `localClean`.

| Candidate (all gemini-3.5-flash-lite) | raw | local | local + strip rule | US$/menu | s/menu (sequential) |
|---|---|---|---|---|---|
| v1: blurred image + OCR lines, one request (unchanged route) | 836 = 89.1% | 832 = 88.7% | 845 = 90.1% | 0.0032 | 5.0 |
| 1 prompt rules (v1 + "one name, no side choices, two languages") | 821 = 87.5% | 819 = 87.3% | 832 = 88.7% | 0.0030 | 4.9 |
| image only (no OCR lines), rules prompt | 844 = 90.0% | 827 = 88.2% | 840 = 89.6% | 0.0027 | 5.1 |
| OCR lines only (no image), rules prompt | 664 = 70.8% | - | - | 0.0026 | 2.8 |
| 3 two halves of the photo, OCR lines with each | 823 = 87.7% | 813 = 86.7% | 823 = 87.7% | 0.0043 | 10.2 |
| **2 v1 read + image-only read, merged** | 874 = 93.2% (no de-dup) | **860 = 91.7%** | 873 = 93.1% | **0.0059** | 10.1 |
| 2 v1 read + OCR-only read, merged | - | 856 = 91.3% | 869 = 92.6% | 0.0058 | 7.8 |
| 4 rules read + image read + OCR read, merged | - | 862 = 91.9% | 875 = 93.3% | 0.0083 | 12.8 |
| 4 halves + image-only read, merged | - | 858 = 91.5% | 871 = 92.9% | 0.0070 | 15.3 |
| 4 halves + v1 + image-only, merged | - | 861 = 91.8% | 874 = 93.2% | 0.0102 (over the US$0.01 limit) | 20.3 |

Per set for the chosen candidate (local): R 221/251 = 88.0%, F 415/435 = 95.4%, G 224/252 = 88.9% (v1 local: R 208, F 409, G 215).

## Choice (fixed here, before any lite read of P)
**v2 = the unchanged v1 request (blurred image + OCR lines) PLUS one second request with the same blurred image and no OCR lines (prompt: image-only, rules text of candidate 1); the two replies are merged and de-duplicated by the app's `localClean`.** Reason: highest gain per dollar (+3.0 points local, +2.2 raw-convention pooled over v1 at US$0.0059, under US$0.01); the prompt-rule change alone (candidate 1) and the halves (candidate 3) do not help; adding a third read (OCR-only) adds 0.2 points for +US$0.0024. Privacy: the same blurred image, sent twice; OCR text only in the first request; nothing else.
- The primary measure on set 3 is v2 WITHOUT the suffix-strip rule, scored on `local` reads. v1 is scored the same two ways. The strip rule (cut a trailing run of 2+ slash-separated options of at most 6 characters each, after a space, e.g. "飯／意粉") is a general string rule and is reported beside, with and without, for every candidate and set; it is not part of the claim.
- No change to v2, the keys, the scorer or the rule after this file is hashed.
