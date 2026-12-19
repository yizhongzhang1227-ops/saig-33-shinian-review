"""拾年 1.4.0 · 电脑与配对手机共用密文信箱。对话服务另走明确请求。"""
import argparse
import base64
import binascii
from contextlib import closing, contextmanager
import errno
import gzip
import hashlib
import http.client
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
import sys
import threading
from urllib.parse import unquote, urlsplit
import webbrowser

# The .command launcher uses -I. Add only this package, never the calling directory.
if __name__ == "__main__" and sys.flags.isolated:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
import mobile

APP, VERSION = "shinian", "1.4.0"
WEB = Path(__file__).resolve().parent / "web"
LIMIT = 1 << 20
TYPES = {
    ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
    ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif",
    ".ico": "image/x-icon", ".woff2": "font/woff2", ".woff": "font/woff",
    ".otf": "font/otf", ".ttf": "font/ttf", ".json": "application/json",
    ".webmanifest": "application/manifest+json",
}
CSP = (
    "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; "
    "script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
    "font-src 'self' data:; connect-src 'self'; media-src 'self' blob: data:; "
    "worker-src 'self' blob:; manifest-src 'self'"
)


# Only the fixed same-origin worker may instantiate WebAssembly. The page and
# all other scripts retain their original policy. No general JavaScript eval.
WORKER_CSP = ("default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; "
              "connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")


def data_path():
    if sys.platform == "darwin":
        base = Path.home() / "Library" / "Application Support"
    elif os.name == "nt":
        base = Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local"))
    else:
        base = Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local" / "share"))
    return base / "Shinian" / "letters.sqlite3"


def model_name():
    # The letter vault must remain available even without the optional coach module.
    try:
        import coach
        name = coach.model_name()
        return name if isinstance(name, str) else ""
    except Exception:
        return ""


def unique_fields(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("duplicate")
    return obj


def reject_constant(value):
    raise ValueError("non-finite number")


def json_object(raw):
    obj = json.loads(raw.decode("utf-8"), object_pairs_hook=unique_fields,
                     parse_constant=reject_constant)
    if type(obj) is not dict:
        raise ValueError("object required")
    return obj


def envelope(raw):
    obj = json_object(raw)
    if set(obj) != {"v", "salt", "iv", "box"}:
        raise ValueError("fields")
    if type(obj["v"]) is not int or obj["v"] != 1:
        raise ValueError("version")
    for name, size in (("salt", 16), ("iv", 12), ("box", None)):
        value = obj[name]
        if not isinstance(value, str):
            raise ValueError("type")
        data = base64.b64decode(value, validate=True)
        if base64.b64encode(data).decode("ascii") != value:
            raise ValueError("encoding")
        if (size and len(data) != size) or (not size and len(data) < 16):
            raise ValueError("size")
    return obj


class Vault:
    """Use a separate, short-lived SQLite connection in each request thread."""
    def __init__(self, path):
        self.path = Path(path).expanduser().resolve()
        self.path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        if not self.path.exists():
            self.path.touch(mode=0o600, exist_ok=True)
        self.query("CREATE TABLE IF NOT EXISTS letters (id TEXT PRIMARY KEY, "
                   "v INTEGER NOT NULL, salt TEXT NOT NULL, iv TEXT NOT NULL, box TEXT NOT NULL)")

    def query(self, sql, args=()):
        with closing(sqlite3.connect(self.path, timeout=5)) as connection:
            row = connection.execute(sql, args).fetchone()
            connection.commit()
            return row

    def add(self, item):
        key = secrets.token_hex(16)
        self.query("INSERT INTO letters(id,v,salt,iv,box) VALUES(?,?,?,?,?)",
                   (key, item["v"], item["salt"], item["iv"], item["box"]))
        return key

    def get(self, key):
        row = self.query("SELECT v,salt,iv,box FROM letters WHERE id=?", (key,))
        return dict(zip(("v", "salt", "iv", "box"), row)) if row else None

    def count(self):
        return self.query("SELECT count(*) FROM letters")[0]


    def summary(self):
        # Desktop-only aggregate. Do not return values, table samples, paths
        # or names of unexpected columns in a modified local DB.
        with closing(sqlite3.connect(self.path.as_uri() + "?mode=ro", uri=True, timeout=3)) as db:
            db.execute("BEGIN")
            fields = [row[1] for row in db.execute("PRAGMA table_info(letters)")]
            expected = ["id","v","salt","iv","box"]
            count, ready = db.execute(
                "SELECT COUNT(*), COUNT(CASE WHEN v=1 AND length(id)=32 AND "
                "length(salt)=24 AND length(iv)=16 AND length(box)>=24 THEN 1 END) FROM letters"
            ).fetchone()
            return {"columns":[c for c in expected if c in fields],"standard":fields==expected,
                    "rows":count, "complete":ready}


class Activity:
    """Only totals since startup. No identifiers, timestamps or message bodies."""
    def __init__(self):
        self.lock = threading.Lock()
        self.data = dict(writes=0, reads=0, answered=0, unanswered=0)

    def note(self, key):
        with self.lock:
            self.data[key] += 1

    def counts(self):
        with self.lock:
            return self.data.copy()


def https_origin(value):
    error = argparse.ArgumentTypeError("请提供一个 HTTPS 站点源，例如 https://letters.example.org")
    try:
        parsed = urlsplit(value)
        port = parsed.port
    except ValueError:
        raise error from None
    if (not re.fullmatch(r"https://[A-Za-z0-9.-]+(?::[0-9]{1,5})?/?", value)
            or not parsed.hostname or port == 0):
        raise error
    return "https://" + parsed.hostname + (f":{port}" if port and port != 443 else "")


class LocalServer(ThreadingHTTPServer):
    request_queue_size = 32

    def handle_error(self, request, client_address):
        # A malformed request or a dropped tab must not dump a traceback containing a URL.
        pass


class Request(BaseHTTPRequestHandler):
    timeout = 10
    server_version = "Shinian"
    sys_version = ""

    def log_message(self, fmt, *args):
        pass  # Deliberately no access log, including Referer, errors and letter IDs.

    def reply(self, status, content, kind, cookie=None):
        path = self.path.partition("?")[0]
        # Only public, packaged art and versioned worker code may be reused.
        # Always send fresh, non-cacheable responses for all API requests.
        public = path in ("/river.jpg", "/moon.jpg", "/lake.jpg", "/lake-sm.jpg", "/moon-sm.jpg", "/river-sm.jpg", "/mark.svg", "/qr.js", "/vendor/fast-box.mjs", "/vendor/mobile-box.mjs") and status == 200
        enc = self.header("Accept-Encoding") or ""
        compress = len(content) > 2048 and (kind.startswith("text/") or
            (status == 200 and path.startswith("/api/letters/") and self.command == "GET"))
        if compress and "gzip" in [s.strip() for s in enc.lower().split(",")]:
            content = gzip.compress(content, compresslevel=1, mtime=0)
            gz = True
        else:
            gz = False
        if public:
            etag = '"' + hashlib.sha256(content).hexdigest() + '"'
            if self.header("If-None-Match") == etag:
                status, content = 304, b""
        self.send_response(status)
        if public:
            self.send_header("ETag", etag)
        if compress:
            self.send_header("Vary", "Accept-Encoding")
        if gz and status != 304:
            self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Type", kind)
        if status != 304:
            self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "private, max-age=1800" if public else "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        is_worker = path == "/vendor/fast-box.mjs" and status in (200, 304)
        self.send_header("Content-Security-Policy", WORKER_CSP if is_worker else CSP)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        if cookie:
            self.send_header("Set-Cookie", cookie)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(content)

    def output(self, status, data, cookie=None):
        self.reply(status, json.dumps(data, separators=(",", ":")).encode(),
                   "application/json; charset=utf-8", cookie)

    def send_error(self, code, message=None, explain=None):
        self.output(code, {"error": "unsupported" if code == 501 else "bad_request"})

    def header(self, name):
        values = self.headers.get_all(name) or []
        return values[0] if len(values) == 1 else None

    def accepted(self, write=False):
        host = (self.header("Host") or "").lower()
        expected = self.server.origins.get(host)
        if not expected:
            return False
        if write or "Origin" in self.headers:
            return self.header("Origin") == expected
        return True

    def identify(self):
        host = self.header("Host").lower()
        self.remote = host not in self.server.desktop_hosts
        self.secure = self.server.origins[host].startswith("https://")
        self.peer = (self.client_address[0], host)
        self.gate = self.server.gate
        self.token = self.gate.token(self.header("Cookie")) if self.remote else ""
        self.paired = not self.remote or self.gate.valid(self.peer, self.token)

    def static(self, path):
        if path == "/":
            path = "/index.html"
        try:
            relative = unquote(path[1:], errors="strict")
            if (not path.startswith("/") or "\\" in relative or ":" in relative
                    or any(not part or part.startswith(".") for part in relative.split("/"))):
                return False
            file = (self.server.root / relative).resolve(strict=True)
            kind = TYPES.get(file.suffix.lower())
            if not kind or not file.is_relative_to(self.server.root) or not file.is_file():
                return False
            content = file.read_bytes()
        except (OSError, ValueError, RuntimeError):
            return False
        self.reply(200, content, kind)
        return True

    def do_GET(self):
        if not self.accepted():
            return self.output(403, {"error": "origin"})
        path = self.path.partition("?")[0]
        if path.startswith("/api/"):
            self.identify()
            if path == "/api/access":
                info = self.gate.status(self.remote, self.paired)
                info["model"] = model_name()
                return self.output(200, info)
            if not self.paired:
                return self.output(401, {"error": "unpaired"})
        try:
            if path == "/api/inspection":
                if self.remote:
                    return self.output(403, {"error": "desktop_only"})
                return self.output(200, {"version":VERSION, "storage":self.server.vault.summary(),
                                         "session":self.server.activity.counts(),
                                         "channel":model_name()})
            if path == "/api/health":
                return self.output(200, {"app": APP, "version": VERSION, "count": self.server.vault.count()})
            match = re.fullmatch(r"/api/letters/([0-9a-f]{32})", path)
            if match:
                row = self.server.vault.get(match[1])
                if row:
                    if self.command == "GET":
                        self.server.activity.note("reads")
                    return self.output(200, row)
            elif not path.startswith("/api/") and self.static(path):
                return
        except sqlite3.Error:
            return self.output(503, {"error": "storage"})
        self.output(404, {"error": "not_found"})

    do_HEAD = do_GET

    def do_POST(self):
        if not self.accepted(write=True):
            return self.output(403, {"error": "origin"})
        route = self.path
        if route not in ("/api/letters", "/api/assistant", "/api/pair", "/api/unpair", "/api/revoke"):
            return self.output(404, {"error": "not_found"})
        self.identify()
        if route in ("/api/pair", "/api/unpair") and not self.remote:
            return self.output(403, {"error": "mobile_only"})
        if route == "/api/revoke" and self.remote:
            return self.output(403, {"error": "desktop_only"})
        if not self.paired and route not in ("/api/pair", "/api/unpair"):
            return self.output(401, {"error": "unpaired"})
        if (self.header("Content-Type") or "").split(";", 1)[0].strip().lower() != "application/json":
            return self.output(415, {"error": "type"})
        length = self.header("Content-Length") or ""
        if ("Transfer-Encoding" in self.headers or "Content-Encoding" in self.headers
                or not re.fullmatch(r"[0-9]{1,12}", length)):
            return self.output(400, {"error": "length"})
        limit = {"/api/letters": LIMIT, "/api/assistant": 32768}.get(route, 1024)
        if int(length) > limit:
            return self.output(413, {"error": "too_large"})
        try:
            raw = self.rfile.read(int(length))
            if len(raw) != int(length):
                raise ValueError("short")
            data = envelope(raw) if route == "/api/letters" else json_object(raw)
        except (ValueError, binascii.Error, RecursionError):
            return self.output(400, {"error": "envelope" if route == "/api/letters" else "json"})
        if route == "/api/assistant":
            try:
                import coach
                result = coach.assist(data)
                if not isinstance(result, dict):
                    raise TypeError("invalid coach result")
            except ValueError:
                return self.output(400, {"error": "input"})
            except Exception:
                return self.output(503, {"error": "assistant"})
            self.server.activity.note("answered" if result.get("answer") and result.get("model") else "unanswered")
            return self.output(200, result)
        if route == "/api/pair":
            if (set(data) != {"code"} or not isinstance(data["code"], str)
                    or not re.fullmatch(r"[0-9]{6}", data["code"])):
                return self.output(400, {"error": "code"})
            status, token = self.gate.pair(self.peer, data["code"], self.token)
            if status != 200:
                return self.output(status, {"error": "rate_limit" if status == 429 else "code"})
            return self.output(200, {"ok": True}, self.gate.cookie(token, self.secure))
        if route in ("/api/unpair", "/api/revoke"):
            if data:
                return self.output(400, {"error": "fields"})
            if route == "/api/revoke":
                self.gate.revoke()
                return self.output(200, {"ok": True})
            self.gate.unpair(self.peer, self.token)
            return self.output(200, {"ok": True}, self.gate.cookie("", self.secure))
        try:
            key = self.server.vault.add(data)
        except sqlite3.Error:
            return self.output(503, {"error": "storage"})
        self.server.activity.note("writes")
        self.output(201, {"id": key})


def build_server(port, db, origin=None, root=WEB):
    server = LocalServer(("127.0.0.1", port), Request)
    try:
        server.root = Path(root).resolve()
        server.vault = Vault(db)
        server.activity = Activity()
        server.origins = {}
        for name in ("127.0.0.1", "localhost"):
            host = name if server.server_port == 80 else f"{name}:{server.server_port}"
            server.origins[host] = "http://" + host
        server.desktop_hosts = frozenset(server.origins)
        server.gate = mobile.Pairing()
        if origin:
            # The trusted reverse proxy must preserve Host. Never trust forwarded headers here.
            external = https_origin(origin)
            authority = urlsplit(external).netloc
            if authority in server.desktop_hosts:
                raise ValueError("代理域名不能与电脑入口相同")
            server.origins[authority] = external
            server.gate.url = external + "/"
        return server
    except Exception:
        server.server_close()
        raise


def build_mobile(owner, address, port):
    address = mobile.private_ipv4(address)
    endpoint = LocalServer((address, port), Request)
    endpoint.root, endpoint.vault, endpoint.gate = owner.root, owner.vault, owner.gate
    endpoint.desktop_hosts = frozenset()
    endpoint.activity = owner.activity
    host = address if endpoint.server_port == 80 else f"{address}:{endpoint.server_port}"
    endpoint.origins = {host: "http://" + host}
    if not endpoint.gate.url:
        endpoint.gate.url = f"http://{host}/"
    return endpoint


@contextmanager
def mobile_listener(owner, args):
    address = mobile.select_address(args.mobile_ip, args.no_mobile, args.db)
    if not address:
        if not args.no_mobile and (not args.db or args.mobile_ip):
            print("没有找到可用的 Wi-Fi 或有线内网地址，电脑入口仍可使用。", flush=True)
        yield
        return
    try:
        endpoint = build_mobile(owner, address, args.mobile_port or 18843)
    except OSError:
        print("手机入口未能绑定，请检查网络和端口，电脑入口仍可使用。", flush=True)
        yield
        return
    with endpoint:
        worker = threading.Thread(target=endpoint.serve_forever, daemon=True)
        worker.start()
        try:
            print(f"手机配对 · {owner.gate.url}  请在电脑上获取短码。仅在可信内网演示。", flush=True)
            yield
        finally:
            endpoint.shutdown()
            worker.join(2)


def already_running(port):
    """Probe only the matching loopback service. Never follow redirects or system proxies."""
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=1.5)
    try:
        conn.request("GET", "/api/health")
        response = conn.getresponse()
        if response.status != 200 or response.headers.get_content_type() != "application/json":
            return False
        result = json.loads(response.read(1024))
        return (isinstance(result, dict) and result.get("app") == APP
                and result.get("version") == VERSION and type(result.get("count")) is int)
    except (http.client.HTTPException, OSError, ValueError, RecursionError):
        return False
    finally:
        conn.close()


def main():
    parser = argparse.ArgumentParser(description="拾年 · 本机密文信箱")
    parser.add_argument("--port", type=int, default=18833)
    parser.add_argument("--db", type=Path, help="另指定 SQLite 库，默认在用户应用数据目录")
    parser.add_argument("--open", action="store_true", help="打开本机页面")
    parser.add_argument("--origin", type=https_origin, help="仅供受信 HTTPS 代理使用，保留 Host")
    selection = parser.add_mutually_exclusive_group()
    selection.add_argument("--mobile-ip", type=mobile.private_ipv4, help="指定本机 Wi-Fi 或有线内网 IPv4")
    selection.add_argument("--no-mobile", action="store_true", help="禁用手机内网监听")
    parser.add_argument("--mobile-port", type=int, help="独立手机端口，默认 18843。指定 --db 时另需 --mobile-ip")
    args = parser.parse_args()
    if args.mobile_port is not None and not 1 <= args.mobile_port <= 65535:
        parser.error("手机端口应为 1 至 65535")
    if not 1 <= args.port <= 65535:
        parser.error("端口应为 1 至 65535")
    url = f"http://127.0.0.1:{args.port}/"
    try:
        server = build_server(args.port, args.db or data_path(), args.origin)
    except (OSError, sqlite3.Error, ValueError) as error:
        if (isinstance(error, OSError) and error.errno == errno.EADDRINUSE
                and args.open and not args.db and not args.origin and not args.no_mobile
                and not args.mobile_ip and not args.mobile_port and already_running(args.port)):
            print(f"拾年已运行，正在打开 {url}", flush=True)
            webbrowser.open(url)
            return
        parser.error(f"无法启动，请核对端口和数据目录。{error}")
    with server, mobile_listener(server, args):
        print(f"拾年 · {url}   关闭此窗口或按 Ctrl+C 停止服务。", flush=True)
        if args.open:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
