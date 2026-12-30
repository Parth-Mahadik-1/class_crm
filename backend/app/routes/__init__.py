from flask import Blueprint, Flask

from app.routes.admin import admin_bp
from app.routes.auth import auth_bp
from app.routes.health import health_bp
from app.routes.notifications import notifications_bp
from app.routes.staff import staff_bp
from app.routes.student import student_bp


def register_blueprints(app: Flask) -> None:
    api_bp = Blueprint("api", __name__, url_prefix="/api")
    api_bp.register_blueprint(health_bp)
    api_bp.register_blueprint(auth_bp)
    api_bp.register_blueprint(notifications_bp)
    api_bp.register_blueprint(admin_bp)
    api_bp.register_blueprint(student_bp)
    api_bp.register_blueprint(staff_bp)
    app.register_blueprint(api_bp)
