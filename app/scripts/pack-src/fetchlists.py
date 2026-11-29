import urllib.request, urllib.parse, sys, os, json
titles = sys.argv[2:]
out = sys.argv[1]
for t in titles:
    fn = os.path.join(out, t.replace(' ','_').replace('/','_') + '.wiki')
    if os.path.exists(fn): continue
    url = 'https://en.wikipedia.org/w/index.php?' + urllib.parse.urlencode({'title': t, 'action': 'raw'})
    req = urllib.request.Request(url, headers={'User-Agent': 'menu-pack-research/1.0 (public lists)'})
    try:
        data = urllib.request.urlopen(req, timeout=30).read().decode('utf8')
        open(fn, 'w').write(data); print('ok', t, len(data))
    except Exception as e:
        print('FAIL', t, e)
