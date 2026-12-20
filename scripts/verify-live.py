#!/usr/bin/env python3
"""
Stage 3 Live Production Verification for PNW Snow Hub (https://pnw-snow.pages.dev/).
1. Spot-checks every deployed /api/* endpoint with curl -s (including /api/cam-proxy SSRF allowlist & INTEL_KV).
2. Loads the live production site in headless Firefox Marionette across all 5 tabs (Desktop + Mobile, Daylight + Dusk),
   verifying 0 JS errors & 0 horizontal overflows and saving screenshots.

Usage:
  python3 scripts/verify-live.py [--base-url https://pnw-snow.pages.dev] [--shots-dir docs/verification/screenshots]
"""
import argparse
import base64
import json
import os
import socket
import subprocess
import tempfile
import time

REPO_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def curl_json(base, path):
    p = subprocess.run(
        ["curl", "-sS", "--max-time", "20", "-w", "\n__CODE__:%{http_code}", f"{base}{path}"],
        capture_output=True,
        text=True,
    )
    body, code = p.stdout.rsplit("__CODE__:", 1) if "__CODE__:" in p.stdout else (p.stdout, "ERR")
    code = code.strip()
    return code, (json.loads(body) if code == "200" else None), body[:240]


def curl_get_headers(base, path):
    p = subprocess.run(
        ["curl", "-sS", "--max-time", "15", "-D", "-", "-o", "/dev/null", f"{base}{path}"],
        capture_output=True,
        text=True,
    )
    lines = [l.strip() for l in p.stdout.splitlines() if l.strip()]
    return (lines[0] if lines else "ERR"), next((l for l in lines if l.lower().startswith("content-type:")), "")


class Marionette:
    def __init__(self, port):
        self.sock = socket.create_connection(("127.0.0.1", port), timeout=20)
        self.buf = b""
        self.mid = 0
        self._recv()

    def _recv(self):
        while b":" not in self.buf:
            c = self.sock.recv(65536)
            if not c:
                raise RuntimeError("EOF")
            self.buf += c
        i = self.buf.index(b":")
        n = int(self.buf[:i].decode())
        rest = self.buf[i + 1 :]
        while len(rest) < n:
            c = self.sock.recv(65536)
            if not c:
                raise RuntimeError("EOF")
            rest += c
        self.buf = rest[n:]
        return json.loads(rest[:n].decode())

    def cmd(self, name, params=None):
        self.mid += 1
        frame = json.dumps([0, self.mid, name, params or {}]).encode()
        self.sock.sendall(f"{len(frame)}:".encode() + frame)
        while True:
            r = self._recv()
            if r[0] == 1 and r[1] == self.mid:
                if r[2] is not None:
                    raise RuntimeError(f"{name}: {r[2]}")
                return r[3]

    def close(self):
        try:
            self.cmd("WebDriver:DeleteSession")
        except Exception:
            pass
        self.sock.close()


def find_free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base-url", default="https://pnw-snow.pages.dev")
    ap.add_argument("--shots-dir", default=os.path.join(REPO_DIR, "docs", "verification", "screenshots"))
    args = ap.parse_args()
    base = args.base_url.rstrip("/")
    os.makedirs(args.shots_dir, exist_ok=True)

    # 1. Live API spot-checks
    for path in ["/api/resorts", "/api/forecast?mode=all", "/api/history", "/api/drive", "/api/intel"]:
        code, data, raw = curl_json(base, path)
        assert code == "200" and data, f"{path} failed: {code} {raw}"
        if path == "/api/intel":
            assert data.get("kvConfigured") is True, f"INTEL_KV not bound: {data}"
        print(f"  [PASS] GET {path} -> HTTP 200")

    ok_st, ok_ct = curl_get_headers(base, "/api/cam-proxy?url=https%3A%2F%2Fimages.wsdot.wa.gov%2Fsc%2F090VC05200.jpg")
    bad_st, _ = curl_get_headers(base, "/api/cam-proxy?url=https%3A%2F%2Fevil.example.com%2Fx.jpg")
    assert "200" in ok_st and "image/" in ok_ct.lower(), f"cam-proxy good failed: {ok_st} {ok_ct}"
    assert "403" in bad_st, f"cam-proxy allowlist failed: {bad_st}"
    print(f"  [PASS] GET /api/cam-proxy allowlist verified ({ok_st} {ok_ct} / blocked {bad_st})")

    # 2. Live UI rendering in headless Firefox
    mport = find_free_port()
    pdir = tempfile.mkdtemp(prefix="ff-snow-live-")
    with open(os.path.join(pdir, "user.js"), "w") as f:
        f.write(f'user_pref("marionette.port", {mport});\nuser_pref("marionette.enabled", true);\n')
    env = os.environ.copy()
    env.update(MOZ_DISABLE_CONTENT_SANDBOX="1", HOME=pdir, XDG_CONFIG_HOME=pdir, XDG_CACHE_HOME=pdir)
    ff = subprocess.Popen(["firefox", "--headless", "--marionette", "--profile", pdir, "--no-remote"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    client = None
    try:
        for _ in range(80):
            try:
                client = Marionette(mport)
                break
            except Exception:
                time.sleep(0.25)
        assert client, "Firefox Marionette failed"
        client.cmd("WebDriver:NewSession", {"capabilities": {"alwaysMatch": {"pageLoadStrategy": "eager"}}})
        client.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
        client.cmd("WebDriver:Navigate", {"url": f"{base}/"})

        def js(code, a=None):
            return client.cmd("WebDriver:ExecuteScript", {"script": code, "args": a or []}).get("value")

        js("window.__errors=[];window.addEventListener('error',e=>window.__errors.push(e.message));window.addEventListener('unhandledrejection',e=>window.__errors.push(String(e.reason)));")
        for _ in range(40):
            if js("return document.querySelectorAll('#tab-now .spot-tile').length >= 5;"):
                break
            time.sleep(0.35)
        time.sleep(1.5)

        def shot(name):
            b64 = client.cmd("WebDriver:TakeScreenshot", {"full": False}).get("value")
            with open(os.path.join(args.shots_dir, f"{name}.png"), "wb") as f:
                f.write(base64.b64decode(b64))

        for tab in ["now", "cams", "history", "plan", "drive"]:
            js("document.querySelector(`.desktop-nav [data-tab='${arguments[0]}']`)?.click();", [tab])
            time.sleep(0.7)
            info = js("return {sw:document.documentElement.scrollWidth,iw:window.innerWidth,tl:document.querySelector('.tab-panel.active')?.innerText?.length||0,e:window.__errors};")
            assert info["sw"] <= info["iw"] + 2 and info["tl"] > 150 and len(info["e"]) == 0, f"Live {tab} failed: {info}"
            shot(f"live_desktop_{tab}")
            print(f"  [PASS] Live Desktop [{tab}] ({info['sw']}/{info['iw']}, 0 errors)")

        js("document.querySelector('.desktop-nav [data-tab=\"now\"]')?.click(); document.getElementById('theme-toggle')?.click();")
        time.sleep(0.4)
        shot("live_desktop_now_dusk")
        client.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
        time.sleep(0.4)
        mob = js("return {sw:document.documentElement.scrollWidth,iw:window.innerWidth,e:window.__errors};")
        assert mob["sw"] <= mob["iw"] + 2 and len(mob["e"]) == 0, f"Live mobile failed: {mob}"
        shot("live_mobile_now_dusk")
        print(f"  [PASS] Live Mobile [now dusk] ({mob['sw']}/{mob['iw']}, 0 errors)")
    finally:
        if client:
            client.close()
        ff.terminate()
        try:
            ff.wait(timeout=5)
        except Exception:
            ff.kill()


if __name__ == "__main__":
    main()
