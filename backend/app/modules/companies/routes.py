from flask import Blueprint, g, request
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError

from app.common.auth_guard import require_super_admin
from app.common.responses import apply_sorting, error_response, paginate_query, success_response
from app.common.validators import (
    clean_str,
    parse_status_filter,
    slugify_code,
    validate_email_value,
    validate_password_value,
    validate_required_fields,
)
from app.extensions import db
from app.modules.companies.models import Company
from app.modules.roles.service import ensure_company_admin_role
from app.modules.users.models import User

companies_bp = Blueprint('companies', __name__, url_prefix='/api/companies')


@companies_bp.route('', methods=['GET'])
@require_super_admin
def list_companies():
    search = clean_str(request.args.get('search'))
    status_filter = parse_status_filter(request.args.get('status'))

    query = Company.query
    if search:
        pattern = f'%{search}%'
        query = query.filter(
            or_(
                Company.name.ilike(pattern),
                Company.code.ilike(pattern),
                Company.email.ilike(pattern),
            )
        )
    if status_filter is not None:
        query = query.filter(Company.is_active.is_(status_filter))

    query = apply_sorting(
        query,
        {
            'name': Company.name,
            'code': Company.code,
            'email': Company.email,
            'phone': Company.phone,
            'status': Company.is_active,
            'is_active': Company.is_active,
            'created_at': Company.created_at,
        },
        [Company.created_at.desc(), Company.id.desc()],
    )
    result = paginate_query(query, lambda c: c.to_dict(include_stats=True))
    return success_response(data=result)


@companies_bp.route('', methods=['POST'])
@require_super_admin
def create_company():
    """
    FR-01: Create a company and automatically provision exactly one initial Company Admin
    inside the same database transaction. If Company Admin creation fails, roll back company creation.
    """
    data = request.get_json(silent=True) or {}

    admin_data = data.get('admin') if isinstance(data.get('admin'), dict) else {}
    admin_name = clean_str(admin_data.get('name') or data.get('admin_name'))
    admin_email_raw = clean_str(admin_data.get('email') or data.get('admin_email'))
    admin_password = admin_data.get('password') or data.get('admin_password')
    admin_phone = clean_str(admin_data.get('phone') or data.get('admin_phone'))

    errors = validate_required_fields(data, ['name'])

    company_email = clean_str(data.get('email'))
    if company_email:
        ok, norm_or_err = validate_email_value(company_email)
        if not ok:
            errors['email'] = norm_or_err
        else:
            company_email = norm_or_err

    if not admin_name:
        errors['admin_name'] = 'Initial Company Admin name is required.'

    ok_email, admin_email_or_err = validate_email_value(admin_email_raw)
    if not ok_email:
        errors['admin_email'] = admin_email_or_err

    ok_pwd, pwd_or_err = validate_password_value(admin_password, min_len=6)
    if not ok_pwd:
        errors['admin_password'] = pwd_or_err

    if errors:
        return error_response('Validation failed.', 400, errors=errors, code='VALIDATION_ERROR')

    name = clean_str(data.get('name'))
    code = clean_str(data.get('code'))
    code = code.upper() if code else slugify_code(name, fallback='COMP')

    if Company.query.filter(db.func.lower(Company.name) == name.lower()).first():
        return error_response(
            'A company with this name already exists.',
            409,
            errors={'name': 'Duplicate company name.'},
            code='DUPLICATE_COMPANY',
        )

    if Company.query.filter(db.func.lower(Company.code) == code.lower()).first():
        return error_response(
            'A company with this code already exists.',
            409,
            errors={'code': 'Duplicate company code.'},
            code='DUPLICATE_COMPANY_CODE',
        )

    try:
        company = Company(
            name=name,
            code=code,
            email=company_email,
            phone=clean_str(data.get('phone')),
            address=clean_str(data.get('address')),
            is_active=bool(data.get('is_active', True)),
            created_by=g.current_user.id,
        )
        db.session.add(company)
        db.session.flush()

        company_admin_role = ensure_company_admin_role(company.id, created_by=g.current_user.id)

        if User.query.filter(db.func.lower(User.email) == admin_email_or_err.lower()).first():
            db.session.rollback()
            return error_response(
                'Company Admin email is already in use. Company creation rolled back.',
                409,
                errors={'admin_email': 'Email already exists.'},
                code='DUPLICATE_ADMIN_EMAIL',
            )

        company_admin = User(
            company_id=company.id,
            role_id=company_admin_role.id,
            name=admin_name,
            email=admin_email_or_err,
            phone=admin_phone,
            is_active=True,
            created_by=g.current_user.id,
        )
        company_admin.set_password(pwd_or_err)
        db.session.add(company_admin)
        db.session.commit()
    except IntegrityError as exc:
        db.session.rollback()
        return error_response(
            f'Atomic company & admin provisioning failed and was rolled back: {str(exc.orig)}',
            409,
            code='TRANSACTION_ROLLED_BACK',
        )
    except Exception:
        db.session.rollback()
        raise

    return success_response(
        data={
            'company': company.to_dict(include_stats=True),
            'company_admin': company_admin.to_dict(include_outlets=False, include_permissions=True),
        },
        message='Company and initial Company Admin created successfully.',
        status_code=201,
    )


@companies_bp.route('/<int:company_id>', methods=['GET'])
@require_super_admin
def get_company(company_id):
    company = db.session.get(Company, company_id)
    if not company:
        return error_response('Company not found.', 404, code='NOT_FOUND')

    admins = [
        u.to_dict(include_outlets=False)
        for u in User.query.filter_by(company_id=company.id).all()
        if u.is_company_admin
    ]
    data = company.to_dict(include_stats=True)
    data['company_admins'] = admins
    return success_response(data=data)


@companies_bp.route('/<int:company_id>', methods=['PATCH'])
@require_super_admin
def update_company(company_id):
    company = db.session.get(Company, company_id)
    if not company:
        return error_response('Company not found.', 404, code='NOT_FOUND')

    data = request.get_json(silent=True) or {}
    errors = {}

    if 'name' in data:
        name = clean_str(data.get('name'))
        if not name:
            errors['name'] = 'Company name cannot be empty.'
        else:
            existing = Company.query.filter(
                db.func.lower(Company.name) == name.lower(),
                Company.id != company.id,
            ).first()
            if existing:
                errors['name'] = 'Another company already uses this name.'
            else:
                company.name = name

    if 'code' in data:
        code = clean_str(data.get('code'))
        if not code:
            errors['code'] = 'Company code cannot be empty.'
        else:
            code = code.upper()
            existing = Company.query.filter(
                db.func.lower(Company.code) == code.lower(),
                Company.id != company.id,
            ).first()
            if existing:
                errors['code'] = 'Another company already uses this code.'
            else:
                company.code = code

    if 'email' in data:
        email = clean_str(data.get('email'))
        if email:
            ok, norm_or_err = validate_email_value(email)
            if not ok:
                errors['email'] = norm_or_err
            else:
                company.email = norm_or_err
        else:
            company.email = None

    if 'phone' in data:
        company.phone = clean_str(data.get('phone'))

    if 'address' in data:
        company.address = clean_str(data.get('address'))

    if 'is_active' in data and isinstance(data['is_active'], bool):
        company.is_active = data['is_active']

    if errors:
        return error_response('Validation failed.', 400, errors=errors, code='VALIDATION_ERROR')

    db.session.commit()
    return success_response(
        data=company.to_dict(include_stats=True),
        message='Company updated successfully.',
    )


@companies_bp.route('/<int:company_id>/status', methods=['PATCH'])
@require_super_admin
def toggle_company_status(company_id):
    company = db.session.get(Company, company_id)
    if not company:
        return error_response('Company not found.', 404, code='NOT_FOUND')

    data = request.get_json(silent=True) or {}
    if 'is_active' in data and isinstance(data['is_active'], bool):
        company.is_active = data['is_active']
    else:
        company.is_active = not company.is_active

    db.session.commit()
    state = 'activated' if company.is_active else 'deactivated'
    return success_response(
        data=company.to_dict(include_stats=True),
        message=f'Company {state} successfully.',
    )
