"""Exercise a real NSURLSession download with no external file service."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import subprocess
import sys
import threading


class Handler(BaseHTTPRequestHandler):
    seen = []

    def do_GET(self):
        self.seen.append(self.path)
        ok = self.path == "/once"
        body = bytes(range(256)) * 4096 if ok else b"File missing"
        self.send_response(200 if ok else 404)
        self.send_header("Content-Type", "video/mp4" if ok else "text/plain")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    subprocess.run([sys.argv[1], f"http://127.0.0.1:{server.server_port}"], check=True, timeout=35)
    server.shutdown()
assert Handler.seen == ["/once", "/missing"], Handler.seen
print("Single GET per file and native HTTP 404 handling passed.")
