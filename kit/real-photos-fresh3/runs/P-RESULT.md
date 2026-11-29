# Set P (fresh3): one run of v1 and one run of v2 on the frozen keys

Keys hashed before any read (KEYS-HASHES.txt); v2 fixed in V2-CHOICE.md (hashed in V2-CHOICE-HASH.txt) before any lite read of P. 199 certain dishes.

| Route (scoring) | tolerant | strict | US$/menu | s/menu (sequential) |
|---|---|---|---|---|
| v1 raw | 146/199 = 73.4% | 139/199 = 69.8% | 0.0028 | 5.0 |
| v1 local | 169/199 = 84.9% | 158/199 = 79.4% | 0.0028 | 5.0 |
| v1 raw+strip | 146/199 = 73.4% | 139/199 = 69.8% | 0.0028 | 5.0 |
| v1 local+strip | 169/199 = 84.9% | 158/199 = 79.4% | 0.0028 | 5.0 |
| v2 merged, no de-dup | 170/199 = 85.4% | 163/199 = 81.9% | 0.0052 | 8.7 |
| v2 local | 187/199 = 94.0% | 179/199 = 89.9% | 0.0052 | 8.7 |
| v2 raw+strip | 170/199 = 85.4% | 163/199 = 81.9% | 0.0052 | 8.7 |
| v2 local+strip | 187/199 = 94.0% | 179/199 = 89.9% | 0.0052 | 8.7 |

"local" = the read passes through the app's own localClean (as in the app); "raw" = names as returned; "strip" = the general suffix rule of V2-CHOICE.md (not part of the claim). v2 = v1 read + image-only read, merged.

## Per photo (local scoring)

| Photo | Language | Certain | v1 tolerant | v2 tolerant |
|---|---|---|---|---|
| P01 | it | 18 | 4 | 18 |
| P02 | it+en | 11 | 11 | 11 |
| P03 | en+vi | 36 | 35 | 36 |
| P04 | zh-Hant+ja | 15 | 2 | 4 |
| P05 | en | 30 | 30 | 30 |
| P06 | en | 14 | 14 | 14 |
| P07 | zh-Hant | 8 | 8 | 8 |
| P08 | zh-Hant | 22 | 20 | 21 |
| P09 | zh-Hant | 9 | 9 | 9 |
| P10 | zh-Hant | 11 | 11 | 11 |
| P11 | en | 10 | 10 | 10 |
| P12 | de+es | 15 | 15 | 15 |

v2 local on P: 94.0% -> claim 90%+: yes.