#!/usr/bin/env python3
"""Serve the mock-up folder with caching off. Usage: serve.py [port] [bind]."""
import functools
import http.server
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent


class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 18930
    bind = sys.argv[2] if len(sys.argv) > 2 else "127.0.0.1"
    handler = functools.partial(NoCache, directory=str(ROOT))
    http.server.ThreadingHTTPServer((bind, port), handler).serve_forever()
