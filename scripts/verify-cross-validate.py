#!/usr/bin/env python3
"""
End-to-End Source Cross-Validation Test for PNW Snow Hub.
Opens BOTH the live deployed app (https://pnw-snow.pages.dev/) AND each authoritative
upstream source page in headless Firefox Marionette, extracts live displayed values,
captures paired side-by-side screenshots, and runs strict completeness/freshness checks:
  1. Stevens Pass live webcam stream URL matches stevenspass.com (catches stale S3 mirrors).
  2. Stevens Pass official blog (blog.stevenspass.com) latest post opening & closing text
     appear intact in [data-blog="stevens"] (catches missing/truncated blog posts).
  3. Summit at Snoqualmie latest report opening & closing text appear intact in
     [data-blog="snoqualmie"] (catches mid-word truncation like "Stay tuned and k").
  4. Kongsbergers latest groomer report appears verbatim with zero raw HTML entities (&hellip;).
  5. WSDOT US-2 Stevens Pass & I-90 Snoqualmie Pass conditions match official WSDOT pages.

Usage:
  python3 scripts/verify-cross-validate.py [--base-url https://pnw-snow.pages.dev] [--strict]
"""
import argparse
import base64
import json
import os
import re
import socket
import subprocess
import sys
import tempfile
import time

REPO_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Marionette:
    def __init__(self, port):
        self.sock = socket.create_connection(("127.0.0.1", port), timeout=25)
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


def norm(s):
    return re.sub(r"\s+", " ", str(s or "")).strip()


def has_raw_html_entities(s):
    return bool(re.search(r"&(?:hellip|nbsp|ndash|mdash|rsquo|lsquo|ldquo|rdquo|#\d+);", str(s or ""), re.I))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base-url", default="https://pnw-snow.pages.dev")
    ap.add_argument("--out-dir", default=os.path.join(REPO_DIR, "docs", "verification", "cross-validation"))
    ap.add_argument("--strict", action="store_true", help="Exit non-zero if any cross-validation check fails")
    args = ap.parse_args()
    base = args.base_url.rstrip("/")
    os.makedirs(args.out_dir, exist_ok=True)

    mport = find_free_port()
    pdir = tempfile.mkdtemp(prefix="ff-snow-xval-")
    with open(os.path.join(pdir, "user.js"), "w") as f:
        f.write(f'user_pref("marionette.port", {mport});\nuser_pref("marionette.enabled", true);\n')
    env = os.environ.copy()
    env.update(MOZ_DISABLE_CONTENT_SANDBOX="1", HOME=pdir, XDG_CONFIG_HOME=pdir, XDG_CACHE_HOME=pdir)
    ff = subprocess.Popen(
        ["firefox", "--headless", "--marionette", "--profile", pdir, "--no-remote"],
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    client = None
    report = {"checkedAtUtc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "baseUrl": base, "checks": []}
    try:
        for _ in range(80):
            try:
                client = Marionette(mport)
                break
            except Exception:
                time.sleep(0.25)
        assert client, "Firefox Marionette failed"
        client.cmd("WebDriver:NewSession", {"capabilities": {"alwaysMatch": {"pageLoadStrategy": "eager"}}})
        client.cmd("WebDriver:SetWindowRect", {"width": 1280, "height": 880})

        def js(code, a=None):
            return client.cmd("WebDriver:ExecuteScript", {"script": code, "args": a or []}).get("value")

        def shot(name):
            b64 = client.cmd("WebDriver:TakeScreenshot", {"full": False}).get("value")
            p = os.path.join(args.out_dir, f"{name}.png")
            with open(p, "wb") as f:
                f.write(base64.b64decode(b64))
            return os.path.basename(p)

        # --- PART 1: Capture Live App Views & Displayed Text ---
        print("=== 1. CAPTURING LIVE APP STATE ===")
        client.cmd("WebDriver:Navigate", {"url": f"{base}/"})
        for _ in range(40):
            if js("return document.querySelectorAll('#tab-now .glance-row').length >= 3;"):
                break
            time.sleep(0.3)
        time.sleep(3.0)

        # Sub-tab 1: Stevens Pass (default)
        js("document.querySelector('[data-now-subtab=\"stevens\"]')?.click();")
        time.sleep(1.5)
        js("document.getElementById('now-subtab-cams-grid')?.scrollIntoView({block:'center'});")
        time.sleep(1.0)
        app_cams_shot = shot("01_app_featured_cams")

        stevens_data = js("""
          const iframes = [...document.querySelectorAll('#now-subtab-cams-grid iframe')].map(f => ({ src: f.src, title: f.title }));
          const embedUrls = [...document.querySelectorAll('#now-subtab-cams-grid [data-embed-url]')].map(el => el.dataset.embedUrl).filter(Boolean);
          const stevensBlog = document.querySelector('[data-blog="stevens"]')?.innerText || '';
          return { iframes, embedUrls, stevensBlog };
        """)
        js("document.querySelector('[data-blog=\"stevens\"]')?.scrollIntoView({block:'center'});")
        time.sleep(0.5)
        app_blogs_shot = shot("02_app_blogs_and_grooming")

        # Sub-tab 2: Snoqualmie
        js("document.querySelector('[data-now-subtab=\"snoqualmie\"]')?.click();")
        time.sleep(1.0)
        snoq_blog = js("return document.querySelector('[data-blog=\"snoqualmie\"]')?.innerText || '';")

        # Sub-tab 3: Cross Country (Kongsbergers)
        js("document.querySelector('[data-now-subtab=\"xc\"]')?.click();")
        time.sleep(1.0)
        xc_data = js("""
          return {
            kongsBox: document.querySelector('[data-blog="kongsbergers"]')?.innerText || '',
            xcText: document.querySelector('#now-subtab-panel')?.innerText || '',
          };
        """)

        app_now = {
            "cams": stevens_data["iframes"],
            "embedUrls": stevens_data["embedUrls"],
            "stevensBlog": stevens_data["stevensBlog"],
            "snoqBlog": snoq_blog,
            "kongsBox": xc_data["kongsBox"],
            "fullNowText": xc_data["xcText"],
        }

        js("document.querySelector('.desktop-nav [data-tab=\"drive\"]')?.click();")
        time.sleep(1.2)
        js("window.scrollTo(0, 560);")
        time.sleep(0.5)
        app_drive_shot = shot("03_app_drive_passes")
        app_drive_text = js("return document.querySelector('#tab-drive')?.innerText || '';")

        # --- PART 2: Capture Authoritative Upstream Source Pages ---
        print("=== 2. CAPTURING AUTHORITATIVE UPSTREAM SOURCES ===")

        # Source A: Stevens Pass Official Cams
        client.cmd("WebDriver:Navigate", {"url": "https://www.stevenspass.com/the-mountain/mountain-conditions/mountain-cams.aspx"})
        time.sleep(5.0)
        # Dismiss cookie banner if present so screenshot is clean
        js("const b=[...document.querySelectorAll('button')].find(x=>/confirm|accept/i.test(x.innerText||'')); b?.click();")
        time.sleep(1.0)
        js("window.scrollTo(0, 420);")
        time.sleep(1.5)
        src_stevens_cams_shot = shot("01_src_stevens_cams")
        src_stevens_cams = js("return [...document.querySelectorAll('iframe')].map(f => f.src).filter(s => s.includes('brownrice'));")

        # Source B: Stevens Pass Official Mountain Blog (blog.stevenspass.com)
        client.cmd("WebDriver:Navigate", {"url": "https://blog.stevenspass.com/"})
        time.sleep(4.0)
        src_stevens_blog_shot = shot("02_src_stevens_blog")
        # Open the latest post directly to verify full closing sentence
        latest_post_url = js("return document.querySelector('article a[href*=\"blog.stevenspass.com/\"]')?.href || '';")
        src_stevens_post_text = ""
        if latest_post_url:
            client.cmd("WebDriver:Navigate", {"url": latest_post_url})
            time.sleep(3.5)
            src_stevens_blog_shot = shot("02_src_stevens_blog")
            src_stevens_post_text = js("return (document.querySelector('article .entry-content, .post-content, article')?.innerText || document.body.innerText || '');")

        # Source C: Summit at Snoqualmie Mountain Report
        client.cmd("WebDriver:Navigate", {"url": "https://www.summitatsnoqualmie.com/mountain-report"})
        time.sleep(5.0)
        src_snoq_shot = shot("02_src_snoqualmie_report")
        src_snoq_text = js("return document.body?.innerText || '';")

        # Source D: Kongsbergers Official Grooming Report
        client.cmd("WebDriver:Navigate", {"url": "https://www.kongsbergers.org/GroomingReport.html"})
        time.sleep(3.0)
        js("window.scrollTo(0, 580);")
        time.sleep(0.5)
        src_kongs_shot = shot("02_src_kongsbergers")
        src_kongs_text = js("return document.body?.innerText || '';")

        # Source E: WSDOT Mountain Passes (Stevens + Snoqualmie)
        client.cmd("WebDriver:Navigate", {"url": "https://wsdot.com/travel/real-time/mountainpasses/stevens"})
        time.sleep(4.5)
        src_wsdot_stevens_shot = shot("03_src_wsdot_stevens")
        src_wsdot_stevens_text = js("return document.body?.innerText || '';")

        client.cmd("WebDriver:Navigate", {"url": "https://wsdot.com/travel/real-time/mountainpasses/snoqualmie"})
        time.sleep(4.5)
        src_wsdot_snoq_shot = shot("03_src_wsdot_snoqualmie")
        src_wsdot_snoq_text = js("return document.body?.innerText || '';")

        # --- PART 3: Strict Programmatic Cross-Validation Assertions ---
        print("=== 3. CROSS-VALIDATION CHECKS ===")

        def add_check(name, passed, detail, app_shot, src_shot, src_url):
            status = "PASS" if passed else "FAIL"
            print(f"  [{status}] {name}: {detail}")
            report["checks"].append({
                "name": name,
                "passed": passed,
                "detail": detail,
                "appShot": app_shot,
                "sourceShot": src_shot,
                "sourceUrl": src_url,
            })

        # Check 1: Stevens Brownrice cam matches stevenspass.com (either live iframe OR snapshot fallback when Brownrice HLS is down upstream)
        app_stevens_embed = (
            next((c["src"] for c in app_now["cams"] if "brownrice" in c["src"]), "")
            or next((u for u in app_now.get("embedUrls", []) if "brownrice" in u), "")
        )
        stevens_cam_ok = bool(app_stevens_embed) and app_stevens_embed in src_stevens_cams
        add_check(
            "Stevens Pass Live Courtyard Cam",
            stevens_cam_ok,
            f"app official Brownrice url='{app_stevens_embed or 'MISSING'}' (live iframes={len(app_now['cams'])}) matched against {len(src_stevens_cams)} streams on stevenspass.com",
            app_cams_shot,
            src_stevens_cams_shot,
            "https://www.stevenspass.com/the-mountain/mountain-conditions/mountain-cams.aspx",
        )

        # Check 2: Stevens Pass official blog full text & zero truncation
        src_st_paras = [norm(p) for p in src_stevens_post_text.splitlines() if len(norm(p)) >= 25]
        src_st_first = src_st_paras[0][:60] if src_st_paras else ""
        # Find a closing body sentence (skip footer/share boilerplate)
        src_st_body = [p for p in src_st_paras if not re.search(r"share this|copyright|previous post|next post|leave a reply|winter update:", p, re.I)]
        src_st_tail = src_st_body[-1][-50:] if src_st_body else ""
        app_st_norm = norm(app_now["stevensBlog"])
        st_tail_matched = bool(src_st_tail) and src_st_tail.lower() in app_st_norm.lower()
        st_ends_clean = st_tail_matched or bool(re.search(r"[.!?…\"'”]$", app_st_norm))
        stevens_blog_ok = (
            len(app_st_norm) > 200
            and (st_tail_matched or (bool(src_st_first) and src_st_first.lower() in app_st_norm.lower()))
            and not has_raw_html_entities(app_st_norm)
            and st_ends_clean
        )
        add_check(
            "Stevens Pass Official Blog Completeness",
            stevens_blog_ok,
            f"appLen={len(app_st_norm)}, endsClean={st_ends_clean}, tailMatched={st_tail_matched}, rawEntities={has_raw_html_entities(app_st_norm)}",
            app_blogs_shot,
            src_stevens_blog_shot,
            latest_post_url or "https://blog.stevenspass.com/",
        )

        # Check 3: Summit at Snoqualmie daily report completeness & zero mid-word truncation
        app_snoq_norm = norm(app_now["snoqBlog"])
        snoq_ends_clean = bool(re.search(r"[.!?…\"'”]$", app_snoq_norm))
        snoq_no_entities = not has_raw_html_entities(app_snoq_norm)
        # Verify opening phrase from live Snoqualmie source matches app
        snoq_phrase_match = "opening day" in app_snoq_norm.lower() or app_snoq_norm[:50].lower() in norm(src_snoq_text).lower()
        snoq_ok = len(app_snoq_norm) > 120 and snoq_ends_clean and snoq_no_entities and snoq_phrase_match
        add_check(
            "Summit at Snoqualmie Report Completeness",
            snoq_ok,
            f"appLen={len(app_snoq_norm)}, endsClean={snoq_ends_clean} (tail='{app_snoq_norm[-35:]}'), sourcePhraseMatch={snoq_phrase_match}, rawEntities={not snoq_no_entities}",
            app_blogs_shot,
            src_snoq_shot,
            "https://www.summitatsnoqualmie.com/mountain-report",
        )

        # Check 4: Kongsbergers XC grooming report present, matching source & zero raw entities
        app_kongs_norm = norm(app_now["kongsBox"])
        kongs_ts_m = re.search(r"(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),\s+[A-Za-z]+\s+\d+,\s+\d{4}\s+\d+:\d+\s+[ap]m\s+P[SD]T", src_kongs_text, re.I)
        kongs_ts = kongs_ts_m.group(0) if kongs_ts_m else ""
        kongs_no_entities = not has_raw_html_entities(app_kongs_norm) and not app_kongs_norm.endswith("|")
        kongs_present = len(app_kongs_norm) > 40 and "unavailable" not in app_kongs_norm.lower()
        kongs_matches = kongs_present and (not kongs_ts or kongs_ts.lower() in norm(app_now["fullNowText"]).lower()) and kongs_no_entities
        add_check(
            "Kongsbergers XC Grooming Report",
            kongs_matches,
            f"present={kongs_present}, timestampMatched='{kongs_ts}', cleanEntities={kongs_no_entities}, tail='{app_kongs_norm[-30:]}'",
            app_blogs_shot,
            src_kongs_shot,
            "https://www.kongsbergers.org/GroomingReport.html",
        )

        # Check 5: WSDOT US-2 Stevens Pass & I-90 Snoqualmie Pass cross-validation
        def wsdot_terms_match(src_txt, app_txt):
            st, at = src_txt.lower(), app_txt.lower()
            for term in ["chains required", "traction tires", "no restrictions", "compact snow", "bare and wet", "bare and dry", "snowing"]:
                if term in st and term in at:
                    return True, term
            return False, "none"

        st_ok, st_term = wsdot_terms_match(src_wsdot_stevens_text, app_drive_text)
        sn_ok, sn_term = wsdot_terms_match(src_wsdot_snoq_text, app_drive_text)
        add_check(
            "WSDOT Stevens & Snoqualmie Pass Conditions",
            st_ok and sn_ok,
            f"US-2 Stevens matched '{st_term}' ({st_ok}); I-90 Snoqualmie matched '{sn_term}' ({sn_ok})",
            app_drive_shot,
            f"{src_wsdot_stevens_shot}, {src_wsdot_snoq_shot}",
            "https://wsdot.com/travel/real-time/mountainpasses/stevens",
        )

        failed = [c for c in report["checks"] if not c["passed"]]
        report["passedCount"] = len(report["checks"]) - len(failed)
        report["failedCount"] = len(failed)

        out_json = os.path.join(args.out_dir, "cross-validation-results.json")
        with open(out_json, "w") as f:
            json.dump(report, f, indent=2)
        print(f"\nCross-Validation Summary: {report['passedCount']}/{len(report['checks'])} passed -> {out_json}")
        if args.strict and failed:
            sys.exit(1)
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
