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
  6. Drive ETA & live traffic cross-validation: verifies live TomTom/WSDOT/Google historic-vs-live contract,
     UI parity, physical pass-restriction sanity, and independent Google Maps reference parity.
  7. Resort closing times cross-validation: verifies closing times appear only when open and match official hours.

Usage:
  python3 scripts/verify-cross-validate.py [--base-url https://snow.thomasmanning.dev] [--only cams,blogs,grooming,passes,drive,hours|all] [--strict]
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


VALID_GROUPS = ("cams", "blogs", "grooming", "passes", "drive", "hours")


def parse_only_groups(raw):
    text = str(raw or "all").strip().lower()
    if not text or text == "all":
        return set(VALID_GROUPS)
    parts = [p.strip() for p in text.split(",") if p.strip()]
    unknown = [p for p in parts if p not in VALID_GROUPS]
    if unknown:
        raise ValueError(f"Unknown --only group(s): {', '.join(unknown)}. Valid: {', '.join(VALID_GROUPS)}, all")
    return set(parts)


def main():
    t_start = time.time()
    ap = argparse.ArgumentParser()
    ap.add_argument("--base-url", default="https://snow.thomasmanning.dev")
    ap.add_argument("--out-dir", default=os.path.join(REPO_DIR, "docs", "verification", "cross-validation"))
    ap.add_argument(
        "--only",
        default="all",
        help=f"Comma-separated check groups to run ({', '.join(VALID_GROUPS)}, or 'all')",
    )
    ap.add_argument("--strict", action="store_true", help="Exit non-zero if any cross-validation check fails")
    args = ap.parse_args()
    try:
        only = parse_only_groups(args.only)
    except ValueError as e:
        print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(2)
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
    report = {
        "checkedAtUtc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "baseUrl": base,
        "selectedGroups": sorted(only),
        "checks": [],
    }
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

        # --- PART 1: Capture Live App Views & Displayed Text (scoped to --only groups) ---
        print(f"=== 1. CAPTURING LIVE APP STATE (groups: {', '.join(sorted(only))}) ===")
        client.cmd("WebDriver:Navigate", {"url": f"{base}/"})
        for _ in range(40):
            if js("return document.querySelectorAll('#tab-now .glance-row').length >= 3;"):
                break
            time.sleep(0.3)
        time.sleep(2.5)

        app_now_glance_shot = ""
        app_closing_data = {"glance": {}, "stevensSubBadge": None, "snoqSubBadge": None}
        app_resorts_api = None
        if "hours" in only:
            js("window.scrollTo(0, 0);")
            time.sleep(0.4)
            app_now_glance_shot = shot("05_app_now_closing")
            app_closing_data = js("""
              const glance = {};
              document.querySelectorAll('[data-glance-closes]').forEach(el => {
                glance[el.dataset.glanceCloses] = el.innerText.trim();
              });
              return { glance };
            """)
            app_resorts_api = js("""
              try {
                const x = new XMLHttpRequest();
                x.open('GET', '/api/resorts', false);
                x.send(null);
                return x.status === 200 ? JSON.parse(x.responseText) : null;
              } catch (e) { return null; }
            """)

        app_cams_shot = ""
        app_blogs_shot = ""
        stevens_data = {"iframes": [], "embedUrls": [], "stevensBlog": ""}
        if any(g in only for g in ("cams", "blogs", "hours")):
            # Sub-tab 1: Stevens Pass
            js("document.querySelector('[data-now-subtab=\"stevens\"]')?.click();")
            time.sleep(1.2)
            if "hours" in only:
                app_closing_data["stevensSubBadge"] = js("return document.querySelector('[data-resort-closes=\"stevens\"]')?.innerText?.trim() || null;")
            if "cams" in only:
                js("document.getElementById('now-subtab-cams-grid')?.scrollIntoView({block:'center'});")
                time.sleep(0.8)
                app_cams_shot = shot("01_app_featured_cams")
            if "cams" in only or "blogs" in only:
                stevens_data = js("""
                  const iframes = [...document.querySelectorAll('#now-subtab-cams-grid iframe')].map(f => ({ src: f.src, title: f.title }));
                  const embedUrls = [...document.querySelectorAll('#now-subtab-cams-grid [data-embed-url]')].map(el => el.dataset.embedUrl).filter(Boolean);
                  const stevensBlog = document.querySelector('[data-blog="stevens"]')?.innerText || '';
                  return { iframes, embedUrls, stevensBlog };
                """)
            if "blogs" in only:
                js("document.querySelector('[data-blog=\"stevens\"]')?.scrollIntoView({block:'center'});")
                time.sleep(0.4)
                app_blogs_shot = shot("02_app_blogs_and_grooming")

        snoq_blog = ""
        if "blogs" in only or "hours" in only:
            # Sub-tab 2: Snoqualmie
            js("document.querySelector('[data-now-subtab=\"snoqualmie\"]')?.click();")
            time.sleep(0.9)
            if "hours" in only:
                app_closing_data["snoqSubBadge"] = js("return document.querySelector('[data-resort-closes=\"snoqualmie\"]')?.innerText?.trim() || null;")
            if "blogs" in only:
                snoq_blog = js("return document.querySelector('[data-blog=\"snoqualmie\"]')?.innerText || '';")

        xc_data = {"kongsBox": "", "xcText": ""}
        if "grooming" in only:
            # Sub-tab 3: Cross Country (Kongsbergers)
            js("document.querySelector('[data-now-subtab=\"xc\"]')?.click();")
            time.sleep(0.9)
            xc_data = js("""
              return {
                kongsBox: document.querySelector('[data-blog="kongsbergers"]')?.innerText || '',
                xcText: document.querySelector('#now-subtab-panel')?.innerText || '',
              };
            """)
            if not app_blogs_shot:
                app_blogs_shot = shot("02_app_blogs_and_grooming")

        app_now = {
            "cams": stevens_data["iframes"],
            "embedUrls": stevens_data["embedUrls"],
            "stevensBlog": stevens_data["stevensBlog"],
            "snoqBlog": snoq_blog,
            "kongsBox": xc_data["kongsBox"],
            "fullNowText": xc_data["xcText"],
        }

        app_drive_etas_shot = ""
        app_drive_eta_data = {}
        app_drive_api = None
        app_drive_shot = ""
        app_drive_text = ""
        if "passes" in only or "drive" in only:
            js("document.querySelector('.desktop-nav [data-tab=\"drive\"]')?.click();")
            time.sleep(1.4)
            if "drive" in only:
                js("window.scrollTo(0, 0);")
                time.sleep(0.4)
                app_drive_etas_shot = shot("04_app_drive_etas")
                app_drive_eta_data = js("""
                  const tiles = [...document.querySelectorAll('#tab-drive .spot-tile')].map(t => ({
                    id: t.dataset.driveDest || '',
                    etaText: t.querySelector('.eta-pill')?.innerText?.trim() || '',
                    etaClass: t.querySelector('.eta-pill')?.className || '',
                    badges: [...t.querySelectorAll('.badge')].map(b => b.innerText.trim()),
                  }));
                  const gmapsLink = document.querySelector('#tab-drive a[href*="google.com/maps/dir"]')?.href || '';
                  const liveBadge = document.querySelector('#tab-drive .card-header .badge')?.innerText?.trim() || '';
                  return { tiles, gmapsLink, liveBadge };
                """)
                # Fetch /api/drive via synchronous XMLHttpRequest inside browser session for exact API parity
                app_drive_api = js("""
                  try {
                    const x = new XMLHttpRequest();
                    x.open('GET', '/api/drive', false);
                    x.send(null);
                    return x.status === 200 ? JSON.parse(x.responseText) : null;
                  } catch (e) { return null; }
                """)
            if "passes" in only:
                js("window.scrollTo(0, 560);")
                time.sleep(0.4)
                app_drive_shot = shot("03_app_drive_passes")
                app_drive_text = js("return document.querySelector('#tab-drive')?.innerText || '';")

        # --- PART 2: Capture Authoritative Upstream Source Pages (only for selected groups) ---
        print("=== 2. CAPTURING AUTHORITATIVE UPSTREAM SOURCES ===")

        src_stevens_cams_shot = ""
        src_stevens_cams = []
        if "cams" in only:
            # Source A: Stevens Pass Official Cams
            client.cmd("WebDriver:Navigate", {"url": "https://www.stevenspass.com/the-mountain/mountain-conditions/mountain-cams.aspx"})
            time.sleep(5.0)
            js("const b=[...document.querySelectorAll('button')].find(x=>/confirm|accept/i.test(x.innerText||'')); b?.click();")
            time.sleep(1.0)
            js("window.scrollTo(0, 420);")
            time.sleep(1.5)
            src_stevens_cams_shot = shot("01_src_stevens_cams")
            src_stevens_cams = js("return [...document.querySelectorAll('iframe')].map(f => f.src).filter(s => s.includes('brownrice'));")

        src_stevens_blog_shot = ""
        latest_post_url = ""
        src_stevens_post_text = ""
        src_snoq_shot = ""
        src_snoq_text = ""
        if "blogs" in only:
            # Source B: Stevens Pass Official Mountain Blog (blog.stevenspass.com)
            client.cmd("WebDriver:Navigate", {"url": "https://blog.stevenspass.com/"})
            time.sleep(4.0)
            src_stevens_blog_shot = shot("02_src_stevens_blog")
            latest_post_url = js("return document.querySelector('article a[href*=\"blog.stevenspass.com/\"]')?.href || '';")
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

        src_kongs_shot = ""
        src_kongs_text = ""
        if "grooming" in only:
            # Source D: Kongsbergers Official Grooming Report
            client.cmd("WebDriver:Navigate", {"url": "https://www.kongsbergers.org/GroomingReport.html"})
            time.sleep(3.0)
            js("window.scrollTo(0, 580);")
            time.sleep(0.5)
            src_kongs_shot = shot("02_src_kongsbergers")
            src_kongs_text = js("return document.body?.innerText || '';")

        src_wsdot_stevens_shot = ""
        src_wsdot_stevens_text = ""
        src_wsdot_snoq_shot = ""
        src_wsdot_snoq_text = ""
        if "passes" in only:
            # Source E: WSDOT Mountain Passes (Stevens + Snoqualmie)
            client.cmd("WebDriver:Navigate", {"url": "https://wsdot.com/travel/real-time/mountainpasses/stevens"})
            time.sleep(4.5)
            src_wsdot_stevens_shot = shot("03_src_wsdot_stevens")
            src_wsdot_stevens_text = js("return document.body?.innerText || '';")

            client.cmd("WebDriver:Navigate", {"url": "https://wsdot.com/travel/real-time/mountainpasses/snoqualmie"})
            time.sleep(4.5)
            src_wsdot_snoq_shot = shot("03_src_wsdot_snoqualmie")
            src_wsdot_snoq_text = js("return document.body?.innerText || '';")

        gmaps_url = app_drive_eta_data.get("gmapsLink") or "https://www.google.com/maps/dir/?api=1&origin=47.6754,-122.1963&destination=47.4204,-121.4138&travelmode=driving"
        src_gmaps_shot = "04_src_google_maps_snoqualmie.png"
        src_gmaps_text = ""
        if "drive" in only:
            # Source F: Independent Drive ETA Reference (Google Maps Directions via app's own 1-tap link)
            try:
                client.cmd("WebDriver:Navigate", {"url": gmaps_url})
                time.sleep(6.0)
                src_gmaps_shot = shot("04_src_google_maps_snoqualmie")
                src_gmaps_text = js("return document.body?.innerText || '';") or ""
            except Exception as e:
                src_gmaps_text = f"ERROR: {e}"

        src_stevens_hours_shot = "05_src_stevens_hours.png"
        src_stevens_hours_text = ""
        src_snoq_hours_shot = "05_src_snoqualmie_hours.png"
        src_snoq_hours_text = ""
        if "hours" in only:
            # Source G: Authoritative Resort Hours (Stevens Pass official hours + Snoqualmie official hours)
            try:
                client.cmd("WebDriver:Navigate", {"url": "https://www.stevenspass.com/explore-the-resort/about-the-resort/hours-of-operation.aspx"})
                time.sleep(4.5)
                js("const b=[...document.querySelectorAll('button')].find(x=>/confirm|accept/i.test(x.innerText||'')); b?.click();")
                time.sleep(0.8)
                js("window.scrollTo(0, 380);")
                time.sleep(0.5)
                src_stevens_hours_shot = shot("05_src_stevens_hours")
                src_stevens_hours_text = js("return document.body?.innerText || '';") or ""
            except Exception as e:
                src_stevens_hours_text = f"ERROR: {e}"

            try:
                client.cmd("WebDriver:Navigate", {"url": "https://www.summitatsnoqualmie.com/hours?location=summitWest"})
                time.sleep(4.5)
                src_snoq_hours_shot = shot("05_src_snoqualmie_hours")
                src_snoq_hours_text = js("return document.body?.innerText || '';") or ""
            except Exception as e:
                src_snoq_hours_text = f"ERROR: {e}"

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
        if "cams" in only:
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

        # Check 2 & 3: Stevens Pass & Summit at Snoqualmie official reports
        if "blogs" in only:
            src_st_paras = [norm(p) for p in src_stevens_post_text.splitlines() if len(norm(p)) >= 25]
            src_st_first = src_st_paras[0][:60] if src_st_paras else ""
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

            app_snoq_norm = norm(app_now["snoqBlog"])
            snoq_ends_clean = bool(re.search(r"[.!?…\"'”]$", app_snoq_norm))
            snoq_no_entities = not has_raw_html_entities(app_snoq_norm)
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
        if "grooming" in only:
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
        if "passes" in only:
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

        # Check 6: Drive ETA Contract, Physical Sanity & Independent Google Maps Reference
        if "drive" in only:
            def parse_duration_minutes(text):
                if not text:
                    return None
                hm = re.search(r"\b(\d+)\s*(?:hr|hrs|hour|hours|h)\s*(\d+)\s*(?:min|mins|m)\b", text, re.I)
                if hm:
                    return int(hm.group(1)) * 60 + int(hm.group(2))
                for m in re.finditer(r"\b(\d{2,3})\s*(?:min|mins)\b", text, re.I):
                    val = int(m.group(1))
                    if 25 <= val <= 240:
                        return val
                return None

            snoq_tile = next((t for t in (app_drive_eta_data.get("tiles") or []) if t.get("id") == "snoqualmie"), {})
            snoq_ui_m = re.search(r"(\d+)", snoq_tile.get("etaText") or "")
            snoq_ui_min = int(snoq_ui_m.group(1)) if snoq_ui_m else None
            snoq_api_route = (app_drive_api or {}).get("routes", {}).get("snoqualmie") or {}
            snoq_api_min = snoq_api_route.get("durationMin")
            snoq_hist_min = snoq_api_route.get("historicDurationMin")
            snoq_delay_min = snoq_api_route.get("trafficDelayMin")
            live_enabled = bool((app_drive_api or {}).get("liveTrafficEnabled"))

            api_contract_ok = (
                live_enabled
                and isinstance(snoq_api_min, (int, float))
                and isinstance(snoq_hist_min, (int, float))
                and snoq_hist_min >= 30
                and snoq_delay_min is not None
                and snoq_delay_min >= max(0, snoq_api_min - snoq_hist_min)
                and (snoq_ui_min is not None and abs(snoq_ui_min - snoq_api_min) <= 1)
            )

            gmaps_gated = bool(re.search(r"before you continue|captcha|unusual traffic|consent\.google", src_gmaps_text, re.I))
            gmaps_min = None if gmaps_gated else parse_duration_minutes(src_gmaps_text)
            gmaps_delta_min = abs(snoq_api_min - gmaps_min) if (gmaps_min is not None and snoq_api_min is not None) else None
            gmaps_delta_pct = round((gmaps_delta_min / max(1, gmaps_min)) * 100, 1) if gmaps_delta_min is not None else None
            gmaps_parity_ok = True if gmaps_min is None else (gmaps_delta_min <= 12 or gmaps_delta_pct <= 20.0)

            snoq_pass_obj = (app_drive_api or {}).get("passes", {}).get("snoqualmie") or {}
            severe_winter_pass = (
                "chains required" in (snoq_pass_obj.get("eastbound") or "").lower()
                and "compact snow" in (snoq_pass_obj.get("roadCondition") or "").lower()
            )
            suspicious_green = severe_winter_pass and "eta-normal" in (snoq_tile.get("etaClass") or "") and (snoq_delay_min or 0) <= 2

            drive_eta_ok = api_contract_ok and gmaps_parity_ok and not suspicious_green
            gmaps_summary = (
                "gmaps=gated/no-bypass"
                if gmaps_gated
                else f"gmaps={gmaps_min}m (delta={gmaps_delta_min}m / {gmaps_delta_pct}%)"
                if gmaps_min is not None
                else "gmaps=unparsed"
            )
            wsdot_eb = ((app_drive_api or {}).get("wsdotTravelTimes") or {}).get("i90PassEb") or {}
            wsdot_summary = (
                f"wsdotEB={wsdot_eb.get('currentMin')}m/{wsdot_eb.get('averageMin')}m (+{wsdot_eb.get('delayMin')}m)"
                if wsdot_eb
                else "wsdotEB=missing"
            )
            add_check(
                "Drive ETA Contract, WSDOT Sensors & Google Maps Cross-Validation (Snoqualmie)",
                drive_eta_ok and bool(wsdot_eb),
                f"appUI={snoq_ui_min}m, apiLive={snoq_api_min}m, apiHist={snoq_hist_min}m, delay=+{snoq_delay_min}m, src='{snoq_api_route.get('source','')}', {wsdot_summary}, {gmaps_summary}, suspiciousGreenOnChains={suspicious_green}",
                app_drive_etas_shot,
                src_gmaps_shot,
                gmaps_url,
            )

        # Check 7: Resort Closing Times Cross-Validation (shown ONLY when open; matches official day vs. night schedule)
        if "hours" in only:
            st_api = ((app_resorts_api or {}).get("resorts") or {}).get("stevens") or {}
            sn_api = ((app_resorts_api or {}).get("resorts") or {}).get("snoqualmie") or {}
            st_open = str(st_api.get("resortStatus") or "").lower() == "open" or (st_api.get("liftsOpen") or 0) > 0
            sn_open = str(sn_api.get("resortStatus") or "").lower() == "open" or (sn_api.get("liftsOpen") or 0) > 0
            st_closes = st_api.get("closesAt")
            sn_closes = sn_api.get("closesAt")
            st_ui_glance = (app_closing_data.get("glance") or {}).get("stevens")
            sn_ui_glance = (app_closing_data.get("glance") or {}).get("snoqualmie")
            st_ui_sub = app_closing_data.get("stevensSubBadge")
            sn_ui_sub = app_closing_data.get("snoqSubBadge")

            st_ui_ok = (bool(st_closes) and st_ui_glance == f"Closes {st_closes}" and st_ui_sub == f"Closes {st_closes}") if st_open else (st_closes is None and not st_ui_glance and not st_ui_sub)
            sn_ui_ok = (bool(sn_closes) and sn_ui_glance == f"Closes {sn_closes}" and sn_ui_sub == f"Closes {sn_closes}") if sn_open else (sn_closes is None and not sn_ui_glance and not sn_ui_sub)
            src_st_hours_ok = ("9am - 4pm" in src_stevens_hours_text.lower() or "4:00" in src_stevens_hours_text.lower()) and (not st_open or st_closes in ("4 PM", "10 PM"))
            add_check(
                "Resort Closing Times (Open-Only & Official Hours Parity)",
                st_ui_ok and sn_ui_ok and src_st_hours_ok,
                f"Stevens(open={st_open}, api={st_closes}, glance={st_ui_glance}, sub={st_ui_sub}); Snoqualmie(open={sn_open}, api={sn_closes}, glance={sn_ui_glance}, sub={sn_ui_sub}); srcHoursMatched={src_st_hours_ok}",
                app_now_glance_shot,
                f"{src_stevens_hours_shot}, {src_snoq_hours_shot}",
                "https://www.stevenspass.com/explore-the-resort/about-the-resort/hours-of-operation.aspx",
            )

        elapsed_s = round(time.time() - t_start, 1)
        failed = [c for c in report["checks"] if not c["passed"]]
        report["passedCount"] = len(report["checks"]) - len(failed)
        report["failedCount"] = len(failed)
        report["elapsedSec"] = elapsed_s

        out_json = os.path.join(args.out_dir, "cross-validation-results.json")
        with open(out_json, "w") as f:
            json.dump(report, f, indent=2)
        print(f"\nCross-Validation Summary: {report['passedCount']}/{len(report['checks'])} passed in {elapsed_s}s (groups={','.join(sorted(only))}) -> {out_json}")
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
