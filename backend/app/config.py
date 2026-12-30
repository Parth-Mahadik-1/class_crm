from datetime import timedelta
import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")


def _parse_bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _normalize_database_url(raw_url: str | None) -> str | None:
    if not raw_url:
        return None
    url = raw_url.strip()
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        lower_url = url.lower()
        if (".supabase.co" in lower_url or ".supabase.com" in lower_url) and "sslmode=" not in lower_url:
            sep = "&" if "?" in url else "?"
            url = f"{url}{sep}sslmode=require"
    return url


class BaseConfig:
    """Base configuration shared across all environments."""

    INSTITUTE_NAME = os.environ.get("INSTITUTE_NAME", "ClassDesk").strip() or "ClassDesk"
    SECRET_KEY = os.environ.get("SECRET_KEY", "")
    JWT_SECRET_KEY = os.environ.get("JWT_SECRET_KEY", "")

    SQLALCHEMY_DATABASE_URI = _normalize_database_url(os.environ.get("DATABASE_URL"))
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = {
        "pool_pre_ping": True,
    }

    FRONTEND_ORIGIN = os.environ.get("FRONTEND_ORIGIN", "http://localhost:5173")

    # JWT in HttpOnly cookies with CSRF protection
    JWT_TOKEN_LOCATION = ["cookies"]
    JWT_COOKIE_HTTPONLY = True
    JWT_COOKIE_SAMESITE = "Lax"
    JWT_COOKIE_PATH = "/"
    JWT_COOKIE_CSRF_PROTECT = True
    JWT_CSRF_IN_COOKIES = True
    JWT_CSRF_CHECK_FORM = False
    JWT_ACCESS_CSRF_HEADER_NAME = "X-CSRF-TOKEN"
    JWT_CSRF_METHODS = ["POST", "PUT", "PATCH", "DELETE"]
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(
        minutes=int(os.environ.get("JWT_ACCESS_TOKEN_EXPIRES_MINUTES", "480"))
    )

    RATELIMIT_STORAGE_URI = os.environ.get("RATELIMIT_STORAGE_URI", "memory://")
    RATELIMIT_HEADERS_ENABLED = True
    LOGIN_RATE_LIMIT = os.environ.get("LOGIN_RATE_LIMIT", "10 per minute")
    LOG_REQUEST_DURATION = _parse_bool(os.environ.get("LOG_REQUEST_DURATION"), default=False)


class DevelopmentConfig(BaseConfig):
    """Local HTTP development configuration."""

    DEBUG = True
    LOG_REQUEST_DURATION = _parse_bool(os.environ.get("LOG_REQUEST_DURATION"), default=True)
    JWT_COOKIE_SECURE = _parse_bool(os.environ.get("JWT_COOKIE_SECURE"), default=False)
    SECRET_KEY = os.environ.get("SECRET_KEY") or os.urandom(32).hex()
    JWT_SECRET_KEY = os.environ.get("JWT_SECRET_KEY") or os.urandom(32).hex()


class ProductionConfig(BaseConfig):
    """Production configuration enforcing HTTPS cookies and explicit secrets."""

    DEBUG = False
    JWT_COOKIE_SECURE = True


class TestingConfig(BaseConfig):
    """Automated test suite configuration."""

    TESTING = True
    DEBUG = False
    SECRET_KEY = "test-secret-key-with-at-least-32-bytes-length"
    JWT_SECRET_KEY = "test-jwt-secret-key-with-at-least-32-bytes"
    JWT_COOKIE_SECURE = False
    RATELIMIT_ENABLED = True
    RATELIMIT_STORAGE_URI = "memory://"


CONFIG_MAP = {
    "development": DevelopmentConfig,
    "production": ProductionConfig,
    "testing": TestingConfig,
}
