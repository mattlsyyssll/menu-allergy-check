#!/usr/bin/env python3
"""Tiny local server for the staff-reader runner. Serves this folder on http://localhost:8766/ and writes the result the page posts to results/.
Usage: python3 -I serve.py [--port 8766]     (Python 3 only; no network access is made; binds to 127.0.0.1)
The page: http://localhost:8766/runner/index.html
A result is written to results/run-<UTC time>.json and never overwrites an earlier file. The first non-rerun file is the result (PROTOCOL.md)."""
import http.server, json, os, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'results')
PORT = int(sys.argv[sys.argv.index('--port') + 1]) if '--port' in sys.argv else 8766

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=HERE, **k)
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
    def do_POST(self):
        if self.path != '/save':
            self.send_error(404); return
        n = int(self.headers.get('content-length', '0'))
        if n <= 0 or n > 50_000_000:
            self.send_error(400); return
        body = self.rfile.read(n)
        try:
            data = json.loads(body)
            assert data.get('protocol') == 'staff-replies-v1'
        except Exception:
            self.send_error(400, 'not a result file'); return
        os.makedirs(OUT, exist_ok=True)
        name = 'run-' + time.strftime('%Y%m%dT%H%M%SZ', time.gmtime()) + ('-RERUN' if data.get('rerun') else '') + '.json'
        path = os.path.join(OUT, name)
        k = 1
        while os.path.exists(path):
            path = os.path.join(OUT, name.replace('.json', f'-{k}.json')); k += 1
        with open(path, 'wb') as f: f.write(body)
        msg = ('results/' + os.path.basename(path)).encode()
        self.send_response(200); self.send_header('content-type', 'text/plain'); self.send_header('content-length', str(len(msg))); self.end_headers(); self.wfile.write(msg)
        print('saved', path, flush=True)

if __name__ == '__main__':
    print(f'serving {HERE} on http://localhost:{PORT}/runner/index.html  (results go to {OUT})', flush=True)
    http.server.ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()
