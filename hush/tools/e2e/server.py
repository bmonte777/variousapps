"""Tiny local web server for the CI end-to-end test: serves test.html and writes what the page reports to results.txt."""
import http.server, os, urllib.parse
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "results.txt")

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=HERE, **k)
    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        if u.path == "/r":
            with open(OUT, "a", encoding="utf-8") as f:
                f.write(u.query + "\n")
            self.send_response(204)
            self.end_headers()
            return
        super().do_GET()

http.server.ThreadingHTTPServer(("127.0.0.1", 8765), H).serve_forever()
