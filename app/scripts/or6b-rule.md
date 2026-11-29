# Round 14b threshold rule (written 2026-11-26T02:47:52Z, before any "after" number was computed)

New estimate: lines explained by the read = 1 (heading) + for each read dish: 1 (name line) + 1 more if the read gave it ingredients (description line).
The notice fires on this signal when textLines >= RATIO * explained + 2 and textLines >= 6 (floor 2 and the 6-line minimum are unchanged).

Rule for RATIO (grid 1.0, 1.1, ... 2.0): take the SMALLEST value for which
  (1) the app's own sample menu does not fire, and
  (2) an ideal read of each of the 56 synthetic kit menus (every printed dish read, with its printed description as ingredients) fires on at most 10% of menus (5 of 56).
Real photos are NOT used to pick the value (they are the test). The smallest value is taken because a smaller ratio catches more bad reads.
Real-photo test: 21 photos (R01 to R12, H01 to H07, H09, H10), read = saved run, bad read = fewer than 60% of the key's certain dishes found (legacy scorer).
