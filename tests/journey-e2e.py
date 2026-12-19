#!/usr/bin/env python3
"""Real Playwright Chromium E2E QA suite for Pace to IELTS Phase 1 (P01-P16).
Verifies all 8 viewports, account isolation, mastery labels, GT vs Academic track fidelity,
private tier preview gating, zero 'SAR 0' in student DOM, and all 4 interactive skills.
"""
import argparse, http.server, socketserver, threading, os, sys
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))

class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)
    def log_message(self, format, *args):
        pass

def find_chrome():
    for cand in ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"]:
        if os.path.exists(cand):
            return cand
    return None

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--shots-dir", default="/workspace/pti-journey-qa/shots")
    args = ap.parse_args()
    os.makedirs(args.shots_dir, exist_ok=True)

    httpd = socketserver.TCPServer(("127.0.0.1", 0), QuietHandler)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    BASE = f"http://127.0.0.1:{port}"

    results = []
    def check(name, cond, detail=""):
        results.append((name, bool(cond), detail))
        print(f"[{'PASS' if cond else 'FAIL'}] {name}" + (f" — {detail}" if detail else ""))
        if not cond:
            raise AssertionError(f"Failed: {name} ({detail})")

    chrome = find_chrome()
    launch_kw = {"headless": True, "args": ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"]}
    if chrome:
        launch_kw["executable_path"] = chrome

    with sync_playwright() as p:
        browser = p.chromium.launch(**launch_kw)

        # 1. All 8 viewports: zero horizontal overflow, primary CTA visible, zero console/page errors
        for w in [320, 375, 390, 430, 768, 1024, 1440, 1920]:
            h = 844 if w <= 430 else 900
            ctx = browser.new_context(viewport={"width": w, "height": h})
            page = ctx.new_page()
            console_errs, page_errs = [], []
            page.on("console", lambda m: console_errs.append(m.text) if m.type == "error" and "gstatic" not in m.text and "firebase" not in m.text and "googleapis" not in m.text else None)
            page.on("pageerror", lambda e: page_errs.append(str(e)))
            page.goto(f"{BASE}/journey.html", wait_until="domcontentloaded")
            page.wait_for_selector("button[data-act='start']")
            overflow = page.evaluate("document.documentElement.scrollWidth > window.innerWidth")
            cta_vis = page.locator("button[data-act='start']").is_visible()
            body_txt = page.inner_text("body")
            no_sar = "SAR 0" not in body_txt
            page.screenshot(path=os.path.join(args.shots_dir, f"landing-{w}.png"), full_page=False)
            check(f"viewport-{w}px", (not overflow) and cta_vis and no_sar and len(page_errs) == 0 and len(console_errs) == 0,
                  f"overflow={overflow}, cta={cta_vis}, noSAR={no_sar}, pageErrs={len(page_errs)}")
            ctx.close()

        # 2. Mobile 390px full E2E: Reading highlights, Warm-up complete label, Confetti, Listening MP3, Writing, Speaking
        ctx = browser.new_context(viewport={"width": 390, "height": 844})
        page = ctx.new_page()
        e2e_errs = []
        page.on("pageerror", lambda e: e2e_errs.append(str(e)))
        page.goto(f"{BASE}/journey.html", wait_until="domcontentloaded")

        # Internal links HTTP 200
        hrefs = page.evaluate("Array.from(document.querySelectorAll('a[href]')).map(a => a.getAttribute('href')).filter(h => h && !h.startsWith('http') && !h.startsWith('#'))")
        broken = [(h, page.request.get(f"{BASE}/{h}").status) for h in set(hrefs) if page.request.get(f"{BASE}/{h}").status != 200]
        check("internal-links-200", len(broken) == 0, f"checked={len(set(hrefs))}, broken={broken}")

        # Google Sign-In button & device-storage notice
        check("google-signin-and-device-notice",
              page.locator("#authbox [data-login]").is_visible() and "Saved on this device only" in page.inner_text("body"))

        # Step 1 Explainer
        page.click("button[data-act='start']")
        page.click("button[data-act='exp-next']")
        page.click("button[data-act='exp-cp'][data-idx='0']")
        check("explainer-checkpoint", "Spot on" in page.locator(".exp-cp-fb").inner_text())
        page.click("button[data-act='exp-transcript']")
        check("explainer-transcript", page.locator(".exp-transcript").is_visible())

        # Step 2 Exam selector (7 options + UKVI note)
        page.click("button[data-act='next']")
        check("exam-selector-7-options", page.locator("button[data-act='reason']").count() == 7)
        page.click("button[data-act='reason'][data-id='uni']")

        # Step 3 Understand Exam -> Step 4 Personalization reload persistence
        page.click("button[data-act='next']")
        check("understand-4-skills", page.locator("details.exam-card").count() == 4)
        page.click("button[data-act='next']")
        page.click("button[data-act='pers-pick'][data-val='7.5+']")
        page.reload(wait_until="domcontentloaded")
        saved_band = page.evaluate("JSON.parse(localStorage.getItem('pti_journey_v1:guest')).personalization.targetBand")
        check("personalization-persists-scoped-guest", saved_band == "7.5+", f"saved={saved_band}")

        # Step 5 Choose Reading -> Step 6 Coach -> Step 7 TFNG wrong + dynamic highlights -> retry -> Step 8 Completion
        page.click("button[data-act='skip-personalize']")
        page.click("button[data-act='pick-skill'][data-skill='reading']")
        page.click("button[data-act='next']")
        page.click("button[data-act='answer'][data-idx='0']")
        has_hl = page.locator("#passage-box.show-highlights").count() == 1
        has_y = page.locator("#passage-box .hl-yellow").inner_text() == "From Monday to Friday"
        has_p = page.locator("#passage-box .hl-purple").inner_text() == "On Saturdays"
        page.screenshot(path=os.path.join(args.shots_dir, "reading-hint-390.png"), full_page=True)
        check("reading-dynamic-highlights", has_hl and has_y and has_p and page.locator("#exercise-feedback.hint").is_visible())

        page.click("button[data-act='answer'][data-idx='1']")
        check("reading-correct-feedback", page.locator("#exercise-feedback.ok").is_visible())
        page.click("button[data-act='complete']")
        page.wait_for_selector(".plan-dark-card")
        rec_txt = page.locator("#adaptive-rec-box").inner_text()
        confetti_cnt = page.locator("#confetti-layer .confetti-piece").count()
        page.screenshot(path=os.path.join(args.shots_dir, "completion-confetti-390.png"), full_page=True)
        check("completion-no-premature-mastery", "mastered" not in rec_txt.lower() and "MY READING PLAN" in page.inner_text(".plan-dark-card") and confetti_cnt > 10,
              f"rec={rec_txt.splitlines()[0]}, confetti={confetti_cnt}")

        # Verify single-attempt first-try correct gives "Warm-up complete" (not "Mastered")
        page.click("button[data-act='choose-skill']")
        page.click("button[data-act='pick-skill'][data-skill='listening']")
        page.click("button[data-act='next']")
        mp3_ok = page.request.get(f"{BASE}/audio/journey-listening-sample.mp3").status == 200
        t_closed = page.locator("#listening-transcript").get_attribute("open") is None
        page.click("#listening-transcript summary")
        t_open = page.locator("#listening-transcript").get_attribute("open") is not None
        page.click("button[data-act='answer'][data-idx='1']")
        page.click("button[data-act='complete']")
        l_rec = page.locator("#adaptive-rec-box").inner_text()
        check("listening-mp3-and-warmup-complete-label", mp3_ok and t_closed and t_open and "Warm-up complete" in l_rec and "Warm-up mastered" not in l_rec,
              l_rec.splitlines()[0])

        # Writing & Speaking
        page.click("button[data-act='choose-skill']")
        page.click("button[data-act='pick-skill'][data-skill='writing']")
        page.click("button[data-act='next']")
        page.click("button[data-act='answer'][data-idx='1']")
        check("writing-exercise", page.locator("#exercise-feedback.ok").is_visible())

        page.click("#back"); page.click("#back")
        page.click("button[data-act='pick-skill'][data-skill='speaking']")
        page.click("button[data-act='next']")
        page.click("button[data-act='answer'][data-idx='1']")
        check("speaking-exercise-selfcheck", page.locator("#exercise-feedback.ok").is_visible() and page.locator("input[id^='sc-']").count() == 3)
        check("mobile-zero-pageerrors", len(e2e_errs) == 0, str(e2e_errs))
        ctx.close()

        # 3. Desktop 1440px: Account Isolation (guest -> A -> sign out -> B -> A), GT Track Fidelity, Private Tier Preview Gate
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        page = ctx.new_page()
        d_errs = []
        page.on("pageerror", lambda e: d_errs.append(str(e)))
        page.route("https://www.gstatic.com/firebasejs/**", lambda route: route.abort())
        page.goto(f"{BASE}/journey.html", wait_until="domcontentloaded")

        # Sign in as Learner A via auth.js 'iyp-auth' event (with displayName), verify Personal Practice section
        page.evaluate("document.dispatchEvent(new CustomEvent('iyp-auth', { detail: { uid: 'uid-A', name: 'Sample Learner', email: 'student@example.invalid' } }))")
        page.wait_for_selector("#personal-practice-section")
        pp_txt = page.inner_text("#personal-practice-section")
        check("personal-practice-signed-in",
              "Welcome back, Sample" in pp_txt and "my personal practice" in pp_txt.lower() and "listening" in page.inner_html("#personal-practice-section"))

        # Learner A sends Coach message AND leaves an unsent draft in #coach-input
        page.click("#open-coach-btn")
        page.fill("#coach-input", "LearnerA unique question about False vs Not Given")
        page.click("#coach-form button[type='submit']")
        check("coach-drawer", "contradiction test" in page.inner_text("#coach-messages").lower())
        page.fill("#coach-input", "Learner A private unsent draft note")

        # Learner A switches to General Training, solves Reading, opens Dashboard
        page.click("#close-coach-btn")
        page.click("button[data-act='start']")
        page.click("button[data-act='next']")
        page.click("button[data-act='reason'][data-id='migration']")
        page.click("button[data-act='next']")
        page.click("button[data-act='skip-personalize']")
        page.click("button[data-act='pick-skill'][data-skill='reading']")
        page.click("button[data-act='next']")
        page.click("button[data-act='answer'][data-idx='0']")
        page.click("button[data-act='answer'][data-idx='1']")
        page.click("button[data-act='complete']")
        page.click("button[data-act='dashboard']")
        page.wait_for_selector(".roadmap-track")
        gt_body = page.inner_text("#screen")
        # Verify ZERO links in header, main, OR footer point to diagnostic.html when GT is active
        all_gt_hrefs = page.evaluate("Array.from(document.querySelectorAll('a[href]')).map(a => a.getAttribute('href'))")
        check("gt-track-zero-diagnostic-links-anywhere",
              "general training track" in gt_body.lower() and "diagnostic.html" not in all_gt_hrefs and "SAR 0" not in gt_body,
              f"diagnosticInDoc={'diagnostic.html' in all_gt_hrefs}")
        check("tiers-removed-by-default", page.locator("#tiers-preview").count() == 0)

        # Sign out -> Verify Personal Practice is wiped and Coach text/draft cleared
        page.evaluate("document.dispatchEvent(new CustomEvent('iyp-auth', { detail: null }))")
        check("signout-wipes-personal-practice", page.locator("#personal-practice-section").count() == 0)

        # Sign in as Learner B -> Verify clean Academic state, ZERO Coach leakage (sent OR unsent)
        page.evaluate("document.dispatchEvent(new CustomEvent('iyp-auth', { detail: { uid: 'uid-B', name: 'Other Student', email: 'other@example.invalid' } }))")
        page.click("#open-dashboard-btn")
        b_body = page.inner_text("#screen")
        check("account-isolation-learner-B-clean",
              "academic track" in b_body.lower() and "no mistakes logged yet" in b_body.lower())
        page.click("#open-coach-btn")
        b_coach_msgs = page.inner_text("#coach-messages")
        b_coach_val = page.input_value("#coach-input")
        check("coach-zero-leakage-sent-and-unsent",
              "LearnerA unique question" not in b_coach_msgs and "contradiction test" not in b_coach_msgs.lower() and b_coach_val == "",
              f"unsent='{b_coach_val}'")
        page.click("#close-coach-btn")

        # Sign back in as Learner A -> Restores GT Track & Mistake Notebook
        page.evaluate("document.dispatchEvent(new CustomEvent('iyp-auth', { detail: { uid: 'uid-A', name: 'Sample Learner', email: 'student@example.invalid' } }))")
        page.click("#open-dashboard-btn")
        a_restored = page.inner_text("#screen")
        check("account-isolation-learner-A-restored",
              "general training track" in a_restored.lower() and "qualifier / day mismatch" in a_restored.lower())
        page.screenshot(path=os.path.join(args.shots_dir, "dashboard-roadmap-1440.png"), full_page=True)

        # Option A: ?preview=tiers must NOT render #tiers-preview in Phase 1
        page.goto(f"{BASE}/journey.html?view=dashboard&preview=tiers", wait_until="domcontentloaded")
        check("option-a-tiers-preview-removed", page.locator("#tiers-preview").count() == 0)
        check("desktop-zero-pageerrors", len(d_errs) == 0, str(d_errs))
        ctx.close()


        # 4. Peer-review hardening: graded spaced-review UI (real caller of recordGradedReview)
        def seed_review_state(pg, hours_ago, attempts=3, correct=3):
            pg.goto(f"{BASE}/journey.html?view=dashboard", wait_until="domcontentloaded")
            pg.evaluate("""([hoursAgo, attempts, correct]) => {
                localStorage.clear();
                const t = new Date(Date.now() - hoursAgo * 3600 * 1000).toISOString();
                const st = { version: 2, step: 9, track: 'academic', selectedSkill: 'reading',
                  skills: { reading: { attempts, correct, wrong: attempts - correct, solved: true,
                    distinctQuestions: Array.from({length: attempts}, (_, i) => 'seed-r' + i), firstAttemptAt: t,
                    passedSpacedReview: false, lastReviewPassedAt: null, repeatedDifficulty: false, masteryLevel: 'review-pending' } },
                  mistakes: [], completedNodes: [],
                  revisionQueue: [{ id: 'rev-seed-1', skill: 'reading', topic: 'Reading core strategy', stageIndex: 0, intervalDays: 1, nextReviewAt: t }] };
                localStorage.setItem('pti_journey_v1:guest', JSON.stringify(st));
            }""", [hours_ago, attempts, correct])
            pg.reload(wait_until="domcontentloaded")
            pg.wait_for_selector("text=Spaced Revision Schedule")

        def reading_skill(pg):
            return pg.evaluate("JSON.parse(localStorage.getItem('pti_journey_v1:guest')).skills.reading")

        ctx = browser.new_context(viewport={"width": 1280, "height": 900})
        page = ctx.new_page()
        g_errs = []
        page.on("pageerror", lambda e: g_errs.append(str(e)))
        page.route("https://www.gstatic.com/firebasejs/**", lambda route: route.abort())

        # (a) early (<24h): locked "Available in Xh", cannot promote
        seed_review_state(page, 2)
        early_btn = page.locator("button.graded-review-btn[data-skill='reading']")
        lock_txt = page.locator(".graded-review-lock").inner_text() if page.locator(".graded-review-lock").count() else ""
        check("graded-review-early-locked-under-24h",
              early_btn.count() == 1 and early_btn.is_disabled() and "Available in" in lock_txt
              and page.locator(".graded-review-panel").count() == 0 and not reading_skill(page).get("passedSpacedReview"),
              f"lock='{lock_txt}'")

        # (b) "Mark reminder seen" cannot promote to mastered (even after >=24h)
        seed_review_state(page, 26)
        page.click("button[data-act='advance-rev']")
        rs = reading_skill(page)
        check("graded-review-reminder-seen-never-masters",
              not rs.get("passedSpacedReview") and rs.get("masteryLevel") != "mastered",
              f"masteryLevel={rs.get('masteryLevel')}")

        # (c) failing the UI graded follow-up keeps review-pending
        seed_review_state(page, 26)
        ready_btn = page.locator("button.graded-review-btn[data-skill='reading']")
        check("graded-review-ready-after-24h", ready_btn.count() == 1 and ready_btn.is_enabled() and "Take graded review check" in ready_btn.inner_text())
        ready_btn.click()
        page.wait_for_selector(".graded-review-panel")
        page.click(".graded-review-choice[data-idx='0']")  # 'True' is wrong (correct is 'False')
        rs = reading_skill(page)
        fail_txt = page.locator(".graded-review-result").inner_text()
        check("graded-review-ui-fail-keeps-review-pending",
              not rs.get("passedSpacedReview") and rs.get("masteryLevel") == "review-pending" and "Not quite" in fail_txt,
              f"masteryLevel={rs.get('masteryLevel')}")

        # (d) passing after >=24h with >=3 distinct and raw >=85% promotes to Mastered
        page.click("button.graded-review-btn[data-skill='reading']")
        page.wait_for_selector(".graded-review-panel")
        page.click(".graded-review-choice[data-idx='1']")
        rs = reading_skill(page)
        pass_txt = page.locator(".graded-review-result").inner_text()
        block_txt = page.locator(".graded-review[data-skill='reading']").inner_text()
        check("graded-review-ui-pass-promotes-mastered",
              rs.get("passedSpacedReview") is True and rs.get("masteryLevel") == "mastered" and "Mastered" in block_txt,
              f"masteryLevel={rs.get('masteryLevel')} result='{pass_txt[:80]}'")
        page.screenshot(path=os.path.join(args.shots_dir, "graded-review-mastered-1280.png"), full_page=True)

        # (e) Mastered persists across reload
        page.reload(wait_until="domcontentloaded")
        page.wait_for_selector("text=Spaced Revision Schedule")
        rs = reading_skill(page)
        check("graded-review-mastered-persists-reload",
              rs.get("masteryLevel") == "mastered" and "Mastered" in page.locator(".graded-review[data-skill='reading']").inner_text())

        # Raw 11/13 gate through the UI: passing graded review must NOT master
        seed_review_state(page, 26, attempts=13, correct=11)
        page.click("button.graded-review-btn[data-skill='reading']")
        page.wait_for_selector(".graded-review-panel")
        page.click(".graded-review-choice[data-idx='1']")
        rs = reading_skill(page)
        check("graded-review-ui-raw-11-of-13-not-mastered", rs.get("masteryLevel") != "mastered", f"masteryLevel={rs.get('masteryLevel')}")
        check("graded-review-zero-pageerrors", len(g_errs) == 0, str(g_errs))
        ctx.close()

        # 5. Speaking Lab consent gate (synthetic, no network writes)
        ctx = browser.new_context(viewport={"width": 1280, "height": 900}, permissions=["microphone"])
        page = ctx.new_page()
        s_errs = []
        page.on("pageerror", lambda e: s_errs.append(str(e)))
        page.goto(f"{BASE}/speaking.html", wait_until="domcontentloaded")
        page.wait_for_selector("#speaking-lab", timeout=15000)
        cb = page.locator("#speaking-lab-consent")
        sb = page.locator("#speaking-lab-submit")
        consent_label = page.locator("label.speaking-consent").inner_text() if cb.count() else ""
        lab_txt = page.inner_text("#speaking-lab")
        check("speaking-lab-consent-checkbox-rendered",
              cb.count() == 1 and not cb.is_checked() and "I consent to Mr Hisham reviewing my audio recording" in consent_label
              and "removed anytime via Privacy or Admin" in consent_label and "deleted at any time" in lab_txt,
              consent_label[:90])
        # aa919e6 UX: Submit stays clickable (not disabled) so iPad taps get feedback; it is marked aria-disabled
        # and a click before recording shows an inline "record first" message instead of submitting.
        sb.click(force=True)  # aria-disabled buttons are treated as disabled by Playwright actionability
        page.wait_for_timeout(200)
        pre_status = page.inner_text("#speaking-lab")
        check("speaking-lab-submit-blocked-before-recording",
              not sb.evaluate("b => b.disabled") and sb.get_attribute("aria-disabled") == "true"
              and "Please record your answer first." in pre_status and "Submitted to" not in pre_status,
              f"disabled={sb.evaluate('b => b.disabled')} aria-disabled={sb.get_attribute('aria-disabled')}")
        recorded = False
        try:
            page.click("#speaking-lab button:has-text('Record (max 2 min)')")
            page.wait_for_timeout(1500)
            page.click("#speaking-lab button:has-text('Stop recording')")
            page.locator("#speaking-lab a", has_text="Download local copy").wait_for(state="visible", timeout=8000)
            recorded = True
        except Exception as ex:
            recorded = False
        if recorded:
            aria = lambda: sb.get_attribute("aria-disabled")
            blocked_unchecked = aria() == "true" and not sb.evaluate("b => b.disabled")
            cb.check()
            enabled_checked = aria() == "false"
            cb.uncheck()
            sb.click(force=True)
            page.wait_for_timeout(200)
            blocked_again = aria() == "true" and "Please tick the consent box" in page.inner_text("#speaking-lab")
            check("speaking-lab-submit-blocked-until-consent-checked",
                  blocked_unchecked and enabled_checked and blocked_again,
                  f"recorded=True unchecked={blocked_unchecked} checked={enabled_checked} reunchecked={blocked_again}")
        else:
            # No fake mic available: submit must remain disabled while consent is unchecked, and stay disabled without a recording
            before = sb.get_attribute("aria-disabled") == "true"
            cb.check()
            after = sb.get_attribute("aria-disabled") == "true"
            check("speaking-lab-submit-blocked-until-consent-checked", before and after and "consent" in lab_txt.lower(), "recorded=False (no fake mic)")
        page.screenshot(path=os.path.join(args.shots_dir, "speaking-lab-consent-1280.png"), full_page=False)
        check("speaking-lab-zero-pageerrors", len(s_errs) == 0, str(s_errs))
        ctx.close()

        # 6. HOLD fixes (ChatGPT A/B + Wabi): completed scoreless assignments, GT track filter, projection disclaimer
        import json as _json
        PLAN = {"title": "Sample 14-Week Plan", "totalWeeks": 14, "track": "Academic",
                "projectionCurve": [{"label": "Start", "week": 0, "overall": 6.5, "reading": 6, "listening": 7, "writing": 6, "speaking": 6.5},
                                    {"label": "Week 14", "week": 14, "overall": 8, "reading": 8.5, "listening": 8.5, "writing": 7.5, "speaking": 8}],
                "weeks": [{"week": 1, "phase": "Foundation", "tasks": [
                    {"id": "w1", "title": "Listening Test 4", "link": "listening-test-4.html", "sectionKey": "listening-test-4_drill1", "skill": "Listening"},
                    {"id": "w2", "title": "Writing Task 2", "link": "writing-task2-structure.html", "sectionKey": "writing-task2-structure_drill1", "skill": "Writing"}]}]}

        def signed_in_pack(track, data, uid):
            c = browser.new_context(viewport={"width": 1280, "height": 900})
            pg = c.new_page()
            errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.route("https://www.gstatic.com/firebasejs/**", lambda route: route.abort())
            pg.add_init_script("window.PTI_LOAD_STUDENT_PRACTICE = async () => (" + _json.dumps(data) + ");")
            pg.goto(f"{BASE}/journey.html?view=dashboard", wait_until="domcontentloaded")
            pg.evaluate("""([uid, track]) => { localStorage.setItem('pti_journey_v1:uid:' + uid, JSON.stringify({ version: 2, step: 9, track, skills: {}, mistakes: [], completedNodes: [], revisionQueue: [] })); }""", [uid, track])
            pg.evaluate("""(uid) => document.dispatchEvent(new CustomEvent('iyp-auth', { detail: { uid, name: 'Sample Learner', email: 'student@example.invalid' } }))""", uid)
            pg.wait_for_timeout(400)
            pg.wait_for_selector("#personal-practice-section")
            return c, pg, errs

        def hrefs(pg, selector):
            if selector == "ASSIGNED":
                return pg.evaluate("""() => { const p = Array.from(document.querySelectorAll('#personal-practice-section .pp-panel')).find(x => (x.querySelector('h3') || {}).textContent === 'Assigned Exams & Practice'); return p ? Array.from(p.querySelectorAll('ul.pp-list a')).map(a => a.getAttribute('href')) : []; }""")
            return pg.evaluate("(sel) => Array.from(document.querySelectorAll(sel)).map(a => a.getAttribute('href'))", selector)

        # (a) Academic learner whose only history is a completed, scoreless reading-test-4.html assignment
        c, pg, errs = signed_in_pack("academic", {"assignments": [{"id": "asg-rt4", "title": "Reading Test 4 (full, 40 questions)", "kind": "mock", "href": "reading-test-4.html", "done": True}],
                                                 "attempts": [], "scores": {}, "mistakes": [], "tutorPlan": None}, "uid-hold-a")
        pack = hrefs(pg, "#personal-practice-section .pp-pack a")
        pend = hrefs(pg, "ASSIGNED")
        basis = pg.inner_text("#personal-practice-section .pp-pack-basis")
        check("hold-a-completed-scoreless-assignment-not-in-today-practice",
              "reading-test-4.html" not in pack and len(pack) > 0
              and pg.evaluate("""() => { const li = Array.from(document.querySelectorAll('#personal-practice-section li.pp-assigned-item')).find(x => (x.querySelector('a') || {}).getAttribute('href') === 'reading-test-4.html'); return !li || li.dataset.status === 'Submitted'; }"""),
              f"pack={pack} pending={pend}")
        check("hold-a-completed-assignment-counts-as-history", "no completed practice recorded yet" not in basis, basis[:90])
        check("hold-a-zero-pageerrors", len(errs) == 0, str(errs))
        c.close()

        # (a2) status-only completion ('submitted') via the link field, no done flag
        c, pg, errs = signed_in_pack("academic", {"assignments": [{"id": "asg-rt4b", "title": "Reading Test 4", "kind": "mock", "link": "reading-test-4.html", "status": "submitted"}],
                                                 "attempts": [], "scores": {}, "mistakes": [], "tutorPlan": None}, "uid-hold-a2")
        pack = hrefs(pg, "#personal-practice-section .pp-pack a")
        check("hold-a-status-submitted-assignment-not-in-today-practice", "reading-test-4.html" not in pack and len(pack) > 0, f"pack={pack}")
        c.close()

        # (b) General Training learner with pending Academic-only assignments
        gt_asg = [{"id": "g1", "title": "Writing Task 1 Data", "kind": "lesson", "href": "writing-task1-data.html", "done": False},
                  {"id": "g2", "title": "Reading TFNG", "kind": "lesson", "href": "reading-tfng.html", "done": False},
                  {"id": "g3", "title": "Diagnostic", "kind": "mock", "href": "diagnostic.html", "done": False},
                  {"id": "g4", "title": "Reading Test 4", "kind": "mock", "href": "reading-test-4.html", "done": False},
                  {"id": "g5", "title": "Listening Test 4", "kind": "mock", "href": "listening-test-4.html", "done": False}]
        gt_plan = _json.loads(_json.dumps(PLAN))
        gt_plan["weeks"][0]["tasks"].append({"id": "w3", "title": "Reading TFNG drill", "link": "reading-tfng.html", "sectionKey": "reading-tfng_drill1", "skill": "Reading"})
        c, pg, errs = signed_in_pack("general", {"assignments": gt_asg, "attempts": [], "scores": {}, "mistakes": [], "tutorPlan": gt_plan}, "uid-hold-b")
        badge = pg.inner_text("#personal-practice-section .pp-badge")
        pack = hrefs(pg, "#personal-practice-section .pp-pack a")
        pend = hrefs(pg, "ASSIGNED")
        academic_only = ["writing-task1-data.html", "reading-tfng.html", "diagnostic.html", "reading-test-4.html"]
        leak_pack = [h for h in pack if h in academic_only]
        leak_pend = [h for h in pend if h in academic_only]
        check("hold-b-gt-learner-badge", "general training" in badge.lower(), badge)
        check("hold-b-gt-no-academic-only-in-today-practice", not leak_pack and len(pack) > 0, f"pack={pack}")
        check("hold-b-gt-no-academic-only-in-pending-assignments", not leak_pend and "listening-test-4.html" in pend, f"pending={pend}")
        check("hold-b-gt-shared-listening-assignment-still-recommended", "listening-test-4.html" in pack, f"pack={pack}")
        check("hold-b-zero-pageerrors", len(errs) == 0, str(errs))
        pg.screenshot(path=os.path.join(args.shots_dir, "hold-b-gt-personal-practice-1280.png"), full_page=True)
        c.close()

        # (b2) Academic control: same Academic assignments stay visible for an Academic learner
        c, pg, errs = signed_in_pack("academic", {"assignments": gt_asg[:4], "attempts": [], "scores": {}, "mistakes": [], "tutorPlan": None}, "uid-hold-b-ctl")
        pend = hrefs(pg, "ASSIGNED")
        check("hold-b-academic-control-keeps-academic-assignments", all(h in pend for h in academic_only), f"pending={pend}")
        c.close()

        # (c1) Student view projection disclaimer
        c, pg, errs = signed_in_pack("academic", {"assignments": [], "attempts": [], "scores": {}, "mistakes": [], "tutorPlan": PLAN}, "uid-disc")
        pg.wait_for_selector("#tutor-14w-plan")
        d = pg.locator("#tutor-14w-plan .pp-projection-disclaimer")
        dt = d.inner_text() if d.count() else ""
        check("projection-disclaimer-student-view", d.count() == 1 and "illustrative study-pace estimate" in dt and "steady weekly completion" in dt
              and "tutor-marked feedback" in dt and "not an official IELTS score" in dt, dt[:120])
        pg.screenshot(path=os.path.join(args.shots_dir, "projection-disclaimer-student-1280.png"), full_page=True)
        c.close()

        # (c2) Admin Plans view projection disclaimer (stubbed Firebase modules, synthetic tutor + student)
        c = browser.new_context(viewport={"width": 1280, "height": 900})
        pg = c.new_page()
        a_errs = []
        pg.on("pageerror", lambda e: a_errs.append(str(e)))
        js = lambda body: {"status": 200, "content_type": "application/javascript", "body": body}
        pg.route("https://www.gstatic.com/firebasejs/**/firebase-app.js", lambda r: r.fulfill(**js("export const initializeApp=()=>({});export const getApp=()=>({});")))
        pg.route("https://www.gstatic.com/firebasejs/**/firebase-auth.js", lambda r: r.fulfill(**js(
            "export const getAuth=()=>({});export class GoogleAuthProvider{setCustomParameters(){}}export const signInWithPopup=async()=>{};export const signInWithRedirect=async()=>{};export const signOut=async()=>{};"
            "export const onAuthStateChanged=(a,cb)=>{setTimeout(()=>cb({uid:'tutor-stub',email:'hisham.abdelfadil@gmail.com',emailVerified:true,displayName:'Tutor'}),0);return ()=>{};};")))
        pg.route("https://www.gstatic.com/firebasejs/**/firebase-firestore.js", lambda r: r.fulfill(**js(
            "const PLAN=" + _json.dumps(PLAN) + ";"
            "export const getFirestore=()=>({});export const collection=(db,...p)=>({p});export const collectionGroup=(db,id)=>({g:id});"
            "export const doc=(db,...p)=>({p});export const query=(x)=>x;export const where=()=>({});export const serverTimestamp=()=>null;"
            "export class Timestamp{static fromDate(d){return {toDate:()=>d};}}"
            "const mkd=(id,data,parent)=>({id,data:()=>data,ref:{id,parent,path:id}});"
            "export const getDocs=async(q)=>{let docs=[];if(q.p&&q.p[0]==='users')docs=[mkd('stub-student',{displayName:'Sample Student',email:'student@example.invalid'})];"
            "if(q.g==='plan')docs=[mkd('tutor',PLAN,{id:'plan',parent:{id:'stub-student'}})];return {docs,forEach:(f)=>docs.forEach(f)};};"
            "export const getDoc=async()=>({exists:()=>false,data:()=>({})});"
            "export const setDoc=async()=>{};export const addDoc=async()=>({id:'x'});export const updateDoc=async()=>{};export const deleteDoc=async()=>{};"
            "export const writeBatch=()=>({delete(){},set(){},update(){},commit:async()=>{}});")))
        pg.goto(f"{BASE}/admin.html", wait_until="domcontentloaded")
        pg.wait_for_selector("#tabs .tab", timeout=15000)
        pg.click("#tabs .tab:has-text('Plans')")
        pg.wait_for_selector(".pp-projection-disclaimer", timeout=10000)
        at = pg.inner_text(".pp-projection-disclaimer")
        check("projection-disclaimer-admin-plans-view", "Projected Band Progression" in pg.inner_text("#view") and "illustrative study-pace estimate" in at
              and "steady weekly completion" in at and "tutor-marked feedback" in at and "not an official IELTS score" in at, at[:120])
        check("hold-fixes-admin-zero-pageerrors", len(a_errs) == 0, str(a_errs))
        pg.screenshot(path=os.path.join(args.shots_dir, "projection-disclaimer-admin-1280.png"), full_page=True)
        c.close()

        # 7. Dashboard assigned status badges + Speaking Lab Parts 1-3 durations
        c, pg, errs = signed_in_pack("academic", {"assignments": [
            {"id": "s1", "title": "Reading Test 5", "kind": "mock", "href": "reading-test-5.html", "due": "2026-12-26T20:59:00.000Z", "done": False, "status": "To do"},
            {"id": "s2", "title": "Speaking mock Part 2", "kind": "speaking", "href": "homework.html", "due": "2026-12-27T20:59:00.000Z", "done": True, "status": "Submitted"},
            {"id": "s3", "title": "Listening Test 4", "kind": "mock", "href": "listening-test-4.html", "createdAt": "2026-12-19T08:00:00.000Z", "done": True, "status": "Marked"}],
            "attempts": [], "scores": {}, "mistakes": [], "tutorPlan": None}, "uid-status")
        rows = pg.evaluate("""() => Array.from(document.querySelectorAll('#personal-practice-section li.pp-assigned-item')).map(li => ({ t: li.querySelector('strong').textContent, s: li.dataset.status, txt: li.innerText, href: li.querySelector('a').getAttribute('href') }))""")
        by = {r["t"]: r for r in rows}
        check("dashboard-assigned-status-badges-and-dates",
              len(rows) == 3 and by["Reading Test 5"]["s"] == "To do" and by["Speaking mock Part 2"]["s"] == "Submitted" and by["Listening Test 4"]["s"] == "Marked"
              and "Due 26 Dec" in by["Reading Test 5"]["txt"] and "Due 27 Dec" in by["Speaking mock Part 2"]["txt"] and "Assigned 19 Dec" in by["Listening Test 4"]["txt"]
              and by["Speaking mock Part 2"]["href"] == "speaking.html?assignment=s2#speaking-lab"
              and "listen back" in by["Speaking mock Part 2"]["txt"].lower(),
              str(rows)[:300])
        c.close()

        ctx = browser.new_context(viewport={"width": 1280, "height": 900})
        page = ctx.new_page()
        l_errs = []
        page.on("pageerror", lambda e: l_errs.append(str(e)))
        page.goto(f"{BASE}/speaking.html", wait_until="domcontentloaded")
        page.wait_for_selector("#speaking-lab", timeout=15000)
        sel = page.locator("#speaking-lab select:not(#speaking-lab-assignment)")
        opts = page.evaluate("Array.from(document.querySelectorAll('#speaking-lab select:not(#speaking-lab-assignment) option')).map(o => o.textContent)")
        def pick(prefix):
            idx = next(i for i, o in enumerate(opts) if o.startswith(prefix))
            sel.select_option(str(idx))
            page.wait_for_timeout(100)
            return page.locator("#speaking-lab button.gold").first.inner_text(), page.evaluate("Array.from(document.querySelectorAll('#speaking-lab .meta')).map(m => m.textContent + (m.hidden ? ' [hidden]' : '')).join(' | ')")
        p1_btn, p1_meta = pick("Part 1")
        p2_btn, p2_meta = pick("Part 2")
        p3_btn, p3_meta = pick("Part 3")
        lab = page.inner_text("#speaking-lab")
        check("speaking-lab-part-durations-5-2-5-min",
              "5 min" in p1_btn and "/ 5:00" in p1_meta and "2 min" in p2_btn and "/ 2:00" in p2_meta and "5 min" in p3_btn and "/ 5:00" in p3_meta
              and "Prep: 1:00 [hidden]" in p1_meta and "Prep: 1:00 [hidden]" not in p2_meta and "Prep: 1:00 [hidden]" in p3_meta,
              f"P1={p1_btn} {p1_meta} | P2={p2_btn} {p2_meta} | P3={p3_btn} {p3_meta}")
        check("speaking-lab-five-step-flow-copy", "prompt → record → listen back → submit → receive your feedback" in lab.lower() and "one recording per week" not in lab.lower(), lab[:160])
        check("speaking-lab-listenback-player-present", page.locator("#speaking-lab audio[controls]").count() == 1)
        check("speaking-lab-limits-zero-pageerrors", len(l_errs) == 0, str(l_errs))
        ctx.close()


        # 8. Speaking Lab assignment dropdown + assignmentId on submit (stubbed Firebase, synthetic student)
        import json as _json2
        STUB_UID = "stub-student"

        def stub_modules(pg, data):
            js = lambda body: {"status": 200, "content_type": "application/javascript", "body": body}
            pg.add_init_script("window.__STUB = " + _json2.dumps(data) + "; window.__WRITES = [];")
            pg.route("https://www.gstatic.com/firebasejs/**/firebase-app.js", lambda r: r.fulfill(**js(
                "export const initializeApp=()=>({});export const getApp=()=>({});export const getApps=()=>[{}];")))
            pg.route("https://www.gstatic.com/firebasejs/**/firebase-auth.js", lambda r: r.fulfill(**js(
                "const U={uid:'" + STUB_UID + "',email:'student@example.invalid',emailVerified:true,displayName:'Sample Learner',"
                "getIdTokenResult:async()=>({claims:{name:'Sample Learner',email:'student@example.invalid'}})};"
                "const A={currentUser:U};export const getAuth=()=>A;export class GoogleAuthProvider{setCustomParameters(){}}"
                "export const signInWithPopup=async()=>{};export const signInWithRedirect=async()=>{};export const signOut=async()=>{};"
                "export const onAuthStateChanged=(a,cb)=>{setTimeout(()=>cb(U),0);return ()=>{};};")))
            pg.route("https://www.gstatic.com/firebasejs/**/firebase-firestore.js", lambda r: r.fulfill(**js(
                "const S=()=>window.__STUB||{};"
                "export const getFirestore=()=>({});"
                "export const collection=(db,...p)=>({kind:'col',p});export const collectionGroup=(db,id)=>({kind:'cg',id});"
                "export const doc=(db,...p)=>({kind:'doc',p});"
                "export const query=(c,...f)=>({kind:'col',p:c.p,f:(c.f||[]).concat(f.filter(Boolean))});"
                "export const where=(field,op,val)=>({field,op,val});export const orderBy=()=>null;export const limit=()=>null;"
                "export const serverTimestamp=()=>({__ts:true});"
                "export class Timestamp{static fromDate(d){return {toDate:()=>d,toMillis:()=>d.getTime()};}static now(){const d=new Date();return {toDate:()=>d,toMillis:()=>d.getTime()};}}"
                "const mkd=(id,data)=>({id,data:()=>data,exists:()=>true,ref:{id}});"
                "const rows=(name)=>Object.entries((S()[name])||{}).map(([id,d])=>mkd(id,d));"
                "export const getDocs=async(q)=>{const p=q.p||[];let docs=[];"
                "if(p.length===1&&['assignments','submissions','feedback'].includes(p[0])){docs=rows(p[0]);"
                "for(const f of (q.f||[])){docs=docs.filter(d=>(d.data()||{})[f.field]===f.val);}}"
                "return {docs,empty:docs.length===0,size:docs.length,forEach:(fn)=>docs.forEach(fn)};};"
                "export const getDoc=async(r)=>{const p=r.p||[];const key=p.join('/');"
                "if(p[0]==='content'){return {exists:()=>true,data:()=>({html:'<div class=\"wrap content\"><h1>Speaking</h1><div id=\"hw\"></div></div>'})};}"
                "const src=(S()[p[0]])||{};const id=p[p.length-1];"
                "if(p.length===2&&id in src)return mkd(id,src[id]);"
                "if(key in (S().docs||{}))return mkd(id,S().docs[key]);"
                "return {id,exists:()=>false,data:()=>undefined};};"
                "export const setDoc=async(r,data,opt)=>{window.__WRITES.push({path:(r.p||[]).join('/'),data:JSON.parse(JSON.stringify(data,(k,v)=>v&&v.__ts?'<ts>':v))});};"
                "export const addDoc=async()=>({id:'x'});export const updateDoc=async()=>{};export const deleteDoc=async()=>{};"
                "export const writeBatch=()=>({delete(){},set(){},update(){},commit:async()=>{}});")))

        lab_data = {
            "assignments": {
                "asg-spk-mock": {"studentUid": STUB_UID, "kind": "speaking", "title": "Full Speaking mock Parts 1-3", "task": "S2"},
                "asg-read": {"studentUid": STUB_UID, "kind": "mock", "title": "Reading Test 4"}
            },
            "members": {STUB_UID: {"classId": "all"}},
            "submissions": {}, "feedback": {}
        }
        c = browser.new_context(viewport={"width": 1280, "height": 900}, permissions=["microphone"])
        pg = c.new_page()
        lab_errs = []
        pg.on("pageerror", lambda e: lab_errs.append(str(e)))
        stub_modules(pg, lab_data)
        pg.goto(f"{BASE}/speaking.html?assignment=asg-spk-mock", wait_until="domcontentloaded")
        pg.wait_for_selector("#speaking-lab", timeout=15000)
        try:
            pg.wait_for_function("() => { const l = document.getElementById('speaking-lab-assignment-label'); return l && !l.hidden; }", timeout=8000)
        except Exception:
            pass
        dd = pg.evaluate("""() => { const l = document.getElementById('speaking-lab-assignment-label'); const s = document.getElementById('speaking-lab-assignment');
            return { hidden: l ? l.hidden : null, opts: s ? Array.from(s.options).map(o => [o.value, o.textContent]) : [], value: s ? s.value : null }; }""")
        check("speaking-lab-assignment-dropdown-renders-assigned-speaking",
              dd["hidden"] is False and ["asg-spk-mock", "Full Speaking mock Parts 1-3"] in dd["opts"]
              and not any(o[0] == "asg-read" for o in dd["opts"]) and dd["value"] == "asg-spk-mock",
              str(dd))
        pg.click("#speaking-lab button.btn.gold:has-text('Record')")
        pg.wait_for_timeout(1500)
        pg.click("#speaking-lab button.btn.gold:has-text('Stop')")
        pg.wait_for_function("() => { const a = document.querySelector('#speaking-lab audio'); return a && a.src; }", timeout=10000)
        pg.check("#speaking-lab-consent")
        pg.click("#speaking-lab-submit")
        try:
            pg.wait_for_function("() => (window.__WRITES || []).some(w => w.path.startsWith('submissions/'))", timeout=10000)
        except Exception:
            pass
        writes = pg.evaluate("() => (window.__WRITES || []).filter(w => w.path.startsWith('submissions/'))")
        w0 = writes[0] if writes else {"path": "", "data": {}}
        check("speaking-lab-submit-attaches-assignmentId-and-per-part-id",
              len(writes) == 1 and w0["data"].get("assignmentId") == "asg-spk-mock" and w0["data"].get("kind") == "speaking"
              and w0["path"].startswith("submissions/" + STUB_UID + "_w") and "_speaking_p" in w0["path"],
              str([{"path": w["path"], "assignmentId": w["data"].get("assignmentId"), "task": w["data"].get("task")} for w in writes])
              + " status=" + pg.inner_text("#speaking-lab"))
        check("speaking-lab-assignment-zero-pageerrors", len(lab_errs) == 0, str(lab_errs))
        pg.screenshot(path=os.path.join(args.shots_dir, "speaking-lab-assignment-dropdown-1280.png"), full_page=True)
        c.close()

        # 9. Full 3-part Speaking mock completion on the dashboard (real journey-student.js, stubbed Firestore)
        def mock_status(subs, fb):
            data = {
                "assignments": {"asg-full": {"studentUid": STUB_UID, "kind": "speaking", "title": "Full Speaking mock Parts 1-3", "partsRequired": 3, "href": "homework.html"}},
                "members": {STUB_UID: {"classId": "all"}},
                "submissions": subs, "feedback": fb
            }
            c = browser.new_context(viewport={"width": 1280, "height": 900})
            pg = c.new_page()
            errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            stub_modules(pg, data)
            pg.goto(f"{BASE}/journey.html?view=dashboard", wait_until="domcontentloaded")
            try:
                pg.wait_for_selector("#personal-practice-section li.pp-assigned-item", timeout=15000)
            except Exception:
                pass
            pg.wait_for_timeout(500)
            st = pg.evaluate("""() => { const li = document.querySelector('#personal-practice-section li.pp-assigned-item'); if (!li) return { s: null, text: document.body.innerText.slice(0, 300) }; return { s: li.dataset.status, link: li.querySelector('a').textContent.trim() }; }""")
            c.close()
            return st, errs

        def P(n, suffix=""):
            return (STUB_UID + "_w2970_speaking_p" + str(n) + suffix, {"uid": STUB_UID, "kind": "speaking", "task": "S" + str(n), "assignmentId": "asg-full"})

        cases = [
            ("1-of-3", dict([P(1)]), {}, "In progress (1/3)"),
            ("2-of-3", dict([P(1), P(2)]), {}, "In progress (2/3)"),
            ("3-of-3", dict([P(1), P(2), P(3)]), {}, "Submitted"),
            ("3-of-3-all-marked", dict([P(1), P(2), P(3, "_1")]), {P(1)[0]: {"uid": STUB_UID}, P(2)[0]: {"uid": STUB_UID}, P(3, "_1")[0]: {"uid": STUB_UID}}, "Marked"),
            ("3-of-3-one-marked", dict([P(1), P(2), P(3)]), {P(1)[0]: {"uid": STUB_UID}}, "Submitted"),
        ]
        for label, subs, fb, want in cases:
            st, errs = mock_status(subs, fb)
            check("dashboard-full-speaking-mock-" + label + "-shows-" + want.replace(" ", "-").replace("/", "-").replace("(", "").replace(")", ""),
                  st["s"] == want and len(errs) == 0, "want " + want + " got " + str(st) + " errs=" + str(errs))


        browser.close()

    httpd.shutdown()
    passed = sum(1 for r in results if r[1])
    print(f"\nSUMMARY: {passed}/{len(results)} Playwright E2E checks PASSED")

if __name__ == "__main__":
    main()
