"""Hermetic tests: no real user database, network endpoints or browser windows."""
import argparse
import base64
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager, redirect_stderr, redirect_stdout
import gzip
import http.client
import io
import json
from pathlib import Path
import sqlite3
import tempfile
import threading
import unittest
from unittest import mock

import server
import mobile


def encoded(n):
    return base64.b64encode(bytes(range(n))).decode("ascii")


ITEM = {"v": 1, "salt": encoded(16), "iv": encoded(12), "box": encoded(64)}


@contextmanager
def start(db, root):
    with server.build_server(0, db, "https://letters.example.org", root) as endpoint:
        worker = threading.Thread(target=endpoint.serve_forever, args=(0.02,), daemon=True)
        worker.start()
        try:
            yield endpoint.server_port
        finally:
            endpoint.shutdown()
            worker.join(2)


class VaultTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        folder = Path(directory.name)
        self.db, self.web = folder / "vault" / "sealed.db", folder / "web"
        self.web.mkdir()
        (self.web / "index.html").write_text("test index")
        (self.web / "main.js").write_text("test js")
        (self.web / ".hidden.js").write_text("hidden")
        (folder / "outside.html").write_text("outside")
        self.instance = start(self.db, self.web)
        self.port = self.instance.__enter__()
        self.addCleanup(self.instance.__exit__, None, None, None)
        self.origin = f"http://127.0.0.1:{self.port}"

    def request(self, path, method="GET", body=None, headers=None, port=None):
        client = http.client.HTTPConnection("127.0.0.1", port or self.port, timeout=3)
        try:
            client.request(method, path, body, headers or {})
            response = client.getresponse()
            data = response.read()
            if data and response.getheader("Content-Encoding")=="gzip":
                data = gzip.decompress(data)
            if data and response.getheader("Content-Type", "").startswith("application/json"):
                data = json.loads(data)
            return response.status, data, response.headers
        finally:
            client.close()

    def put(self, item=ITEM, headers=None):
        head = {"Origin": self.origin, "Content-Type": "application/json; charset=UTF-8"}
        head.update(headers or {})
        body = json.dumps(item).encode() if not isinstance(item, bytes) else item
        return self.request("/api/letters", "POST", body, head)

    def test_store_read_restart(self):
        self.assertEqual(self.request("/api/health")[1], {"app":"shinian","version":"1.4.0","count":0})
        code, data, headers = self.put()
        self.assertEqual(code, 201)
        self.assertEqual(set(data), {"id"})
        self.assertRegex(data["id"], "^[0-9a-f]{32}$")
        url = "/api/letters/" + data["id"]
        self.assertEqual(self.request(url)[:2], (200, ITEM))
        self.assertEqual(headers["Cache-Control"], "no-store")
        self.assertNotIn("Access-Control-Allow-Origin", headers)
        with start(self.db, self.web) as port:
            self.assertEqual(self.request(url, port=port)[:2], (200, ITEM))
            self.assertEqual(self.request("/api/health", port=port)[1]["count"], 1)
        with sqlite3.connect(self.db) as db:
            fields = db.execute("PRAGMA table_info(letters)").fetchall()
            self.assertEqual([c[1] for c in fields], ["id", "v", "salt", "iv", "box"])
        db.close()

    def test_no_list_or_unknown_id(self):
        for path in ("/api/letters", "/api/letters/", "/api/letters/a", "/api/letters/" + "0"*32):
            self.assertEqual(self.request(path)[0], 404)
        self.assertEqual(self.request("/api/health", "POST", b"{}", {"Origin": self.origin})[0], 404)

    def test_distinct_envelopes_in_parallel(self):
        with ThreadPoolExecutor(8) as pool:
            batch = list(pool.map(lambda i: self.put(), range(16)))
        self.assertEqual([code for code, _, _ in batch], [201]*16)
        self.assertEqual(len({body["id"] for _, body, _ in batch}), 16)
        self.assertEqual(self.request("/api/health")[1]["count"], 16)

    def test_reject_bad_fields(self):
        for bad in (
            {**ITEM, "body": "No clear text"}, {**ITEM, "password": "No passphrase"},
            {**ITEM, "v": True}, {**ITEM, "v": 1.0}, {**ITEM, "v": 2}, [],
            {**ITEM, "salt": encoded(15)}, {**ITEM, "iv": encoded(13)},
            {**ITEM, "box": None}, {**ITEM, "box": encoded(15)},
            {**ITEM, "box": "!"*20}, {**ITEM, "iv": ["x"]}, {**ITEM, "salt": "汉字"},
            b'{"v":1,' + json.dumps(ITEM).encode()[1:], b"[", b"\xff",
        ):
            with self.subTest(bad=bad):
                self.assertEqual(self.put(bad)[0], 400)
        self.assertEqual(self.request("/api/health")[1]["count"], 0)

    def test_content_type_and_size(self):
        self.assertEqual(self.put(headers={"Content-Type":"text/plain"})[0], 415)
        self.assertEqual(self.put(headers={"Content-Length": str(server.LIMIT+1)})[0], 413)
        self.assertEqual(self.put(headers={"Transfer-Encoding":"chunked"})[0], 400)
        self.assertEqual(self.put(headers={"Content-Encoding":"gzip"})[0], 400)
        self.assertEqual(self.request("/api/health")[1]["count"], 0)

    def test_host_origin_checks(self):
        for head in ({"Host": "other.test"}, {"Origin": "null"}, {"Origin": "https://other.test"},
                     {"Origin": "https://letters.example.org"}, {"Host": "localhost:"+str(self.port)}):
            self.assertEqual(self.put(headers=head)[0], 403)
        self.assertEqual(self.request("/api/letters", "POST", b"{}")[0], 403)
        self.assertEqual(self.request("/", headers={"Host": "other.test"})[0], 403)
        self.assertEqual(self.request("/api/health", headers={"Origin": "https://other.test"})[0], 403)
        self.assertEqual(self.request("/api/health")[1]["count"], 0)
        self.assertEqual(self.put(headers={"Host":"letters.example.org","Origin":"https://letters.example.org"})[0], 401)

    def test_static_files_and_headers(self):
        status, data, headers = self.request("/")
        self.assertEqual((status, data), (200, b"test index"))
        self.assertIn("script-src 'self'", headers["Content-Security-Policy"])
        self.assertEqual(headers["Referrer-Policy"], "no-referrer")
        self.assertEqual(headers["Cache-Control"], "no-store")
        self.assertEqual(self.request("/main.js?v=2")[:2], (200, b"test js"))
        self.assertEqual(self.request("/", "HEAD")[:2], (200, b""))

    def test_public_cache_only(self):
        (self.web / 'river.jpg').write_bytes(b'public sample')
        _, _, header = self.request('/river.jpg')
        self.assertTrue(header['ETag'])
        self.assertIn('max-age=1800',header['Cache-Control'])
        code, data, head = self.request('/river.jpg',headers={'If-None-Match':header['ETag']})
        self.assertEqual((code,data),(304,b''))
        self.assertNotIn('Content-Length',head)
        for path in ['/', '/api/access','/api/health','/api/letters/'+'0'*32]:
            _, _, head = self.request(path,headers={'If-None-Match':header['ETag']})
            self.assertEqual(head['Cache-Control'],'no-store')
            self.assertNotIn('ETag',head)

    def test_compressed_read_preserves_envelope(self):
        example = {**ITEM,'box':base64.b64encode(bytes(range(256))*200).decode('ascii')}
        _, record, _ = self.put(example)
        route = '/api/letters/'+record['id']
        status, payload, headers = self.request(route,headers={'Accept-Encoding':'br, gzip'})
        self.assertEqual(status,200)
        self.assertEqual(headers['Content-Encoding'],'gzip')
        self.assertEqual(headers['Cache-Control'],'no-store')
        self.assertEqual(headers['Vary'],'Accept-Encoding')
        self.assertNotIn('ETag',headers)
        self.assertEqual(payload,example)
        _, uncompressed, hdr = self.request(route,headers={'Accept-Encoding':'gzip;q=0'})
        self.assertNotIn('Content-Encoding',hdr)
        self.assertEqual(payload,uncompressed)

    def test_worker_isolation(self):
        (self.web / "vendor").mkdir()
        (self.web / "vendor" / "fast-box.mjs").write_text("test worker")
        for path in ("/", "/main.js", "/api/health", "/vendor/fast-box.mjs/"):
            policy = self.request(path)[2]["Content-Security-Policy"]
            self.assertNotIn("wasm-unsafe-eval", policy)
        status, data, head = self.request("/vendor/fast-box.mjs")
        self.assertEqual((status, data), (200, b"test worker"))
        self.assertIn("'wasm-unsafe-eval'", head["Content-Security-Policy"])
        self.assertIn("connect-src 'none'", head["Content-Security-Policy"])
        self.assertNotIn("'unsafe-eval'", head["Content-Security-Policy"])

    def test_no_unintended_files(self):
        for path in ("/server.py", "/.hidden.js", "/../outside.html", "/%2e%2e/outside.html",
                     "/..%2foutside.html", "/../vault/sealed.db", "/%00.js", "/.git/config"):
            self.assertEqual(self.request(path)[0], 404)
        try:
            (self.web / "link.html").symlink_to(self.web.parent / "outside.html")
        except OSError:
            self.skipTest("no symlink support")
        self.assertEqual(self.request("/link.html")[0], 404)

    def test_no_logs(self):
        with redirect_stderr(io.StringIO()) as output:
            key = self.put()[1]["id"]
            self.request("/api/letters/" + key)
            self.request("/missing")
            self.request("/api/letters", "DELETE")
        self.assertEqual(output.getvalue(), "")

    def test_launcher_reuses_live_service(self):
        self.assertTrue(server.already_running(self.port))
        args = ["server.py", "--port", str(self.port), "--open"]
        with mock.patch("sys.argv", args), mock.patch("webbrowser.open") as opened:
            with redirect_stdout(io.StringIO()):
                server.main()
            opened.assert_called_once_with(self.origin + "/")

    def test_dont_reuse_different_service_or_explicit_db(self):
        with mock.patch.object(server.http.client.HTTPConnection, "getresponse") as reply:
            reply.return_value.status = 200
            reply.return_value.headers.get_content_type.return_value = "application/json"
            for app, version in (("another", server.VERSION), (server.APP, "old")):
                reply.return_value.read.return_value = json.dumps(dict(app=app, version=version, count=0))
                self.assertFalse(server.already_running(self.port))
        args = ["server.py", "--port", str(self.port), "--open", "--db", str(self.db)+"-other"]
        with mock.patch("sys.argv", args), mock.patch("webbrowser.open") as opened:
            with redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
                server.main()
            opened.assert_not_called()

    def phone(self, route, body=None, cookie="", headers=None):
        head = {"Host": "letters.example.org", "Origin": "https://letters.example.org",
                "Content-Type": "application/json", "Cookie": cookie}
        head.update(headers or {})
        if body is not None:
            raw = body if isinstance(body, bytes) else json.dumps(body).encode()
            return self.request(route, "POST", raw, head)
        return self.request(route, headers=head)

    def pair(self):
        status = self.request("/api/access")[1]
        self.assertFalse(status["mobile"])
        self.assertTrue(status["paired"])
        self.assertEqual(status["url"], "https://letters.example.org/")
        self.assertGreater(status["ttl"], 0)
        self.assertLessEqual(status["ttl"], 180)
        self.assertRegex(status["code"], "^[0-9]{6}$")
        code, data, headers = self.phone("/api/pair", {"code": status["code"]})
        self.assertEqual((code, data), (200, {"ok": True}))
        value = headers["Set-Cookie"]
        for token in ("HttpOnly", "SameSite=Strict", "Path=/api/", "Max-Age=28800", "Secure"):
            self.assertIn(token, value)
        self.assertNotEqual(status["code"], self.request("/api/access")[1]["code"])
        return value.split(";")[0]

    def test_inspection_is_local_and_aggregate(self):
        route = "/api/inspection"
        self.assertEqual(self.phone(route)[0],401)
        self.assertEqual(self.phone(route,cookie=self.pair())[0],403)
        before = self.request(route)[1]
        self.assertEqual(before["storage"]["rows"],0)
        self.assertEqual(self.put({"draft":"not allowed"})[0],400)
        ticket = self.put()[1]["id"]
        self.assertEqual(self.request("/api/letters/"+ticket)[0],200)
        self.assertEqual(self.request("/api/letters/"+ticket,method="HEAD")[0],200)
        code,after,headers=self.request(route)
        self.assertEqual(code,200)
        self.assertEqual(headers["Cache-Control"],"no-store")
        self.assertEqual(after["storage"],dict(rows=1,complete=1,standard=True,columns=["id","v","salt","iv","box"]))
        self.assertEqual(after["session"],dict(reads=1,writes=1,answered=0,unanswered=0))
        for value in (ticket,ITEM["salt"],ITEM["iv"],ITEM["box"],str(self.db)):
            self.assertNotIn(value,json.dumps(after))

    def test_inspection_does_not_log_assistant_content(self):
        safe="纸船主题的演示"
        req=dict(mode="follow",step=1,text=safe)
        with mock.patch("coach.assist",side_effect=[dict(answer="示例问题",model="model",reason=""),
                                                    dict(answer="",model="",reason="timeout")]):
            for i in range(2):
                self.assertEqual(self.request("/api/assistant","POST",json.dumps(req).encode(),
                    {"Content-Type":"application/json","Origin":self.origin})[0],200)
        summary=self.request("/api/inspection")[1]
        self.assertEqual(summary["session"],dict(reads=0,writes=0,answered=1,unanswered=1))
        self.assertNotIn("示例问题",str(summary))
        self.assertNotIn(safe,str(summary))

    def test_remote_access(self):
        status = self.phone("/api/access")[1]
        self.assertTrue(status["mobile"])
        self.assertFalse(status["paired"])
        self.assertEqual((status["code"],status["ttl"]), ("",0))
        self.assertEqual(self.phone("/")[0], 200)
        self.assertEqual(self.phone("/main.js")[0], 200)
        self.assertEqual(self.phone("/api/health")[0], 401)
        self.assertEqual(self.phone("/api/letters/"+"a"*32)[0], 401)
        self.assertEqual(self.phone("/api/letters", ITEM)[0], 401)
        self.assertEqual(self.phone("/api/revoke", {})[0], 403)
        cookie = self.pair()
        self.assertTrue(self.phone("/api/access", cookie=cookie)[1]["paired"])
        self.assertEqual(self.phone("/api/access", cookie=cookie)[1]["code"], "")
        self.assertEqual(self.phone("/api/revoke", {}, cookie)[0], 403)
        self.assertEqual(self.phone("/api/health", cookie=cookie)[0], 200)
        key = self.phone("/api/letters", ITEM, cookie)[1]["id"]
        self.assertEqual(self.request("/api/letters/"+key)[1], ITEM)
        self.assertEqual(self.phone("/api/letters/"+key, cookie=cookie)[1], ITEM)
        status, _, headers = self.phone("/api/unpair", {}, cookie)
        self.assertEqual(status, 200)
        self.assertIn("Max-Age=0", headers["Set-Cookie"])
        self.assertEqual(self.phone("/api/health", cookie=cookie)[0], 401)

    def test_desktop_revoke_all(self):
        cookies = [self.pair(), self.pair()]
        code = self.request("/api/access")[1]["code"]
        head = {"Origin":self.origin, "Content-Type":"application/json"}
        self.assertEqual(self.request("/api/revoke","POST",b"{}",head)[:2], (200, {"ok": True}))
        self.assertNotEqual(code, self.request("/api/access")[1]["code"])
        for cookie in cookies:
            self.assertEqual(self.phone("/api/health", cookie=cookie)[0], 401)
        self.assertEqual(self.request("/api/health")[0], 200)

    def test_pair_formats_and_origin(self):
        for value in ({"code":123456}, {"code":"１２３４５６"}, {"code":"12345"},
                      {"code":"123456", "admin":True}, [], b'{"code":"123456","code":"000000"}'):
            self.assertEqual(self.phone("/api/pair", value)[0], 400)
        valid = {"code":self.request("/api/access")[1]["code"]}
        for head in ({"Host":"other"}, {"Origin":"http://letters.example.org"},
                     {"Origin":"https://unrelated.example.org"}):
            self.assertEqual(self.phone("/api/pair", valid, headers=head)[0], 403)
        self.assertEqual(self.phone("/api/pair", valid, headers={"Content-Type":"text/plain"})[0], 415)
        self.assertEqual(self.phone("/api/pair", valid)[0], 200)
        self.assertEqual(self.phone("/api/pair", valid)[0], 401)

    def test_pair_code_one_winner(self):
        item = {"code": self.request("/api/access")[1]["code"]}
        with ThreadPoolExecutor(4) as pool:
            batch = list(pool.map(lambda i: self.phone("/api/pair", item)[0], range(4)))
        self.assertEqual(sorted(batch), [200,401,401,401])

    def test_pair_clock_and_throttle(self):
        t = [100]
        gate = mobile.Pairing("http://example.test/", clock=lambda: t[0])
        peer = ("192.168.0.2", "example.test")
        expired = gate.code
        t[0] += 180
        self.assertEqual(gate.pair(peer, expired)[0], 401)
        bad = "999999" if gate.code != "999999" else "000000"
        for _ in range(4):
            self.assertEqual(gate.pair(peer, bad)[0], 401)
        self.assertEqual(gate.pair(peer, gate.code)[0], 429)
        t[0] += 60
        status, token = gate.pair(peer, gate.code)
        self.assertEqual(status, 200)
        self.assertTrue(gate.valid(peer, token))
        self.assertFalse(gate.valid(("192.168.1.2","example.test"), token))
        self.assertNotIn("Secure", gate.cookie(token, False))
        t[0] += 28800
        self.assertFalse(gate.valid(peer, token))

    def test_mobile_selection(self):
        for value in ("0.0.0.0","127.0.0.1","169.254.1.2","192.0.2.13","172.32.1.1","::"):
            with self.assertRaises(ValueError):
                mobile.private_ipv4(value)
        with mock.patch.object(mobile, "local_addresses", return_value=["172.20.10.2"]):
            self.assertEqual(mobile.select_address(None, False, None), "172.20.10.2")
            self.assertEqual(mobile.select_address(None, True, None), "")
            self.assertEqual(mobile.select_address(None, False, self.db), "")
            self.assertEqual(mobile.select_address("172.20.10.2", False, self.db), "172.20.10.2")
        with mock.patch.object(mobile, "local_addresses", return_value=[]):
            self.assertEqual(mobile.select_address(None, False, None), "")
        with mock.patch.object(mobile.sys, "platform", "darwin"), \
             mock.patch.object(mobile.socket, "if_nameindex", return_value=[
                 (1,"utun0"),(2,"docker0"),(3,"en0"),(4,"bridge0")]), \
             mock.patch.object(mobile.subprocess, "check_output", return_value="10.1.2.3") as ip:
            self.assertEqual(mobile.local_addresses(), ["10.1.2.3"])
            self.assertEqual(ip.call_count, 1)
            self.assertEqual(ip.call_args.args[0][-1], "en0")

    def test_assistant_pairing_and_input(self):
        coach = mock.Mock()
        coach.model_name.return_value = "deepseek-v4.1-flash-1214"
        answer = {"answer": "你最想留下哪一句？", "model": coach.model_name.return_value, "reason": ""}
        coach.assist.return_value = answer
        data = {"text": "今天听到一阵雨。", "mode": "follow", "step": 1}
        with mock.patch.dict("sys.modules", {"coach": coach}):
            self.assertEqual(self.request("/api/access")[1]["model"], answer["model"])
            self.assertEqual(self.phone("/api/assistant", data)[0], 401)
            cookie = self.pair()
            for value in ([], b"null", b'{"x":NaN}', b'{"x":"1","x":"2"}'):
                self.assertEqual(self.phone("/api/assistant", value, cookie)[0], 400)
            self.assertEqual(self.phone("/api/assistant", data, cookie, {"Origin": "https://other.test"})[0], 403)
            self.assertEqual(self.phone("/api/assistant", {"x": "y"*32768}, cookie)[0], 413)
            coach.assist.assert_not_called()
            self.assertEqual(self.phone("/api/assistant", data, cookie)[:2], (200, answer))
            coach.assist.assert_called_once_with(data)
            headers = {"Origin": self.origin, "Content-Type": "application/json"}
            response = self.request("/api/assistant", "POST", json.dumps(data), headers)
            self.assertEqual(response[:2], (200, answer))
            self.assertEqual(self.request("/api/health")[1]["count"], 0)
            self.assertNotIn(data["text"].encode(), self.db.read_bytes())

    def test_assistant_failure_privacy(self):
        statuses = [(ValueError("private"), 400), (RuntimeError("private"), 503)]
        head = {"Origin": self.origin, "Content-Type": "application/json"}
        for failure, expected in statuses:
            coach = mock.Mock()
            coach.assist.side_effect = failure
            with mock.patch.dict("sys.modules", {"coach":coach}):
                code, result, _ = self.request("/api/assistant", "POST", b"{}", head)
                self.assertEqual(code, expected)
                self.assertNotIn("private", str(result))
        with mock.patch.dict("sys.modules", {"coach":None}):
            self.assertEqual(self.request("/api/access")[1]["model"], "")
            self.assertEqual(self.request("/api/assistant", "POST", b"{}", head)[0], 503)
            self.assertEqual(self.put()[0], 201)

    def test_proxy_is_explicit(self):
        self.assertEqual(server.https_origin("https://example.org:443/"), "https://example.org")
        self.assertEqual(server.https_origin("https://example.org:8443"), "https://example.org:8443")
        for value in ("http://example.org", "https://a.test/x", "https://a:password@example.org",
                      "https://example.org:70000", "https://example.org?query", "https://*.example.org"):
            with self.assertRaises(argparse.ArgumentTypeError):
                server.https_origin(value)


if __name__ == "__main__":
    unittest.main()
