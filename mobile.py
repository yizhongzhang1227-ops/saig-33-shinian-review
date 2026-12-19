"""Local network discovery and short-lived, in-memory pairing for 拾年."""
from collections import deque
from http.cookies import CookieError, SimpleCookie
from ipaddress import IPv4Address, IPv4Network
import math
import re
import secrets
import socket
import subprocess
import sys
import threading
import time

PAIR_SECONDS = 180
SESSION_SECONDS = 8 * 3600
NETWORKS = tuple(IPv4Network(block) for block in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"))


def private_ipv4(text):
    address = IPv4Address(text)
    if not any(address in network for network in NETWORKS):
        raise ValueError("需要内网 IPv4 地址")
    return str(address)


def local_addresses():
    """Only physical Wi-Fi / Ethernet candidates. Never bind wildcards or probe a WAN host."""
    try:
        interfaces = [name for _, name in socket.if_nameindex()]
    except (AttributeError, OSError):
        return []
    if sys.platform == "darwin":
        interfaces = sorted((i for i in interfaces if re.fullmatch(r"en[0-9]+", i)),
                            key=lambda i: int(i[2:]))
    elif sys.platform.startswith("linux"):
        interfaces = [i for i in interfaces if re.fullmatch(r"(?:en|wl)[a-z0-9]+|eth[0-9]+", i)]
    else:
        return []  # Require an explicit private IP on other operating systems.
    result = []
    for interface in interfaces:
        try:
            if sys.platform == "darwin":
                raw = subprocess.check_output(["/usr/sbin/ipconfig", "getifaddr", interface],
                                              stderr=subprocess.DEVNULL, timeout=1, text=True)
            else:
                import fcntl
                import struct
                with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
                    req = struct.pack("256s", interface.encode("ascii"))
                    raw = socket.inet_ntoa(fcntl.ioctl(s.fileno(), 0x8915, req)[20:24])
            result.append(private_ipv4(raw.strip()))
        except (OSError, subprocess.SubprocessError, ValueError):
            continue
    return result


def select_address(explicit, disabled, test_db):
    if disabled or (test_db and not explicit):
        return ""
    addresses = local_addresses()
    if explicit:
        selected = private_ipv4(explicit)
        if (sys.platform == "darwin" or sys.platform.startswith("linux")) and selected not in addresses:
            return ""
        return selected  # The OS must also accept binding this specific address.
    return addresses[0] if addresses else ""


class Pairing:
    """Nothing in here is saved, logged, or included with the encrypted letters."""
    def __init__(self, url="", clock=time.monotonic):
        self.url = url
        self.clock = clock
        self.lock = threading.Lock()
        self.cookie_name = "shinian_" + secrets.token_hex(8)
        self.sessions = {}
        self.failures = deque()
        self.code = ""
        self.rotate(clock())

    def rotate(self, now):
        previous = self.code
        while previous == self.code:
            self.code = f"{secrets.randbelow(1000000):06d}"
        self.expires = now + PAIR_SECONDS

    def trim(self, now):
        if now >= self.expires:
            self.rotate(now)
        while self.failures and self.failures[0][0] <= now - 60:
            self.failures.popleft()
        for key in [k for k, (_, expiry) in self.sessions.items() if expiry <= now]:
            del self.sessions[key]

    def token(self, header):
        jar = SimpleCookie()
        try:
            jar.load(header or "")
        except CookieError:
            return ""
        field = jar.get(self.cookie_name)
        return field.value if field and re.fullmatch(r"[0-9a-f]{64}", field.value) else ""

    def cookie(self, value, secure):
        age = SESSION_SECONDS if value else 0
        return (f"{self.cookie_name}={value}; Path=/api/; Max-Age={age}; HttpOnly; SameSite=Strict"
                + ("; Secure" if secure else ""))

    def valid(self, peer, token):
        with self.lock:
            self.trim(self.clock())
            return bool(token and token in self.sessions and self.sessions[token][0] == peer)

    def status(self, mobile, paired):
        with self.lock:
            now = self.clock()
            self.trim(now)
            display = self.url and not mobile
            return {"mobile": mobile, "paired": paired, "url": self.url,
                    "code": self.code if display else "",
                    "ttl": math.ceil(self.expires - now) if display else 0}

    def pair(self, peer, code, previous=""):
        with self.lock:
            now = self.clock()
            self.trim(now)
            # Five mismatches per source and fifteen total in a rolling minute.
            if len(self.failures) >= 15 or sum(ip == peer[0] for _, ip in self.failures) >= 5:
                return 429, ""
            if not self.url or not secrets.compare_digest(self.code, code):
                self.failures.append((now, peer[0]))
                return 401, ""
            self.rotate(now)
            if previous in self.sessions and self.sessions[previous][0] == peer:
                del self.sessions[previous]
            token = secrets.token_hex(32)
            self.sessions[token] = (peer, now + SESSION_SECONDS)
            return 200, token

    def unpair(self, peer, token):
        with self.lock:
            if token in self.sessions and self.sessions[token][0] == peer:
                del self.sessions[token]

    def revoke(self):
        with self.lock:
            self.sessions.clear()
            self.failures.clear()
            self.rotate(self.clock())
