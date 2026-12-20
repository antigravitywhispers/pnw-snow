#!/usr/bin/env python3
"""
Stage 3 Live Production Verification & Performance Audit for PNW Snow Hub (https://pnw-snow.pages.dev/).
1. Edge API Latency Check (cold + warm pass with curl -s -w TTFB/total/size) + /api/cam-proxy SSRF allowlist & INTEL_KV.
2. Live Headless Firefox Browser Performance Audit (cold & warm Navigation/Paint timing: FCP, DCL, loadEvent)
   and Resource Waterfall Audit (zero duplicate /api/* or cam fetches, zero off-tab cams/iframes on Now boot,
   zero demo-data.js loaded on live boot).
3. Live Desktop (all 5 tabs Daylight + Now Dusk) & Mobile (Now Dusk) rendering & screenshot capture.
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


def curl_timed(base, path):
    p = subprocess.run(
        [
            "curl", "-sS", "--max-time", "20", "-D", "-",
            "-w", "\n__METRICS__:%{http_code} %{size_download} %{time_starttransfer} %{time_total}",
            f"{base}{path}",
        ],
        capture_output=True,
    )
    out = p.stdout.decode("utf-8", errors="replace")
    body_and_hdr, metrics = out.rsplit("__METRICS__:", 1) if "__METRICS__:" in out else (out, "ERR 0 0 0")
    parts = metrics.strip().split()
    code, size, ttfb, total = parts[0], int(parts[1]), float(parts[2]), float(parts[3])
    hdrs, _, body = body_and_hdr.partition("\r\n\r\n")
    if not body and "\n\n" in body_and_hdr:
        hdrs, _, body = body_and_hdr.partition("\n\n")
    edge_cache = ""
    ct = ""
    for ln in hdrs.splitlines():
        low = ln.lower()
        if low.startswith("x-edge-cache:"):
            edge_cache = ln.split(":", 1)[1].strip()
        elif low.startswith("content-type:"):
            ct = ln.split(":", 1)[1].strip()
    return {"code": code, "size": size, "ttfb": ttfb, "total": total, "edgeCache": edge_cache, "contentType": ct, "body": body}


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

    print("=== 1. EDGE API LATENCY AUDIT (COLD + WARM) ===")
    endpoints = [
        "/api/resorts",
        "/api/forecast?mode=all",
        "/api/history",
        "/api/drive",
        "/api/intel",
        "/api/cam-proxy?url=https%3A%2F%2Fimages.wsdot.wa.gov%2Fsc%2F090VC05200.jpg",
    ]
    api_metrics = {}
    for ep in endpoints:
        m1 = curl_timed(base, ep)
        m2 = curl_timed(base, ep)
        api_metrics[ep] = {"pass1": m1, "pass2": m2}
        print(
            f"  {ep:<26} pass1={m1['code']} {m1['size']}B ttfb={m1['ttfb']:.3f}s total={m1['total']:.3f}s ({m1['edgeCache'] or '-'}) | "
            f"warm={m2['code']} ttfb={m2['ttfb']:.3f}s total={m2['total']:.3f}s ({m2['edgeCache'] or '-'})"
        )
        assert m1["code"] == "200" and m2["code"] == "200", f"{ep} non-200"
        if ep == "/api/intel":
            d = json.loads(m2["body"])
            assert d.get("kvConfigured") is True, f"INTEL_KV not bound: {d}"
        if ep == "/api/resorts":
            d = json.loads(m2["body"])
            stevens_cams = d.get("cams", {}).get("stevens", [])
            assert any("player.brownrice.com/embed/stevenspasscourtyard" in (c.get("embedUrl") or "") for c in stevens_cams), (
                f"Expected live Brownrice Stevens Courtyard embed, got: {stevens_cams}"
            )
        if ep.startswith("/api/cam-proxy"):
            assert "image/" in m2["contentType"].lower(), f"cam-proxy content-type bad: {m2['contentType']}"
        else:
            # Warm cache target < 1.0s
            assert m2["total"] < 1.0, f"Warm endpoint {ep} exceeded 1.0s budget: {m2['total']:.3f}s"

    bad_cam = curl_timed(base, "/api/cam-proxy?url=https%3A%2F%2Fevil.example.com%2Fx.jpg")
    assert bad_cam["code"] == "403", f"cam-proxy SSRF block failed: {bad_cam['code']}"
    print("  [PASS] /api/cam-proxy allowlist blocked disallowed host with HTTP 403")

    print("\n=== 2. BROWSER NAVIGATION, PAINT TIMING & RESOURCE WATERFALL AUDIT ===")
    mport = find_free_port()
    pdir = tempfile.mkdtemp(prefix="ff-snow-perf-")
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
        client.cmd("WebDriver:NewSession", {"capabilities": {"alwaysMatch": {"pageLoadStrategy": "normal"}}})
        client.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 800})

        def js(code, a=None):
            return client.cmd("WebDriver:ExecuteScript", {"script": code, "args": a or []}).get("value")

        def collect_perf(label):
            for _ in range(40):
                if js("return document.querySelectorAll('#tab-now .glance-row').length >= 3;"):
                    break
                time.sleep(0.2)
            time.sleep(1.0)
            perf = js("""
              const nav = performance.getEntriesByType('navigation')[0] || {};
              const paints = Object.fromEntries(performance.getEntriesByType('paint').map(p => [p.name, Math.round(p.startTime)]));
              const res = performance.getEntriesByType('resource').map(r => ({ name: r.name, type: r.initiatorType, dur: Math.round(r.duration) }));
              const apiUrls = res.filter(r => r.name.includes('/api/') && !r.name.includes('/api/cam-proxy')).map(r => r.name);
              const camUrls = res.filter(r => r.name.includes('cam-proxy') || r.name.includes('images.wsdot')).map(r => r.name);
              const visibleImgCams = document.querySelectorAll('#tab-now img[data-cam-img]').length;
              const iframes = [...document.querySelectorAll('iframe')].map(f => ({ src: f.src, hidden: !f.closest('.tab-panel.active') }));
              const demoLoaded = res.some(r => r.name.includes('demo-data.js'));
              return {
                fcpMs: paints['first-contentful-paint'] ?? null,
                dclMs: Math.round(nav.domContentLoadedEventEnd || 0),
                loadMs: Math.round(nav.loadEventEnd || 0),
                resourceCount: res.length,
                apiCount: apiUrls.length,
                uniqueApiCount: new Set(apiUrls).size,
                camCount: camUrls.length,
                visibleImgCams,
                hiddenIframes: iframes.filter(i => i.hidden).length,
                visibleIframes: iframes.filter(i => !i.hidden).length,
                demoLoaded,
              };
            """)
            print(
                f"  [{label}] FCP={perf['fcpMs']}ms DCL={perf['dclMs']}ms loadEvent={perf['loadMs']}ms | "
                f"resources={perf['resourceCount']} apis={perf['apiCount']} (unique {perf['uniqueApiCount']}) "
                f"cams={perf['camCount']}/{perf['visibleImgCams']} visibleIframes={perf['visibleIframes']} hiddenIframes={perf['hiddenIframes']} demoLoaded={perf['demoLoaded']}"
            )
            return perf

        # Cold load (empty localStorage)
        client.cmd("WebDriver:Navigate", {"url": f"{base}/"})
        cold_perf = collect_perf("COLD")
        assert cold_perf["apiCount"] == cold_perf["uniqueApiCount"], f"Duplicate /api/* fetches on cold load: {cold_perf}"
        assert cold_perf["hiddenIframes"] == 0, f"Hidden off-tab iframes mounted on boot: {cold_perf}"
        assert cold_perf["camCount"] <= cold_perf["visibleImgCams"], f"Off-tab WSDOT image cams fetched on Now boot: {cold_perf}"
        assert cold_perf["demoLoaded"] is False, "demo-data.js should not load on live production"

        # Warm load (navigating via about:blank so localStorage 30m SWR cache + browser cache kick in)
        client.cmd("WebDriver:Navigate", {"url": "about:blank"})
        time.sleep(0.2)
        client.cmd("WebDriver:Navigate", {"url": f"{base}/"})
        warm_perf = collect_perf("WARM")
        assert warm_perf["apiCount"] == warm_perf["uniqueApiCount"], f"Duplicate /api/* fetches on warm load: {warm_perf}"
        assert warm_perf["hiddenIframes"] == 0, f"Hidden off-tab iframes mounted on warm boot: {warm_perf}"
        assert warm_perf["demoLoaded"] is False, "demo-data.js should not load on live warm boot"

        print("\n=== 3. LIVE UI SCREENSHOTS (5 TABS + DUSK + MOBILE) ===")
        js("window.__errors=[];window.addEventListener('error',e=>window.__errors.push(e.message));window.addEventListener('unhandledrejection',e=>window.__errors.push(String(e.reason)));")

        def shot(name):
            b64 = client.cmd("WebDriver:TakeScreenshot", {"full": False}).get("value")
            with open(os.path.join(args.shots_dir, f"{name}.png"), "wb") as f:
                f.write(base64.b64decode(b64))

        for tab in ["now", "cams", "history", "plan", "drive"]:
            js("document.querySelector(`.desktop-nav [data-tab='${arguments[0]}']`)?.click();", [tab])
            deadline = time.time() + 6.0
            info = None
            while time.time() < deadline:
                time.sleep(0.8)
                info = js("return {sw:document.documentElement.scrollWidth,iw:window.innerWidth,tl:document.querySelector('.tab-panel.active')?.innerText?.length||0,e:window.__errors};")
                if info["tl"] > 150:
                    break
            assert info["sw"] <= info["iw"] + 2 and info["tl"] > 150 and len(info["e"]) == 0, f"Live {tab} failed: {info}"
            shot(f"live_desktop_{tab}")
            print(f"  [PASS] Live Desktop [{tab}] ({info['sw']}/{info['iw']}, 0 errors)")

        # Scroll to AI & Reddit Conditions Briefing card on Now tab and capture single-model switcher + Compare(5) views
        js("""
          document.querySelector('.desktop-nav [data-tab="now"]')?.click();
          const card = document.getElementById('intel-card') || Array.from(document.querySelectorAll('#tab-now .card')).find((c) => /AI & Reddit/.test(c.textContent || ''));
          if (card) { card.scrollIntoView({ behavior: 'instant', block: 'start' }); window.scrollBy(0, -16); }
        """)
        time.sleep(0.5)
        shot("live_desktop_ai_briefing")
        print("  [PASS] Live Desktop [AI & Reddit switcher card]")

        has_compare = js("const btn = document.getElementById('btn-toggle-intel-compare'); if (btn) { btn.click(); return true; } return false;")
        if has_compare:
            time.sleep(0.5)
            js("const card = document.getElementById('intel-card'); if (card) { card.scrollIntoView({ behavior: 'instant', block: 'start' }); window.scrollBy(0, -16); }")
            time.sleep(0.3)
            cmp_info = js("return {sw:document.documentElement.scrollWidth,iw:window.innerWidth,cards:document.querySelectorAll('.intel-compare-card').length,e:window.__errors};")
            assert cmp_info["sw"] <= cmp_info["iw"] + 2 and cmp_info["cards"] >= 2 and len(cmp_info["e"]) == 0, f"Compare grid failed: {cmp_info}"
            shot("live_desktop_ai_compare")
            print(f"  [PASS] Live Desktop [AI Compare grid: {cmp_info['cards']} models, 0 overflow]")
            js("document.getElementById('btn-toggle-intel-compare')?.click();")

        js("window.scrollTo(0, 0); document.getElementById('theme-toggle')?.click();")
        time.sleep(0.5)
        shot("live_desktop_now_dusk")
        client.cmd("WebDriver:SetWindowRect", {"width": 390, "height": 844})
        time.sleep(0.5)
        mob = js("return {sw:document.documentElement.scrollWidth,iw:window.innerWidth,e:window.__errors};")
        assert mob["sw"] <= mob["iw"] + 2 and len(mob["e"]) == 0, f"Live mobile failed: {mob}"
        shot("live_mobile_now_dusk")
        print(f"  [PASS] Live Mobile [now dusk] ({mob['sw']}/{mob['iw']}, 0 errors)")

        # Also check AI switcher + compare on mobile Dusk (390x844)
        js("""
          const card = document.getElementById('intel-card');
          if (card) { card.scrollIntoView({ behavior: 'instant', block: 'start' }); window.scrollBy(0, -12); }
        """)
        time.sleep(0.4)
        mob_ai = js("return {sw:document.documentElement.scrollWidth,iw:window.innerWidth,e:window.__errors};")
        assert mob_ai["sw"] <= mob_ai["iw"] + 2 and len(mob_ai["e"]) == 0, f"Live mobile AI failed: {mob_ai}"
        shot("live_mobile_ai_switcher_dusk")
        print(f"  [PASS] Live Mobile [AI switcher dusk] ({mob_ai['sw']}/{mob_ai['iw']}, 0 errors)")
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
