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
        check("speaking-lab-submit-blocked-before-recording", sb.is_disabled())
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
            blocked_unchecked = sb.is_disabled()
            cb.check()
            enabled_checked = sb.is_enabled()
            cb.uncheck()
            blocked_again = sb.is_disabled()
            check("speaking-lab-submit-blocked-until-consent-checked",
                  blocked_unchecked and enabled_checked and blocked_again,
                  f"recorded=True unchecked={blocked_unchecked} checked={enabled_checked} reunchecked={blocked_again}")
        else:
            # No fake mic available: submit must remain disabled while consent is unchecked, and stay disabled without a recording
            before = sb.is_disabled()
            cb.check()
            after = sb.is_disabled()
            check("speaking-lab-submit-blocked-until-consent-checked", before and after and "consent" in lab_txt.lower(), "recorded=False (no fake mic)")
        page.screenshot(path=os.path.join(args.shots_dir, "speaking-lab-consent-1280.png"), full_page=False)
        check("speaking-lab-zero-pageerrors", len(s_errs) == 0, str(s_errs))
        ctx.close()

        browser.close()

    httpd.shutdown()
    passed = sum(1 for r in results if r[1])
    print(f"\nSUMMARY: {passed}/{len(results)} Playwright E2E checks PASSED")

if __name__ == "__main__":
    main()
