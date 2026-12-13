"""Runs the three Grabt apps: python serve.py [port]  (default 8765).

Each folder holds only its own files. This server looks a file up in Retailer, Brain, Marketplace and shared,
so the apps find each other and use the same data.
"""
import http.server
import os
import posixpath
import sys
import urllib.parse

ROOT = os.path.dirname(os.path.abspath(__file__))
FOLDERS = ('Retailer', 'Brain', 'Marketplace', 'shared')


class Handler(http.server.SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    timeout = 30

    def translate_path(self, path):
        path = posixpath.normpath(urllib.parse.unquote(path.split('?', 1)[0].split('#', 1)[0]))
        parts = [p for p in path.split('/') if p not in ('', '.', '..') and '\\' not in p and ':' not in p]
        if not parts:
            return os.path.join(ROOT, 'index.html')
        for folder in FOLDERS:
            file = os.path.join(ROOT, folder, *parts)
            if os.path.isfile(file):
                return file
        return os.path.join(ROOT, 'shared', *parts)

    def list_directory(self, path):
        self.send_error(404)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *args):
        pass


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 128
    allow_reuse_address = os.name != 'nt'

    def handle_error(self, request, client_address):
        if not isinstance(sys.exc_info()[1], (ConnectionError, TimeoutError)):
            super().handle_error(request, client_address)


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    print(f'Grabt apps on http://127.0.0.1:{port}')
    Server(('127.0.0.1', port), Handler).serve_forever()
