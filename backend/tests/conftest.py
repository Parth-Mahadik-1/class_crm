import pytest

from app import create_app
from app.extensions import db, limiter
from app.models import AdminProfile, Batch, Staff, Standard, Student, User


@pytest.fixture()
def app(tmp_path):
    db_file = tmp_path / "test_crm.db"
    flask_app = create_app(
        "testing",
        test_config={
            "SQLALCHEMY_DATABASE_URI": f"sqlite:///{db_file}",
            "LOGIN_RATE_LIMIT": "20 per minute",
        },
    )
    with flask_app.app_context():
        limiter.reset()
        db.create_all()

    yield flask_app

    with flask_app.app_context():
        db.session.remove()
        db.drop_all()
        db.engine.dispose()


@pytest.fixture()
def client(app):
    return app.test_client()


@pytest.fixture()
def seed_users(app):
    with app.app_context():
        std = Standard(name="10th")
        db.session.add(std)
        db.session.flush()

        batch = Batch(name="Morning", standard_id=std.id)
        db.session.add(batch)
        db.session.flush()

        admin_user = User(
            login_id="admin01",
            role="admin",
            is_active=True,
            must_change_password=False,
        )
        admin_user.set_password("AdminPass123")
        db.session.add(admin_user)
        db.session.flush()
        db.session.add(
            AdminProfile(
                user_id=admin_user.id,
                full_name="Institute Admin",
                email="admin@institute.local",
            )
        )

        student_user = User(
            login_id="stu-0001",
            role="student",
            is_active=True,
            must_change_password=False,
        )
        student_user.set_password("StudentPass123")
        db.session.add(student_user)
        db.session.flush()
        db.session.add(
            Student(
                user_id=student_user.id,
                student_code="STU-0001",
                full_name="Aarav Sharma",
                contact_number="9876543210",
                standard_id=std.id,
                batch_id=batch.id,
            )
        )

        staff_user = User(
            login_id="stf-0001",
            role="staff",
            is_active=True,
            must_change_password=False,
        )
        staff_user.set_password("StaffPass123")
        db.session.add(staff_user)
        db.session.flush()
        db.session.add(
            Staff(
                user_id=staff_user.id,
                staff_code="STF-0001",
                full_name="Priya Mehta",
                contact_number="9876500001",
                email="priya@institute.local",
                designation="Physics Faculty",
            )
        )

        inactive_user = User(
            login_id="stu-inactive",
            role="student",
            is_active=False,
            must_change_password=False,
        )
        inactive_user.set_password("InactivePass123")
        db.session.add(inactive_user)
        db.session.flush()
        db.session.add(
            Student(
                user_id=inactive_user.id,
                student_code="STU-0002",
                full_name="Inactive Student",
                contact_number="9876543211",
                standard_id=std.id,
                batch_id=batch.id,
            )
        )

        pending_user = User(
            login_id="stu-pending",
            role="student",
            is_active=True,
            must_change_password=True,
        )
        pending_user.set_password("TempPass123")
        db.session.add(pending_user)
        db.session.flush()
        db.session.add(
            Student(
                user_id=pending_user.id,
                student_code="STU-0003",
                full_name="Pending Password Student",
                contact_number="9876543212",
                standard_id=std.id,
                batch_id=batch.id,
            )
        )

        db.session.commit()
        return {
            "admin_id": admin_user.id,
            "student_id": student_user.id,
            "staff_id": staff_user.id,
            "inactive_id": inactive_user.id,
            "pending_id": pending_user.id,
        }
