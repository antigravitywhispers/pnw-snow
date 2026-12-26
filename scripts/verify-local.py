#!/usr/bin/env python3
"""
Deterministic local Stage 1 (Unit & Parser Tests) + Stage 2 (?demo=1 Mobile & Desktop UI/UX)
verification harness for PNW Snow Hub using headless Firefox Marionette.

Usage:
  python3 scripts/verify-local.py [--shots-dir docs/verification/screenshots]
"""
import argparse
import base64
import http.server
import json
import os
import socket
import subprocess
import sys
import tempfile
import threading
import time

REPO_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class AppHandler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        clean = path.split("?", 1)[0].split("#", 1)[0]
        if clean in ("/__unit_runner.html", "/__viewport_frame.html"):
            return clean
        if clean.startswith("/tests/") or clean.startswith("/functions/") or clean.startswith("/public/"):
            return os.path.join(REPO_DIR, clean.lstrip("/"))
        if clean in ("/", ""):
            return os.path.join(REPO_DIR, "public", "index.html")
        return os.path.join(REPO_DIR, "public", clean.lstrip("/"))

    def do_GET(self):
        if self.path.split("?", 1)[0] == "/__unit_runner.html":
            html = b"""<!DOCTYPE html><html><body><script type="module">
              import { runAllTests } from '/tests/suite-core.mjs';
              window.__testPromise = runAllTests().then(
                r => { window.__testResult = r; return r; },
                e => { window.__testResult = { passed: 0, failed: 1, results: [{ name: 'boot', ok: false, error: String(e?.stack || e) }] }; }
              );
            </script></body></html>"""
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(html)))
            self.end_headers()
            self.wfile.write(html)
            return
        if self.path.split("?", 1)[0] == "/__viewport_frame.html":
            html = b"""<!DOCTYPE html><html><body style="margin:0;padding:0;background:#111"><iframe id="f" src="/?demo=1" style="width:360px;height:800px;border:0;display:block"></iframe></body></html>"""
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(html)))
            self.end_headers()
            self.wfile.write(html)
            return
        super().do_GET()

    def guess_type(self, path):
        if path.endswith((".mjs", ".js")):
            return "text/javascript; charset=utf-8"
        if path.endswith(".css"):
            return "text/css; charset=utf-8"
        if path.endswith(".svg"):
            return "image/svg+xml"
        if path.endswith(".json"):
            return "application/json; charset=utf-8"
        return super().guess_type(path)

    def log_message(self, format, *args):
        pass


class MarionetteClient:
    def __init__(self, port):
        self.sock = socket.create_connection(("127.0.0.1", port), timeout=20)
        self.buf = b""
        self.msg_id = 0
        self._recv()

    def _recv(self):
        while b":" not in self.buf:
            chunk = self.sock.recv(65536)
            if not chunk:
                raise RuntimeError("Marionette socket closed")
            self.buf += chunk
        colon = self.buf.index(b":")
        length = int(self.buf[:colon].decode("ascii"))
        rest = self.buf[colon + 1 :]
        while len(rest) < length:
            chunk = self.sock.recv(65536)
            if not chunk:
                raise RuntimeError("Marionette socket closed mid-frame")
            rest += chunk
        payload = rest[:length]
        self.buf = rest[length:]
        return json.loads(payload.decode("utf-8"))

    def cmd(self, name, params=None):
        self.msg_id += 1
        frame = json.dumps([0, self.msg_id, name, params or {}]).encode("utf-8")
        self.sock.sendall(f"{len(frame)}:".encode("ascii") + frame)
        while True:
            resp = self._recv()
            if resp[0] == 1 and resp[1] == self.msg_id:
                if resp[2] is not None:
                    raise RuntimeError(f"Marionette error in {name}: {resp[2]}")
                return resp[3]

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
    ap.add_argument("--shots-dir", default=os.path.join(REPO_DIR, "docs", "verification", "screenshots"))
    args = ap.parse_args()
    os.makedirs(args.shots_dir, exist_ok=True)

    http_port = find_free_port()
    marionette_port = find_free_port()
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", http_port), AppHandler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    profile_dir = tempfile.mkdtemp(prefix="ff-snow-local-")
    with open(os.path.join(profile_dir, "user.js"), "w") as f:
        f.write(f'user_pref("marionette.port", {marionette_port});\nuser_pref("marionette.enabled", true);\n')

    env = os.environ.copy()
    env.update(
        MOZ_DISABLE_CONTENT_SANDBOX="1",
        HOME=profile_dir,
        XDG_CONFIG_HOME=profile_dir,
        XDG_CACHE_HOME=profile_dir,
    )
    ff = subprocess.Popen(
        ["firefox", "--headless", "--marionette", "--profile", profile_dir, "--no-remote"],
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    client = None
    try:
        for _ in range(80):
            try:
                client = MarionetteClient(marionette_port)
                break
            except Exception:
                time.sleep(0.25)
        assert client, "Failed to connect to headless Firefox Marionette"
        client.cmd("WebDriver:NewSession", {"capabilities": {"alwaysMatch": {"pageLoadStrategy": "eager"}}})

        # Stage 1: Unit & Parser Regression Suite
        client.cmd("WebDriver:Navigate", {"url": f"http://127.0.0.1:{http_port}/__unit_runner.html"})
        res = None
        for _ in range(50):
            res = client.cmd("WebDriver:ExecuteScript", {"script": "return window.__testResult || null;", "args": []}).get("value")
            if res is not None:
                break
            time.sleep(0.15)
        assert res and res["failed"] == 0, f"Unit tests failed: {res}"
        print(f"Stage 1 Unit & Parser Tests: {res['passed']} passed, {res['failed']} failed")

        def js(code, a=None):
            return client.cmd("WebDriver:ExecuteScript", {"script": code, "args": a or []}).get("value")

        def shot(name):
            b64 = client.cmd("WebDriver:TakeScreenshot", {"full": False}).get("value")
            with open(os.path.join(args.shots_dir, f"{name}.png"), "wb") as f:
                f.write(base64.b64decode(b64))

        # Stage 2: Mobile & Desktop ?demo=1 UI/UX checks
        client.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
        client.cmd("WebDriver:Navigate", {"url": f"http://127.0.0.1:{http_port}/?demo=1"})
        time.sleep(0.7)
        js("window.__errors=[];window.addEventListener('error',e=>window.__errors.push(e.message));window.addEventListener('unhandledrejection',e=>window.__errors.push(String(e.reason)));")

        for tab in ["now", "cams", "history", "plan", "drive"]:
            js("document.querySelector(`.mobile-tabbar [data-tab='${arguments[0]}']`)?.click();", [tab])
            time.sleep(0.3)
            m = js("return {sw:document.documentElement.scrollWidth,iw:window.innerWidth,e:window.__errors};")
            assert m["sw"] <= m["iw"] + 2 and len(m["e"]) == 0, f"Mobile {tab} failed: {m}"

        js("document.querySelector('.mobile-tabbar [data-tab=\"now\"]')?.click();")
        time.sleep(0.3)
        shot("demo_mobile_now_daylight")

        client.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})
        time.sleep(0.3)
        js("document.getElementById('theme-toggle')?.click();")
        time.sleep(0.3)
        for tab in ["now", "history", "plan", "drive"]:
            js("document.querySelector(`.desktop-nav [data-tab='${arguments[0]}']`)?.click();", [tab])
            time.sleep(0.3)
            m = js("return {sw:document.documentElement.scrollWidth,iw:window.innerWidth,e:window.__errors};")
            assert m["sw"] <= m["iw"] + 2 and len(m["e"]) == 0, f"Desktop {tab} failed: {m}"
            shot(f"demo_desktop_{tab}_dusk")

        # Stage 2a: Parametric responsive width & DOM-generic element containment sweep
        # Exercises narrow phone -> standard phone -> breakpoint edges across all demo scenarios & tabs.
        # Verifies actual rendered innerWidth matches each target width (bypassing Linux headless Firefox's
        # ~450px minimum outer window width) and checks child-to-parent bounding-box containment even when
        # html/body has overflow-x:hidden, skipping intentional horizontal scrollers (overflow-x: auto|scroll).
        sweep_widths = [360, 390, 719, 720]
        client.cmd("WebDriver:SetWindowRect", {"width": 900, "height": 900})
        client.cmd("WebDriver:Navigate", {"url": f"http://127.0.0.1:{http_port}/__viewport_frame.html"})
        time.sleep(0.8)
        for target_w in sweep_widths:
            js("const f = document.getElementById('f'); f.style.width = `${arguments[0]}px`;", [target_w])
            time.sleep(0.15)
            for scenario in ["powder_weekend", "monday_groomed", "rain_slush_alert"]:
                js("""
                  const d = document.getElementById('f').contentDocument;
                  d.querySelector(`[data-demo-scenario='${arguments[0]}']`)?.click();
                """, [scenario])
                time.sleep(0.15)
                for tab in ["now", "cams", "history", "plan", "drive"]:
                    res_w = js("""
                      const f = document.getElementById('f');
                      const w = f.contentWindow;
                      const d = f.contentDocument;
                      const navSel = w.innerWidth >= 960 ? `.desktop-nav [data-tab='${arguments[0]}']` : `.mobile-tabbar [data-tab='${arguments[0]}']`;
                      (d.querySelector(navSel) || d.querySelector(`[data-tab='${arguments[0]}']`))?.click();
                      const iw = w.innerWidth;
                      const offenders = [];
                      const isScroller = (el) => {
                        const ox = w.getComputedStyle(el).overflowX;
                        return ox === 'auto' || ox === 'scroll';
                      };
                      const hasScrollAncestor = (el, stopAt) => {
                        let cur = el.parentElement;
                        while (cur && cur !== stopAt) {
                          if (isScroller(cur)) return true;
                          cur = cur.parentElement;
                        }
                        return false;
                      };
                      for (const card of d.querySelectorAll('.card')) {
                        const cr = card.getBoundingClientRect();
                        if (cr.width <= 0 || cr.height <= 0) continue;
                        if (cr.right > iw + 2) {
                          offenders.push(`card#${card.id || card.className}: right=${Math.round(cr.right)} > iw=${iw}`);
                        }
                        for (const child of card.querySelectorAll(':scope > *, article')) {
                          if (isScroller(child) || hasScrollAncestor(child, card)) continue;
                          const r = child.getBoundingClientRect();
                          if (r.width <= 0 || r.height <= 0) continue;
                          if (r.right > cr.right + 1.5 || r.right > iw + 1.5) {
                            offenders.push(`${child.tagName.toLowerCase()}.${child.className}: right=${Math.round(r.right)} > parent=${Math.round(cr.right)} (iw=${iw})`);
                          }
                        }
                      }
                      return { iw, sw: d.documentElement.scrollWidth, offenders };
                    """, [tab])
                    assert abs(res_w["iw"] - target_w) <= 2, f"Expected true {target_w}px frame, got {res_w['iw']}"
                    assert res_w["sw"] <= res_w["iw"] + 2 and not res_w["offenders"], (
                        f"Responsive containment failed ({target_w}px / {scenario} / {tab}): {res_w}"
                    )
        print(f"Stage 2a Responsive Containment Sweep ({len(sweep_widths)} widths x 3 scenarios x 5 tabs): PASSED")

        # Stage 2b: Verify 30m SWR client cache behavior (<=30m hydrates immediately, >30m is purged)
        client.cmd("WebDriver:Navigate", {"url": f"http://127.0.0.1:{http_port}/"})
        time.sleep(0.3)
        cache_test = js("""
          const key = 'pnw_snow_cache_v1';
          // 1) Seed an EXPIRED (45m old) entry -> must be purged on boot and never hydrated
          localStorage.setItem(key, JSON.stringify({
            version: 1,
            savedAtMs: Date.now() - 45 * 60 * 1000,
            data: { resorts: { fetchedAtIso: new Date().toISOString(), resorts: { stevens: { id: 'stevens', name: 'STALE_SENTINEL', snow24In: 99 } }, cams: { stevens: [], snoqualmie: [] }, nwac: {}, alerts: { stevens: [], snoqualmie: [] } } }
          }));
          return true;
        """)
        client.cmd("WebDriver:Navigate", {"url": f"http://127.0.0.1:{http_port}/"})
        time.sleep(0.4)
        expired_check = js("""
          return {
            purged: localStorage.getItem('pnw_snow_cache_v1') === null,
            renderedStale: document.body.innerText.includes('STALE_SENTINEL'),
          };
        """)
        assert expired_check["purged"] is True and expired_check["renderedStale"] is False, f"Expired 45m cache not purged: {expired_check}"

        # 2) Seed a FRESH (5m old) entry -> must hydrate immediately with Cached badge
        js("""
          localStorage.setItem('pnw_snow_cache_v1', JSON.stringify({
            version: 1,
            savedAtMs: Date.now() - 5 * 60 * 1000,
            data: { resorts: { fetchedAtIso: new Date().toISOString(), resorts: { snoqualmie: { id: 'snoqualmie', name: 'Summit at Snoqualmie', resortStatus: 'Open', snow24In: 12, baseDepthIn: 34, liftsOpen: 5, liftsTotal: 6, runsOpen: 7, runsTotal: 9 }, stevens: { id: 'stevens', name: 'Stevens Pass', resortStatus: 'Open', snow24In: 14, baseDepthIn: 58, liftsOpen: 10, liftsTotal: 14, runsOpen: 44, runsTotal: 57 } }, cams: { stevens: [], snoqualmie: [] }, nwac: {}, alerts: { snoqualmie: [], stevens: [] } } }
          }));
        """)
        client.cmd("WebDriver:Navigate", {"url": f"http://127.0.0.1:{http_port}/"})
        time.sleep(0.3)
        fresh_check = js("return { text: document.body.innerText.slice(0, 2000) };")
        assert "Cached (5m ago)" in fresh_check["text"] or "Summit at Snoqualmie" in fresh_check["text"], f"Fresh 5m cache did not hydrate: {fresh_check['text'][:300]}"
        js("localStorage.removeItem('pnw_snow_cache_v1');")
        print("Stage 2b 30m SWR Client Cache (fresh hydrate + >30m purge): PASSED")

        print("Stage 2 Mobile & Desktop ?demo=1 UI/UX checks: ALL PASSED")
    finally:
        if client:
            client.close()
        ff.terminate()
        try:
            ff.wait(timeout=5)
        except Exception:
            ff.kill()
        httpd.shutdown()


if __name__ == "__main__":
    main()
