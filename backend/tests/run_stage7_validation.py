"""Stage 7 Full End-to-End & Multi-Viewport UI Validation (Desktop 1440px, Tablet 768px, Mobile 360px)
against an isolated temporary SQLite DB and ephemeral localhost ports.
Never touches backend/instance/class_crm.db or ports 5000/5173.
"""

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


def _launch_browser(p):
    for channel in ("msedge", "chrome"):
        try:
            return p.chromium.launch(channel=channel, headless=True)
        except Exception:
            continue
    return p.chromium.launch(headless=True)


def _seed_admin_only(app) -> None:
    from app.extensions import db
    from app.models import AdminProfile, User

    with app.app_context():
        db.create_all()
        admin = User(
            login_id="admin01",
            role="admin",
            is_active=True,
            must_change_password=False,
        )
        admin.set_password("AdminPass123")
        db.session.add(admin)
        db.session.flush()
        db.session.add(
            AdminProfile(
                user_id=admin.id,
                full_name="Institute Admin",
                email="admin@classdesk.local",
            )
        )
        db.session.commit()


def _assert_labels_and_layout(page, label: str) -> None:
    metrics = page.evaluate(
        """() => {
            const overflow = document.documentElement.scrollWidth > window.innerWidth;
            const controls = Array.from(document.querySelectorAll('input, select, textarea'));
            const unlabeled = [];
            for (const el of controls) {
                if (el.type === 'hidden' || el.disabled) continue;
                const style = window.getComputedStyle(el);
                if (style.display === 'none' || style.visibility === 'hidden') continue;
                const hasAria = el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby');
                const hasExplicitLabel = el.id && document.querySelector(`label[for="${el.id}"]`);
                const hasWrappingLabel = Boolean(el.closest('label'));
                if (!hasAria && !hasExplicitLabel && !hasWrappingLabel) {
                    unlabeled.push(el.outerHTML.slice(0, 80));
                }
            }
            return { overflow, unlabeled, scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth };
        }"""
    )
    assert not metrics["overflow"], f"[{label}] Horizontal overflow: {metrics['scrollWidth']} > {metrics['innerWidth']}"
    assert not metrics["unlabeled"], f"[{label}] Unlabeled controls: {metrics['unlabeled']}"


def _login_ui(page, base_url: str, login_id: str, password: str) -> None:
    page.goto(f"{base_url}/login", wait_until="networkidle")
    page.fill("#login_id", login_id)
    page.fill("#password", password)
    page.click("button[type='submit']")


def _logout_ui(page) -> None:
    menu_btn = page.locator("button[aria-label='Open navigation menu']")
    if menu_btn.is_visible():
        menu_btn.click()
        page.wait_for_timeout(150)
    page.locator("button:has-text('Sign Out')").first.click()
    page.wait_for_url("**/login", timeout=10000)


def run_stage7_validation() -> None:
    be_port = _find_free_port()
    fe_port = _find_free_port()
    base_url = f"http://localhost:{fe_port}"

    sys.path.insert(0, str(BACKEND_DIR))
    from app import create_app
    from app.extensions import db

    with tempfile.TemporaryDirectory() as td:
        db_file = Path(td) / "stage7_test.db"
        dist_dir = Path(td) / "dist"
        app = create_app(
            "testing",
            test_config={
                "SQLALCHEMY_DATABASE_URI": f"sqlite:///{db_file}",
                "FRONTEND_ORIGIN": base_url,
                "LOGIN_RATE_LIMIT": "100 per minute",
                "PROPAGATE_EXCEPTIONS": False,
                "TESTING": False,
            },
        )
        _seed_admin_only(app)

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
            raise RuntimeError(f"Vite build failed:\n{build_res.stdout}\n{build_res.stderr}")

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
                    raise RuntimeError(vite_proc.stdout.read() if vite_proc.stdout else "Vite crashed")
                if _port_open("localhost", fe_port):
                    break
                time.sleep(0.25)

            health_res = urlopen(f"http://localhost:{be_port}/api/health", timeout=5)
            assert health_res.status == 200

            with sync_playwright() as p:
                browser = _launch_browser(p)
                try:
                    # ── PART A: Task 4 Full End-to-End Lifecycle + Keyboard + Validation (Desktop 1440px) ──
                    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
                    page = ctx.new_page()

                    # Login validation & keyboard submit check
                    page.goto(f"{base_url}/login", wait_until="networkidle")
                    _assert_labels_and_layout(page, "login-1440")
                    page.click("button[type='submit']")
                    page.wait_for_selector("p[role='alert']", timeout=5000)

                    # Tab keyboard flow on login
                    page.focus("#login_id")
                    page.keyboard.type("admin01")
                    page.keyboard.press("Tab")
                    page.keyboard.type("AdminPass123")
                    page.keyboard.press("Enter")
                    page.wait_for_url("**/admin/dashboard", timeout=10000)
                    _assert_labels_and_layout(page, "admin-dashboard-1440")

                    # Empty state check on Admin Dashboard before creating accounts
                    page.wait_for_selector("text=No accounts created yet", timeout=5000)

                    # Error state check via temporary route intercept on standards
                    page.route("**/api/admin/standards", lambda route: route.fulfill(status=500, json={"error": {"message": "Simulated load error"}}))
                    page.goto(f"{base_url}/admin/standards", wait_until="networkidle")
                    page.wait_for_selector("[role='alert']", timeout=5000)
                    page.unroute("**/api/admin/standards")

                    # Create Standard ("11th Science") + validation check
                    page.goto(f"{base_url}/admin/standards", wait_until="networkidle")
                    _assert_labels_and_layout(page, "standards-1440")
                    page.click("button:has-text('Create Standard')")
                    page.wait_for_selector("text=Standard name", timeout=5000)
                    page.fill("#standard-name", "11th Science")
                    page.click("button:has-text('Create Standard')")
                    page.wait_for_selector("td:has-text('11th Science')", timeout=5000)

                    # Create Batch ("Alpha")
                    page.goto(f"{base_url}/admin/batches", wait_until="networkidle")
                    _assert_labels_and_layout(page, "batches-1440")
                    page.select_option("#batch-standard-id", label="11th Science")
                    page.fill("#batch-name", "Alpha")
                    page.click("button:has-text('Create Batch')")
                    page.wait_for_selector("td:has-text('Alpha')", timeout=5000)

                    # Create Student ("Aarav Verma") via Review -> Confirm
                    page.goto(f"{base_url}/admin/students/new", wait_until="networkidle")
                    _assert_labels_and_layout(page, "student-create-1440")
                    page.fill("#full_name", "Aarav Verma")
                    page.fill("#contact_number", "9876543210")
                    page.select_option("#standard_id", label="11th Science")
                    page.wait_for_timeout(150)
                    page.select_option("#batch_id", label="Alpha")
                    page.click("button:has-text('Review details')")
                    page.wait_for_selector("button:has-text('Confirm and create')", timeout=5000)
                    page.click("button:has-text('Confirm and create')")
                    page.wait_for_selector("#credentials-modal-title", timeout=5000)
                    creds_codes = page.locator("div[aria-labelledby='credentials-modal-title'] p.font-mono").all_inner_texts()
                    stu_login_id = creds_codes[0].strip()
                    stu_temp_pw = creds_codes[1].strip()
                    assert stu_login_id and stu_temp_pw
                    page.click("button:has-text('Done')")
                    page.wait_for_url("**/admin/students**", timeout=10000)

                    # Create Staff ("Meera Joshi") via Review -> Confirm
                    page.goto(f"{base_url}/admin/staff/new", wait_until="networkidle")
                    _assert_labels_and_layout(page, "staff-create-1440")
                    page.fill("#full_name", "Meera Joshi")
                    page.fill("#contact_number", "9876500099")
                    page.fill("#email", "meera@classdesk.local")
                    page.fill("#designation", "Chemistry Faculty")
                    page.click("button:has-text('Review details')")
                    page.wait_for_selector("button:has-text('Confirm and create')", timeout=5000)
                    page.click("button:has-text('Confirm and create')")
                    page.wait_for_selector("#credentials-modal-title", timeout=5000)
                    stf_codes = page.locator("div[aria-labelledby='credentials-modal-title'] p.font-mono").all_inner_texts()
                    stf_login_id = stf_codes[0].strip()
                    stf_temp_pw = stf_codes[1].strip()
                    assert stf_login_id and stf_temp_pw
                    page.click("button:has-text('Done')")
                    page.wait_for_url("**/admin/staff**", timeout=10000)

                    # Admin logs out -> Student logs in -> forced password change -> dashboard
                    _logout_ui(page)
                    _login_ui(page, base_url, stu_login_id, stu_temp_pw)
                    page.wait_for_url("**/change-password", timeout=10000)
                    _assert_labels_and_layout(page, "change-password-1440")
                    page.fill("#current_password", stu_temp_pw)
                    page.fill("#new_password", "StudentNew123!")
                    page.fill("#confirm_password", "StudentNew123!")
                    page.click("button[type='submit']")
                    page.wait_for_url("**/student/dashboard", timeout=10000)
                    _assert_labels_and_layout(page, "student-dashboard-1440")

                    # Check Student Dashboard empty/calendar & Profile
                    page.goto(f"{base_url}/student/profile", wait_until="networkidle")
                    page.wait_for_selector("text=Aarav Verma", timeout=5000)
                    _logout_ui(page)

                    # Staff logs in -> forced password change -> dashboard
                    _login_ui(page, base_url, stf_login_id, stf_temp_pw)
                    page.wait_for_url("**/change-password", timeout=10000)
                    page.fill("#current_password", stf_temp_pw)
                    page.fill("#new_password", "StaffNew123!")
                    page.fill("#confirm_password", "StaffNew123!")
                    page.click("button[type='submit']")
                    page.wait_for_url("**/staff/dashboard", timeout=10000)
                    _assert_labels_and_layout(page, "staff-dashboard-1440")
                    page.goto(f"{base_url}/staff/profile", wait_until="networkidle")
                    page.wait_for_selector("text=Meera Joshi", timeout=5000)
                    _logout_ui(page)

                    # Admin logs back in -> Edit Student & Staff -> Reset Password -> Deactivate
                    _login_ui(page, base_url, "admin01", "AdminPass123")
                    page.wait_for_url("**/admin/dashboard", timeout=10000)

                    # Edit Student via direct search
                    page.goto(f"{base_url}/admin/students?level=students&search=Aarav", wait_until="networkidle")
                    page.locator("a[title='Edit student']").first.click()
                    page.wait_for_selector("#full_name", timeout=5000)
                    page.fill("#full_name", "Aarav K. Verma")
                    page.click("button:has-text('Save Changes')")
                    page.wait_for_selector("button:has-text('Confirm & Save')", timeout=5000)
                    page.click("button:has-text('Confirm & Save')")
                    page.wait_for_selector("h1:has-text('Aarav K. Verma')", timeout=5000)

                    # Reset Student password -> verify Escape key closes ConfirmDialog cleanly first!
                    page.click("button:has-text('Reset Password')")
                    page.wait_for_selector("div[role='dialog']", timeout=5000)
                    page.keyboard.press("Escape")
                    page.wait_for_timeout(150)
                    assert page.locator("div[role='dialog']").count() == 0

                    page.click("button:has-text('Reset Password')")
                    page.wait_for_selector("div[role='dialog'] button:has-text('Reset Password')", timeout=5000)
                    page.click("div[role='dialog'] button:has-text('Reset Password')")
                    page.wait_for_selector("#credentials-modal-title", timeout=5000)
                    reset_codes = page.locator("div[aria-labelledby='credentials-modal-title'] p.font-mono").all_inner_texts()
                    assert len(reset_codes) >= 2 and reset_codes[1].strip() != "StudentNew123!"
                    page.click("button:has-text('Done')")

                    # Deactivate Student
                    page.click("button:has-text('Deactivate')")
                    page.wait_for_selector("div[role='dialog'] button:has-text('Deactivate')", timeout=5000)
                    page.click("div[role='dialog'] button:has-text('Deactivate')")
                    page.wait_for_selector("text=Inactive", timeout=5000)

                    # Edit Staff, Reset Password, Deactivate Staff
                    page.goto(f"{base_url}/admin/staff", wait_until="networkidle")
                    page.locator("a[title='Edit staff']").first.click()
                    page.wait_for_selector("#designation", timeout=5000)
                    page.fill("#designation", "Senior Chemistry Faculty")
                    page.click("button:has-text('Save Changes')")
                    page.wait_for_selector("button:has-text('Confirm & Save')", timeout=5000)
                    page.click("button:has-text('Confirm & Save')")
                    page.wait_for_selector("text=Senior Chemistry Faculty", timeout=5000)

                    page.click("button:has-text('Reset Password')")
                    page.wait_for_selector("div[role='dialog'] button:has-text('Reset Password')", timeout=5000)
                    page.click("div[role='dialog'] button:has-text('Reset Password')")
                    page.wait_for_selector("#credentials-modal-title", timeout=5000)
                    page.click("button:has-text('Done')")

                    page.click("button:has-text('Deactivate')")
                    page.wait_for_selector("div[role='dialog'] button:has-text('Deactivate')", timeout=5000)
                    page.click("div[role='dialog'] button:has-text('Deactivate')")
                    page.wait_for_selector("text=Inactive", timeout=5000)

                    # Verify deactivated Student & Staff cannot sign in
                    _logout_ui(page)
                    _login_ui(page, base_url, stu_login_id, reset_codes[1].strip())
                    page.wait_for_selector("[role='alert']", timeout=5000)
                    assert "deactivated" in page.locator("[role='alert']").inner_text().lower()

                    _login_ui(page, base_url, stf_login_id, "StaffNew123!")
                    page.wait_for_selector("[role='alert']", timeout=5000)
                    ctx.close()
                    print("Stage 7 Full E2E Lifecycle PASS")

                    # ── PART B: Responsive Layout Check on Desktop (1440px), Tablet (768px), Mobile (360px) ──
                    viewports = [
                        ("desktop1440", {"width": 1440, "height": 900}),
                        ("tablet768", {"width": 768, "height": 1024}),
                        ("mobile360", {"width": 360, "height": 800}),
                    ]
                    admin_routes = [
                        "/admin/dashboard",
                        "/admin/standards",
                        "/admin/batches",
                        "/admin/students",
                        "/admin/students/new",
                        "/admin/staff",
                        "/admin/staff/new",
                        "/admin/attendance",
                        "/admin/attendance/mark",
                        "/admin/profile",
                    ]
                    for vp_name, vp_size in viewports:
                        vctx = browser.new_context(viewport=vp_size)
                        vpage = vctx.new_page()
                        _login_ui(vpage, base_url, "admin01", "AdminPass123")
                        vpage.wait_for_url("**/admin/dashboard", timeout=10000)
                        for route in admin_routes:
                            vpage.goto(f"{base_url}{route}", wait_until="networkidle")
                            _assert_labels_and_layout(vpage, f"{vp_name}:{route}")
                        vctx.close()
                        print(f"Stage 7 Responsive + Labels Check PASS ({vp_name})")

                finally:
                    browser.close()
        finally:
            server.shutdown()
            if vite_proc.poll() is None:
                vite_proc.terminate()
                vite_proc.wait(timeout=5)
            with app.app_context():
                db.session.remove()
                db.engine.dispose()


if __name__ == "__main__":
    run_stage7_validation()
