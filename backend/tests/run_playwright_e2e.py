"""Stage 6I Playwright end-to-end verification (360px mobile & 1440px desktop)
against an isolated temporary SQLite test database and ephemeral localhost ports.
Never touches backend/instance/class_crm.db or ports 5000/5173.
"""

from datetime import date, timedelta
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import threading
import time
from urllib.request import urlopen

from playwright.sync_api import sync_playwright
from werkzeug.serving import make_server

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = REPO_ROOT / "backend"
FRONTEND_DIR = REPO_ROOT / "frontend"
SCREENSHOT_DIR = Path(
    r"C:\Users\Parth\.gemini\antigravity\brain\2a5869e3-91a1-4cb8-a11e-08c6d5f212a9\scratch\stage6j_before"
)


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def _port_open(host: str, port: int) -> bool:
    try:
        with socket.create_connection((host, port), timeout=0.3):
            return True
    except OSError:
        return False


def _seed_temp_db(app) -> dict:
    from app.extensions import db
    from app.models import (
        AdminProfile,
        AttendanceRecord,
        Batch,
        ClassSession,
        Staff,
        Standard,
        Student,
        User,
    )

    with app.app_context():
        db.create_all()

        std1 = Standard(name="11th Commerce", is_active=True)
        std2 = Standard(name="12th Science", is_active=True)
        db.session.add_all([std1, std2])
        db.session.flush()

        b_b = Batch(name="B", standard_id=std1.id, is_active=True)
        b_a = Batch(name="A", standard_id=std1.id, is_active=True)
        b_alpha = Batch(name="Alpha", standard_id=std2.id, is_active=True)
        db.session.add_all([b_b, b_a, b_alpha])
        db.session.flush()

        adm_u = User(
            login_id="admin01",
            role="admin",
            is_active=True,
            must_change_password=False,
        )
        adm_u.set_password("AdminPass123")
        stf_u = User(
            login_id="stf-0001",
            role="staff",
            is_active=True,
            must_change_password=False,
        )
        stf_u.set_password("StaffPass123")
        stu1_u = User(
            login_id="stu-0001",
            role="student",
            is_active=True,
            must_change_password=False,
        )
        stu1_u.set_password("StudentPass123")
        stu2_u = User(
            login_id="stu-0002",
            role="student",
            is_active=True,
            must_change_password=False,
        )
        stu2_u.set_password("StudentPass123")
        stu_other_u = User(
            login_id="stu-0003",
            role="student",
            is_active=True,
            must_change_password=False,
        )
        stu_other_u.set_password("StudentPass123")
        db.session.add_all([adm_u, stf_u, stu1_u, stu2_u, stu_other_u])
        db.session.flush()

        db.session.add(
            AdminProfile(
                user_id=adm_u.id,
                full_name="Institute Admin",
                email="admin@classdesk.local",
            )
        )
        db.session.add(
            Staff(
                user_id=stf_u.id,
                staff_code="STF-0001",
                full_name="Priya Mehta",
                contact_number="9876500001",
                email="priya@classdesk.local",
                designation="Accounts Faculty",
            )
        )

        s1 = Student(
            user_id=stu1_u.id,
            student_code="STU-0001",
            full_name="Aarav Sharma",
            contact_number="9876543210",
            standard_id=std1.id,
            batch_id=b_b.id,
        )
        s2 = Student(
            user_id=stu2_u.id,
            student_code="STU-0002",
            full_name="Diya Patel",
            contact_number="9876543211",
            standard_id=std1.id,
            batch_id=b_b.id,
        )
        s_other = Student(
            user_id=stu_other_u.id,
            student_code="STU-0003",
            full_name="Rohan Verma",
            contact_number="9876543212",
            standard_id=std1.id,
            batch_id=b_a.id,
        )
        db.session.add_all([s1, s2, s_other])
        db.session.flush()

        yesterday = date.today() - timedelta(days=1)
        prev_sess = ClassSession(
            batch_id=b_b.id,
            session_date=yesterday,
            label="Morning",
            created_by=stf_u.id,
        )
        db.session.add(prev_sess)
        db.session.flush()
        db.session.add_all(
            [
                AttendanceRecord(
                    session_id=prev_sess.id,
                    student_id=s1.id,
                    status="present",
                    marked_by=stf_u.id,
                ),
                AttendanceRecord(
                    session_id=prev_sess.id,
                    student_id=s2.id,
                    status="absent",
                    marked_by=stf_u.id,
                ),
            ]
        )
        db.session.commit()

        return {
            "std1_id": str(std1.id),
            "std2_id": str(std2.id),
            "batch_b_id": str(b_b.id),
            "batch_a_id": str(b_a.id),
            "yesterday": yesterday.isoformat(),
            "today": date.today().isoformat(),
        }


def _launch_browser(p):
    for channel in ("msedge", "chrome"):
        try:
            return p.chromium.launch(channel=channel, headless=True)
        except Exception:
            continue
    return p.chromium.launch(headless=True)


def run_e2e() -> None:
    be_port = _find_free_port()
    fe_port = _find_free_port()
    base_url = f"http://localhost:{fe_port}"

    SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
    sys.path.insert(0, str(BACKEND_DIR))
    from app import create_app
    from app.extensions import db

    with tempfile.TemporaryDirectory() as td:
        db_file = Path(td) / "e2e_test.db"
        dist_dir = Path(td) / "dist"
        app = create_app(
            "testing",
            test_config={
                "SQLALCHEMY_DATABASE_URI": f"sqlite:///{db_file}",
                "FRONTEND_ORIGIN": base_url,
                "LOGIN_RATE_LIMIT": "100 per minute",
                "TESTING": False,
            },
        )
        ids = _seed_temp_db(app)

        vite_bin = str(FRONTEND_DIR / "node_modules" / "vite" / "bin" / "vite.js")
        build_env = {**os.environ, "VITE_API_BASE_URL": f"http://localhost:{be_port}/api"}
        build_res = subprocess.run(
            ["node", vite_bin, "build", "--outDir", str(dist_dir)],
            cwd=str(FRONTEND_DIR),
            env=build_env,
            capture_output=True,
            text=True,
        )
        if build_res.returncode != 0:
            raise RuntimeError(f"E2E vite build failed:\n{build_res.stdout}\n{build_res.stderr}")

        server = make_server("localhost", be_port, app, threaded=True)
        srv_thread = threading.Thread(target=server.serve_forever, daemon=True)
        srv_thread.start()

        vite_proc = subprocess.Popen(
            [
                "node",
                vite_bin,
                "preview",
                "--outDir",
                str(dist_dir),
                "--host",
                "localhost",
                "--port",
                str(fe_port),
                "--strictPort",
            ],
            cwd=str(FRONTEND_DIR),
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        )

        try:
            deadline = time.time() + 25
            while time.time() < deadline:
                if vite_proc.poll() is not None:
                    out = vite_proc.stdout.read() if vite_proc.stdout else ""
                    raise RuntimeError(f"Vite preview exited early: {out}")
                if _port_open("localhost", be_port) and _port_open("localhost", fe_port):
                    try:
                        with urlopen(f"http://localhost:{be_port}/api/health", timeout=2) as r:
                            if r.status == 200:
                                break
                    except Exception:
                        pass
                time.sleep(0.3)
            else:
                raise RuntimeError("Timed out waiting for isolated E2E servers.")

            with sync_playwright() as p:
                browser = _launch_browser(p)
                try:
                    for vp_name, width, height in (
                        ("mobile360", 360, 800),
                        ("desktop1440", 1440, 900),
                    ):
                        context = browser.new_context(
                            viewport={"width": width, "height": height},
                            accept_downloads=True,
                        )
                        page = context.new_page()

                        # ── Login screen ─────────────────────────────────────
                        page.goto(f"{base_url}/login", wait_until="networkidle")
                        page.screenshot(path=str(SCREENSHOT_DIR / f"{vp_name}_login.png"))
                        assert page.evaluate(
                            "document.documentElement.scrollWidth <= window.innerWidth"
                        ), f"Horizontal overflow on login at {vp_name}"

                        # ── STAFF FLOW ───────────────────────────────────────
                        page.fill("#login_id", "stf-0001")
                        page.fill("#password", "StaffPass123")
                        page.click("button[type='submit']")
                        page.wait_for_url("**/staff/dashboard", timeout=10000)
                        page.wait_for_selector("text=Today's Batches", timeout=10000)
                        page.screenshot(
                            path=str(SCREENSHOT_DIR / f"{vp_name}_staff_dashboard.png")
                        )
                        assert page.evaluate(
                            "document.documentElement.scrollWidth <= window.innerWidth"
                        ), f"Overflow on staff dashboard at {vp_name}"

                        # Drill down: Standards -> Batches -> Register
                        t0 = time.perf_counter()
                        page.goto(f"{base_url}/staff/attendance", wait_until="networkidle")
                        page.wait_for_selector("text=11th Commerce", timeout=10000)
                        assert page.locator("text=Open register").count() == 0
                        page.screenshot(
                            path=str(SCREENSHOT_DIR / f"{vp_name}_staff_standards.png")
                        )

                        # Keyboard Space on Standard card
                        std_card = page.locator("a:has-text('11th Commerce')").first
                        std_card.focus()
                        page.keyboard.press("Space")
                        page.wait_for_url(
                            f"**/staff/attendance/{ids['std1_id']}", timeout=10000
                        )
                        page.wait_for_selector("text=Open register", timeout=10000)
                        assert page.evaluate("window.scrollY") == 0
                        assert page.locator("text=12th Science").count() == 0
                        page.screenshot(
                            path=str(SCREENSHOT_DIR / f"{vp_name}_staff_batches.png")
                        )

                        # Refresh stays on Batches screen
                        page.reload(wait_until="networkidle")
                        page.wait_for_selector("text=Open register", timeout=10000)

                        # Tap Batch B -> Register screen
                        page.locator(f"a[href*='{ids['batch_b_id']}']").click()
                        page.wait_for_url(
                            f"**/staff/attendance/{ids['std1_id']}/{ids['batch_b_id']}*",
                            timeout=10000,
                        )
                        page.wait_for_selector("text=Aarav Sharma", timeout=10000)
                        drill_ms = (time.perf_counter() - t0) * 1000
                        assert page.locator("text=12th Science").count() == 0
                        page.screenshot(
                            path=str(SCREENSHOT_DIR / f"{vp_name}_staff_register.png")
                        )

                        # Browser Back goes up to Batches screen
                        page.go_back(wait_until="networkidle")
                        page.wait_for_url(
                            f"**/staff/attendance/{ids['std1_id']}", timeout=10000
                        )
                        page.wait_for_selector("text=Open register", timeout=10000)

                        # Invalid & mismatched ID -> "Not found"
                        page.goto(
                            f"{base_url}/staff/attendance/not-a-uuid",
                            wait_until="networkidle",
                        )
                        page.wait_for_selector("h2:has-text('Not found')", timeout=10000)
                        page.goto(
                            f"{base_url}/staff/attendance/{ids['std2_id']}/{ids['batch_b_id']}",
                            wait_until="networkidle",
                        )
                        page.wait_for_selector("h2:has-text('Not found')", timeout=10000)

                        # Direct link to Marking + Save + Share + Copy + CSV Export
                        if vp_name == "mobile360":
                            page.goto(
                                f"{base_url}/staff/mark?standard_id={ids['std1_id']}&batch_id={ids['batch_b_id']}&date={ids['today']}&label=Morning",
                                wait_until="networkidle",
                            )
                            page.wait_for_selector("text=Aarav Sharma", timeout=10000)
                            page.screenshot(
                                path=str(SCREENSHOT_DIR / f"{vp_name}_staff_mark.png")
                            )
                            page.locator(
                                "[aria-label='Attendance for Diya Patel'] button:has-text('Absent')"
                            ).click()
                            page.click("button:has-text('Save Attendance')")
                            page.wait_for_selector("text=Attendance Saved", timeout=10000)
                            page.click("button:has-text('Share')")
                            page.wait_for_selector(
                                "text=Share Attendance Summary", timeout=10000
                            )
                            page.wait_for_selector("text=Diya Patel", timeout=10000)
                            page.screenshot(
                                path=str(
                                    SCREENSHOT_DIR / f"{vp_name}_staff_share_modal.png"
                                )
                            )
                            page.click("button:has-text('Copy')")
                            page.wait_for_selector("button:has-text('Copied')", timeout=5000)
                            page.click("button:has-text('Close')")

                            page.goto(
                                f"{base_url}/staff/attendance/{ids['std1_id']}/{ids['batch_b_id']}?period=month&date={ids['today']}",
                                wait_until="networkidle",
                            )
                            # 1. Verify no breadcrumb trail and Back arrow beside title
                            assert page.locator("[aria-label='Breadcrumb']").count() == 0
                            assert page.locator("[aria-label='Mobile breadcrumb']").count() == 0
                            back_btn = page.locator("header [aria-label='Back']")
                            assert back_btn.count() == 1
                            assert back_btn.bounding_box()["height"] >= 44

                            # 2. Verify compact filter: arrows, picker, Today, Month/Week, >=44px touch targets, export icon
                            prev_btn = page.locator("button[aria-label='Previous month']")
                            next_btn = page.locator("button[aria-label='Next month']")
                            export_btn = page.locator("button[aria-label='Export CSV']")
                            month_tab = page.locator("[aria-label='Filter period'] button:has-text('Month')")
                            week_tab = page.locator("[aria-label='Filter period'] button:has-text('Week')")
                            title_trigger = page.locator("button[aria-haspopup='dialog']")

                            for loc in (prev_btn, next_btn, export_btn, month_tab, week_tab, title_trigger):
                                box = loc.bounding_box()
                                assert box is not None and box["height"] >= 44, f"Touch target < 44px: {box}"
                            assert export_btn.inner_text().strip() == ""
                            assert page.evaluate(
                                "document.documentElement.scrollWidth <= window.innerWidth"
                            )

                            # Capture 360px screenshot of the compact Register screen
                            page.screenshot(
                                path=r"C:\Users\Parth\.gemini\antigravity\brain\2a5869e3-91a1-4cb8-a11e-08c6d5f212a9\register_compact_360px.png"
                            )

                            # Test Month arrows
                            initial_label = title_trigger.inner_text().strip()
                            prev_btn.click()
                            page.wait_for_timeout(150)
                            assert title_trigger.inner_text().strip() != initial_label
                            next_btn.click()
                            page.wait_for_timeout(150)
                            assert title_trigger.inner_text().strip() == initial_label

                            # Test Month picker + Today inside picker
                            title_trigger.click()
                            page.wait_for_selector("button:has-text('Jan')", timeout=5000)
                            page.click("button:has-text('Jan')")
                            assert "January" in title_trigger.inner_text()
                            title_trigger.click()
                            page.wait_for_selector("button:has-text('Today')", timeout=5000)
                            page.click("button:has-text('Today')")
                            assert title_trigger.inner_text().strip() == initial_label

                            # Test Week switch + Week arrows + Week date picker
                            week_tab.click()
                            page.wait_for_selector("button[aria-label='Previous week']", timeout=5000)
                            week_label = title_trigger.inner_text().strip()
                            page.click("button[aria-label='Previous week']")
                            page.wait_for_timeout(150)
                            assert title_trigger.inner_text().strip() != week_label
                            title_trigger.click()
                            page.wait_for_selector("button:has-text('Today')", timeout=5000)
                            page.click("button:has-text('Today')")
                            assert title_trigger.inner_text().strip() == week_label

                            # Switch back to Month and test CSV export via download icon
                            month_tab.click()
                            page.wait_for_selector("button[aria-label='Export CSV']", timeout=5000)
                            with page.expect_download() as dl_info:
                                page.click("button[aria-label='Export CSV']")
                            download = dl_info.value
                            dl_path = Path(td) / download.suggested_filename
                            download.save_as(str(dl_path))
                            csv_content = dl_path.read_bytes().decode("utf-8-sig")
                            assert "Aarav Sharma" in csv_content
                            assert "Diya Patel" in csv_content
                            assert "Rohan Verma" not in csv_content

                        # Role guard check: staff -> /admin/dashboard -> /unauthorized
                        page.goto(f"{base_url}/admin/dashboard", wait_until="networkidle")
                        page.wait_for_url("**/unauthorized", timeout=10000)

                        # Logout
                        page.goto(f"{base_url}/staff/dashboard", wait_until="networkidle")
                        if width < 1024:
                            page.click("[aria-label='Open navigation menu']")
                        page.locator("button:has-text('Sign Out'):visible").click()
                        page.wait_for_url("**/login", timeout=10000)

                        # ── STUDENT FLOW ─────────────────────────────────────
                        page.fill("#login_id", "stu-0001")
                        page.fill("#password", "StudentPass123")
                        page.click("button[type='submit']")
                        page.wait_for_url("**/student/dashboard", timeout=10000)
                        page.wait_for_selector("text=Attendance %", timeout=10000)
                        assert page.locator("text=Sessions on").count() == 0
                        page.screenshot(
                            path=str(SCREENSHOT_DIR / f"{vp_name}_student_dashboard.png")
                        )

                        # Click today's day cell -> navigates to /student/attendance/day/<today>
                        day_num = str(date.today().day)
                        page.locator(
                            f"section button:has(span:text-is('{day_num}'))"
                        ).first.click()
                        page.wait_for_url(
                            f"**/student/attendance/day/{ids['today']}*", timeout=10000
                        )
                        page.wait_for_selector("text=Morning", timeout=10000)
                        page.screenshot(
                            path=str(SCREENSHOT_DIR / f"{vp_name}_student_day.png")
                        )
                        page.go_back(wait_until="networkidle")
                        page.wait_for_url("**/student/dashboard*", timeout=10000)

                        # Also test /student/attendance?period=week filter preservation on Back
                        page.goto(
                            f"{base_url}/student/attendance?period=week&date={ids['today']}",
                            wait_until="networkidle",
                        )
                        page.wait_for_selector("text=Attendance %", timeout=10000)
                        page.locator("section button:has-text('Morning')").first.click()
                        page.wait_for_url(
                            f"**/student/attendance/day/{ids['yesterday']}*period=week*",
                            timeout=10000,
                        )
                        page.go_back(wait_until="networkidle")
                        page.wait_for_url(
                            "**/student/attendance?period=week*", timeout=10000
                        )

                        page.goto(
                            f"{base_url}/student/attendance/day/invalid-date",
                            wait_until="networkidle",
                        )
                        page.wait_for_selector("h2:has-text('Not found')", timeout=10000)

                        page.goto(f"{base_url}/student/dashboard", wait_until="networkidle")
                        if width < 1024:
                            page.click("[aria-label='Open navigation menu']")
                        page.locator("button:has-text('Sign Out'):visible").click()
                        page.wait_for_url("**/login", timeout=10000)

                        # ── ADMIN FLOW ───────────────────────────────────────
                        page.fill("#login_id", "admin01")
                        page.fill("#password", "AdminPass123")
                        page.click("button[type='submit']")
                        page.wait_for_url("**/admin/dashboard", timeout=10000)
                        page.wait_for_selector("text=Total Students", timeout=10000)
                        page.screenshot(
                            path=str(SCREENSHOT_DIR / f"{vp_name}_admin_dashboard.png")
                        )

                        page.goto(f"{base_url}/admin/students", wait_until="networkidle")
                        page.wait_for_selector(
                            "a:has-text('11th Commerce')", timeout=10000
                        )
                        page.screenshot(
                            path=str(
                                SCREENSHOT_DIR / f"{vp_name}_admin_students_standards.png"
                            )
                        )
                        page.locator("a:has-text('11th Commerce')").first.click()
                        page.wait_for_url(
                            f"**/admin/students/standards/{ids['std1_id']}", timeout=10000
                        )
                        page.wait_for_selector(
                            f"a[href*='{ids['batch_b_id']}']", timeout=10000
                        )
                        page.locator(f"a[href*='{ids['batch_b_id']}']").click()
                        page.wait_for_url(
                            f"**/admin/students/standards/{ids['std1_id']}/{ids['batch_b_id']}",
                            timeout=10000,
                        )
                        page.wait_for_selector("text=Aarav Sharma", timeout=10000)
                        page.screenshot(
                            path=str(
                                SCREENSHOT_DIR / f"{vp_name}_admin_students_batch.png"
                            )
                        )
                        page.go_back(wait_until="networkidle")
                        page.wait_for_url(
                            f"**/admin/students/standards/{ids['std1_id']}", timeout=10000
                        )

                        page.goto(
                            f"{base_url}/admin/students/standards/not-a-uuid",
                            wait_until="networkidle",
                        )
                        page.wait_for_selector("h2:has-text('Not found')", timeout=10000)

                        print(
                            f"{vp_name}: E2E PASS (staff 3-step drilldown={drill_ms:.1f}ms)"
                        )
                        context.close()
                finally:
                    browser.close()
        finally:
            vite_proc.terminate()
            try:
                vite_proc.wait(timeout=5)
            except Exception:
                vite_proc.kill()
            server.shutdown()
            with app.app_context():
                db.session.remove()
                db.engine.dispose()


if __name__ == "__main__":
    run_e2e()
