import pytest
from sqlalchemy.exc import IntegrityError

from app import create_app
from app.extensions import db
from app.models import AdminProfile, Batch, Standard, Student, User


@pytest.fixture()
def app(tmp_path):
    db_file = tmp_path / "test_stage1.db"
    flask_app = create_app(
        "testing",
        test_config={
            "SQLALCHEMY_DATABASE_URI": f"sqlite:///{db_file}",
        },
    )
    with flask_app.app_context():
        db.create_all()
        yield flask_app
        db.session.remove()
        db.drop_all()


def test_health_endpoint(app):
    client = app.test_client()
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.get_json() == {"status": "ok", "database": "connected"}


def test_create_admin_cli(app):
    runner = app.test_cli_runner()
    result = runner.invoke(
        args=["create-admin"],
        input="AdminUser\nPrimary Admin\nadmin@institute.local\nStrongPass123\nStrongPass123\n",
    )
    assert result.exit_code == 0, result.output
    assert "StrongPass123" not in result.output

    with app.app_context():
        user = db.session.query(User).filter_by(login_id="adminuser").one()
        assert user.role == "admin"
        assert user.is_active is True
        assert user.must_change_password is True
        assert user.check_password("StrongPass123")
        profile = db.session.query(AdminProfile).filter_by(user_id=user.id).one()
        assert profile.full_name == "Primary Admin"


def test_case_insensitive_login_id_and_batch_standard_constraint(app):
    with app.app_context():
        u1 = User(login_id="AdminOne", role="admin")
        u1.set_password("StrongPass123")
        db.session.add(u1)
        db.session.commit()

        dup = User(login_id="adminone", role="admin")
        dup.set_password("OtherPass123")
        db.session.add(dup)
        with pytest.raises(IntegrityError):
            db.session.commit()
        db.session.rollback()

        std_a = Standard(name="10th")
        std_b = Standard(name="12th")
        db.session.add_all([std_a, std_b])
        db.session.flush()

        batch_a = Batch(name="Morning", standard_id=std_a.id)
        batch_b = Batch(name="Evening", standard_id=std_b.id)
        db.session.add_all([batch_a, batch_b])
        db.session.commit()

        stu_user = User(login_id="stu001", role="student")
        stu_user.set_password("TempPass123")
        db.session.add(stu_user)
        db.session.flush()

        invalid_student = Student(
            user_id=stu_user.id,
            student_code="STU-0001",
            full_name="Mismatched Student",
            contact_number="9999999999",
            standard_id=std_a.id,
            batch_id=batch_b.id,
        )
        db.session.add(invalid_student)
        with pytest.raises(IntegrityError):
            db.session.commit()
        db.session.rollback()
