import importlib
import os
import time
from flask import Flask, g, jsonify, request
from flask_jwt_extended.exceptions import CSRFError
from sqlalchemy import event
from werkzeug.exceptions import HTTPException

from app.cli import register_cli_commands
from app.config import CONFIG_MAP
from app.extensions import cors, db, jwt, limiter, migrate
from app.routes import register_blueprints
from app.utils.errors import AppError, error_response


def create_app(config_name: str | None = None, test_config: dict | None = None) -> Flask:
    """Create and configure the Flask application instance."""
    flask_app = Flask(__name__)

    env_name = config_name or os.environ.get("FLASK_ENV", "development")
    config_cls = CONFIG_MAP.get(env_name, CONFIG_MAP["development"])
    flask_app.config.from_object(config_cls)

    if test_config:
        flask_app.config.update(test_config)

    if env_name == "production" and not test_config:
        for required_key in ("SQLALCHEMY_DATABASE_URI", "JWT_SECRET_KEY", "SECRET_KEY"):
            if not flask_app.config.get(required_key):
                raise RuntimeError(f"Missing required production configuration: {required_key}")

    db_uri = flask_app.config.get("SQLALCHEMY_DATABASE_URI")
    if not db_uri:
        raise RuntimeError(
            "SQLALCHEMY_DATABASE_URI is not configured. Set DATABASE_URL in backend/.env."
        )

    is_sqlite = db_uri.startswith("sqlite")

    db.init_app(flask_app)
    with flask_app.app_context():
        # Register models with SQLAlchemy metadata for Flask-Migrate.
        importlib.import_module("app.models")

        if is_sqlite:
            @event.listens_for(db.engine, "connect")
            def _enable_sqlite_foreign_keys(dbapi_connection, _connection_record):
                cursor = dbapi_connection.cursor()
                cursor.execute("PRAGMA foreign_keys=ON")
                cursor.close()

    migrate.init_app(flask_app, db, render_as_batch=is_sqlite)
    jwt.init_app(flask_app)
    limiter.init_app(flask_app)
    cors.init_app(
        flask_app,
        resources={r"/api/*": {"origins": [flask_app.config["FRONTEND_ORIGIN"]]}},
        supports_credentials=True,
        allow_headers=["Content-Type", "X-CSRF-TOKEN"],
        methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    )

    register_blueprints(flask_app)
    register_cli_commands(flask_app)
    _register_request_timing(flask_app)
    _register_jwt_handlers()
    _register_error_handlers(flask_app)

    return flask_app


def _register_request_timing(app: Flask) -> None:
    @app.before_request
    def _start_timer():
        g._request_start_time = time.perf_counter()

    @app.after_request
    def _log_duration(response):
        start = getattr(g, "_request_start_time", None)
        if start is not None:
            elapsed_ms = (time.perf_counter() - start) * 1000.0
            response.headers["X-Response-Time-Ms"] = f"{elapsed_ms:.2f}"
            if app.config.get("LOG_REQUEST_DURATION"):
                app.logger.info(
                    "%s %s -> %s (%.2f ms)",
                    request.method,
                    request.path,
                    response.status_code,
                    elapsed_ms,
                )
        return response


def _register_jwt_handlers() -> None:
    @jwt.unauthorized_loader
    def handle_missing_token(_reason: str):
        return error_response("Authentication required.", 401, "UNAUTHORIZED")

    @jwt.invalid_token_loader
    def handle_invalid_token(_reason: str):
        return error_response("Invalid authentication token.", 401, "INVALID_TOKEN")

    @jwt.expired_token_loader
    def handle_expired_token(_jwt_header, _jwt_payload):
        return error_response(
            "Your session has expired. Please sign in again.",
            401,
            "TOKEN_EXPIRED",
        )

    @jwt.revoked_token_loader
    def handle_revoked_token(_jwt_header, _jwt_payload):
        return error_response(
            "Your session is no longer valid. Please sign in again.",
            401,
            "SESSION_REVOKED",
        )


def _register_error_handlers(app: Flask) -> None:
    @app.errorhandler(AppError)
    def handle_app_error(err: AppError):
        return error_response(err.message, err.status_code, err.code, err.details)

    @app.errorhandler(CSRFError)
    def handle_csrf_error(_err: CSRFError):
        return error_response("Missing or invalid CSRF token.", 401, "CSRF_ERROR")

    @app.errorhandler(404)
    def handle_not_found(_err):
        return jsonify({"error": {"code": "NOT_FOUND", "message": "Resource not found."}}), 404

    @app.errorhandler(405)
    def handle_method_not_allowed(_err):
        return (
            jsonify({"error": {"code": "METHOD_NOT_ALLOWED", "message": "Method not allowed."}}),
            405,
        )

    @app.errorhandler(429)
    def handle_rate_limit(_err):
        return (
            jsonify(
                {
                    "error": {
                        "code": "RATE_LIMITED",
                        "message": "Too many requests. Please try again shortly.",
                    }
                }
            ),
            429,
        )

    @app.errorhandler(500)
    def handle_internal_error(_err):
        return (
            jsonify(
                {
                    "error": {
                        "code": "INTERNAL_ERROR",
                        "message": "An unexpected error occurred.",
                    }
                }
            ),
            500,
        )

    @app.errorhandler(HTTPException)
    def handle_http_exception(err: HTTPException):
        return (
            jsonify(
                {
                    "error": {
                        "code": "HTTP_ERROR",
                        "message": err.name or "Request could not be processed.",
                    }
                }
            ),
            err.code or 400,
        )

    @app.errorhandler(Exception)
    def handle_unexpected_exception(err: Exception):
        app.logger.error("Unhandled server exception: %s", type(err).__name__)
        return (
            jsonify(
                {
                    "error": {
                        "code": "INTERNAL_ERROR",
                        "message": "An unexpected error occurred.",
                    }
                }
            ),
            500,
        )
