"""Application configuration classes for development, testing, and production."""

import os
from datetime import timedelta

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
INSTANCE_DIR = os.path.join(BASE_DIR, "instance")


class BaseConfig:
    SECRET_KEY = os.environ.get("SECRET_KEY", "odms-dev-secret-key-change-me")
    JWT_SECRET_KEY = os.environ.get("JWT_SECRET_KEY", "odms-dev-jwt-secret-key-change-me")
    JWT_EXPIRES_DELTA = timedelta(hours=int(os.environ.get("JWT_EXPIRES_HOURS", "12")))
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    JSON_SORT_KEYS = False
    CORS_ORIGINS = [
        o.strip()
        for o in os.environ.get(
            "CORS_ORIGINS",
            "http://localhost:4200,http://127.0.0.1:4200,http://localhost:4201,http://127.0.0.1:4201",
        ).split(",")
        if o.strip()
    ]


class DevelopmentConfig(BaseConfig):
    DEBUG = True
    SQLALCHEMY_DATABASE_URI = (
        os.environ.get("DATABASE_URL")
        or f"sqlite:///{os.path.join(INSTANCE_DIR, 'odms.db').replace(os.sep, '/')}"
    )


class TestingConfig(BaseConfig):
    TESTING = True
    DEBUG = False
    SQLALCHEMY_DATABASE_URI = "sqlite:///:memory:"
    JWT_SECRET_KEY = "test-jwt-secret-key-odms-minimum-32-bytes-long-2026"


class ProductionConfig(BaseConfig):
    DEBUG = False
    SQLALCHEMY_DATABASE_URI = (
        os.environ.get("DATABASE_URL")
        or f"sqlite:///{os.path.join(INSTANCE_DIR, 'odms.db').replace(os.sep, '/')}"
    )


CONFIG_MAP = {
    "development": DevelopmentConfig,
    "testing": TestingConfig,
    "production": ProductionConfig,
    "default": DevelopmentConfig,
}
