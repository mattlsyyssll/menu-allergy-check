# Builds results.json from the run files in this folder (relative paths only). Seen counts are by eye (Read tool on each image), see REPORT.md.
import json, os
h = os.path.dirname(os.path.abspath(__file__))
L = lambda f: json.load(open(os.path.join(h, f)))
d, p, ds, ps = L('desktop-run.json'), L('phone-run.json'), L('desktop-score.json'), L('phone-score.json')
pf2, pf3 = L('people-fresh2-run.json'), L('people-fresh3-run.json')
e4 = L('../real-photos-fresh4/e2e/e2e-run.json'); e4s = L('../real-photos-fresh4/e2e/e2e-score.json')
seen = {  # id: (set, people seen by eye, clear faces seen by eye, note)
 'Q02': ('4', 2, 0, 'two blurred seated people behind slats; no face clear'), 'Q03': ('4', 1, 0, 'holder: hand and lap only; manga drawings on the table are not people'),
 'Q08': ('4', 4, 0, 'three standing people by legs and trousers, one arm with phone; no face visible'), 'Q12': ('4', 7, 4, 'seven people; four clear faces (staff in camo, seated woman, man with cap, man at right)'),
 'G02': ('2', 2, 1, 'two staff, one face (woman); man seen from behind'), 'G07': ('2', 2, 1, 'staff with head cloth (side face) and a man seen from above'),
 'G12': ('2', 1, 0, 'back of one head'), 'P07': ('3', 1, 1, 'woman in mask, face visible'), 'P08': ('3', 1, 0, 'girl from behind'),
 'P09': ('3', 2, 0, 'two people only as reflections in a mirror (ambiguous)')}
none_seen = {'Q01': 0, 'Q04': 0, 'Q05': 0, 'Q06': 0, 'Q07': 0, 'Q09': 0, 'Q10': 0, 'Q11': 0}
src = {'4': d, '2': pf2, '3': pf3}
rows = []
for i, (s, sp, sf, note) in seen.items():
    r = src[s][i]; rows.append(dict(id=i, set=s, seen_people=sp, seen_faces=sf, boxes_people=r['personBoxes'], boxes_faces=r['faceBoxes'], captured_people=min(sp, r['personBoxes']), captured_faces=min(sf, r['faceBoxes']), note=note))
fp = [dict(id=i, seen_people=0, seen_faces=0, boxes_people=d[i]['personBoxes'], boxes_faces=d[i]['faceBoxes']) for i in none_seen]
tp = lambda k, rr: sum(x[k] for x in rr)
det = dict(label='Measured, n photos with people = %d (set 4: 4, earlier sets: 6); counts by eye vs boxes in the receipt; count-level, boxes are not matched to positions' % len(rows),
  people_set4=[tp('captured_people', [x for x in rows if x['set'] == '4']), tp('seen_people', [x for x in rows if x['set'] == '4'])],
  people_all=[tp('captured_people', rows), tp('seen_people', rows)], faces_all=[tp('captured_faces', rows), tp('seen_faces', rows)],
  face_boxes_with_no_clear_face_seen=sum(max(0, x['boxes_faces'] - x['seen_faces']) for x in rows + fp), photos=rows, no_person_photos=fp)
tot = lambda s: {k: s['tot'][k] for k in s['tot']}
allr = [d, p, pf2, pf3]
reqs = sum(len([x for x in v['requests'] if 'generateContent' in x]) for r in allr for v in r.values())
res = dict(build_id='index-D7rqFkVd.js (sha256 ae8072c5...), route hash 11c7ed3f...', browser=d['Q01']['browser'], base='http://localhost:4173 (vite preview of build/app/dist, same JS file as live)',
  desktop=dict(tolerant=ds['tot']['br_tol'], strict=ds['tot']['br_str'], total=ds['tot']['total'], by_language=ds['byLang'], per_photo=ds['per']),
  node_harness=dict(tolerant=ds['tot']['e2e_tol'], strict=ds['tot']['e2e_str'], total=ds['tot']['total']),
  photos_with_different_key_dish_set=[x['id'] for x in ds['per'] if not x['sameKeyDishesTolerant']], photos_with_different_dish_list=[x['id'] for x in ds['per'] if not x['sameDishListExact']],
  phone=dict(viewport='375x812 touch', per_photo={x['id']: x for x in ps['per']}), detector=det,
  generateContent_requests_counted=reqs, quota_errors=0, cost_usd=0.0,
  readMs_desktop={k: v['readMs'] for k, v in d.items()}, harness_totalMs={k: v['totalMs'] for k, v in e4.items()})
json.dump(res, open(os.path.join(h, 'results.json'), 'w'), indent=1, ensure_ascii=False)
print(json.dumps({k: res[k] for k in ('desktop', 'node_harness', 'photos_with_different_key_dish_set', 'photos_with_different_dish_list', 'generateContent_requests_counted')}, ensure_ascii=False)[:1500].replace('"per_photo"', '')[:900])
print({k: det[k] for k in ('people_set4', 'people_all', 'faces_all', 'face_boxes_with_no_clear_face_seen')})
