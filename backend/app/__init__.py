import os

from dotenv import load_dotenv
from flask import Flask
from flask_cors import CORS
from sqlalchemy import event
from sqlalchemy.engine import Engine

from app.config import CONFIG_MAP, INSTANCE_DIR
from app.extensions import db, migrate
from app.utils.exceptions import APIException
from app.utils.responses import error_response, success_response

load_dotenv()


@event.listens_for(Engine, 'connect')
def _enable_sqlite_foreign_keys(dbapi_connection, _connection_record):
    """Ensure SQLite strictly enforces FOREIGN KEY constraints like PostgreSQL/MySQL."""
    module_name = type(dbapi_connection).__module__
    if 'sqlite3' in module_name:
        cursor = dbapi_connection.cursor()
        cursor.execute('PRAGMA foreign_keys=ON')
        cursor.close()


def create_app(config_name: str = None):
    os.makedirs(INSTANCE_DIR, exist_ok=True)

    app = Flask(__name__, instance_path=INSTANCE_DIR)
    env_name = config_name or os.environ.get('FLASK_ENV', 'development')
    config_cls = CONFIG_MAP.get(env_name, CONFIG_MAP['default'])
    app.config.from_object(config_cls)

    db.init_app(app)
    migrate.init_app(app, db)
    cors_origins = list(app.config['CORS_ORIGINS'])
    cors_origins.append(r'^https?://(localhost|127\.0\.0\.1)(:\d+)?$')
    CORS(
        app,
        resources={r'/api/*': {'origins': cors_origins}},
        supports_credentials=True,
    )

    # Import all modular models & blueprints so SQLAlchemy & Alembic discover every table
    from app.modules.auth import auth_bp  # noqa: F401
    from app.modules.companies import companies_bp  # noqa: F401
    from app.modules.dashboard import dashboard_bp  # noqa: F401
    from app.modules.docs import docs_bp  # noqa: F401
    from app.modules.outlets import outlets_bp  # noqa: F401
    from app.modules.riders import riders_bp  # noqa: F401
    from app.modules.roles import roles_bp  # noqa: F401
    from app.modules.users import users_bp  # noqa: F401

    app.register_blueprint(auth_bp)
    app.register_blueprint(dashboard_bp)
    app.register_blueprint(companies_bp)
    app.register_blueprint(roles_bp)
    app.register_blueprint(users_bp)
    app.register_blueprint(outlets_bp)
    app.register_blueprint(riders_bp)
    app.register_blueprint(docs_bp)

    @app.route('/', methods=['GET'])
    def index():
        return success_response(
            data={
                'service': 'ODMS - Order Delivery Management System API',
                'status': 'ok',
                'docs': '/api/docs',
                'openapi': '/api/openapi.json',
                'health': '/api/health',
            },
            message='ODMS Backend is running.',
        )

    @app.route('/api/health', methods=['GET'])
    def health():
        return success_response(data={'status': 'ok', 'service': 'odms-backend'})

    @app.errorhandler(APIException)
    def handle_api_exception(exc: APIException):
        return error_response(exc.message, exc.status_code, errors=exc.errors, code=exc.code)

    @app.errorhandler(404)
    def handle_404(_err):
        return error_response('Requested resource was not found.', 404, code='NOT_FOUND')

    @app.errorhandler(405)
    def handle_405(_err):
        return error_response('HTTP method not allowed on this endpoint.', 405, code='METHOD_NOT_ALLOWED')

    @app.errorhandler(500)
    def handle_500(_err):
        db.session.rollback()
        return error_response('An unexpected internal server error occurred.', 500, code='INTERNAL_ERROR')

    @app.cli.command('seed')
    def seed_command():
        """Seed system roles, Super Admin, and demo multi-tenant data."""
        from app.seed import seed_system_defaults
        seed_system_defaults(include_demo_data=True)
        print('Database seeded successfully.')

    return app
