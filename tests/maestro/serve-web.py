# Static server for an Expo web export that mimics vercel.json: cleanUrls
# (/foo -> foo.html) + the dynamic-route rewrites. For Safari-in-simulator
# checks of the landing pages: tests/maestro/serve-web.py <export-dir> <port>
import http.server, os, sys, urllib.parse
ROOT = sys.argv[1]; PORT = int(sys.argv[2])
REWRITES = {'/events/': 'events/[id].html', '/p/': 'p/[code].html', '/invite/': 'invite/[token].html'}
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def translate_path(self, path):
        path = urllib.parse.urlsplit(path).path
        for prefix, target in REWRITES.items():
            if path.startswith(prefix) and len(path) > len(prefix):
                return os.path.join(ROOT, target)
        full = os.path.join(ROOT, path.lstrip('/'))
        if path != '/' and not os.path.exists(full) and os.path.exists(full + '.html'):
            return full + '.html'
        return super().translate_path(path)
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(('0.0.0.0', PORT), H).serve_forever()
