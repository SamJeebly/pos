from flask import g, request
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.modules.companies.models import Company
from app.modules.companies.schemas import CompanyCreateSchema, CompanyUpdateSchema
from app.modules.roles.service import ensure_company_admin_role
from app.modules.users.models import User
from app.utils.auth_guard import require_super_admin
from app.utils.resource import BaseResource, ModelResource
from app.utils.schema import StatusToggleSchema
from app.utils.validators import clean_str, parse_status_filter, slugify_code


class CompanyListResource(ModelResource):
    decorators = [require_super_admin]
    model = Company
    sort_map = {
        'name': Company.name,
        'code': Company.code,
        'email': Company.email,
        'phone': Company.phone,
        'status': Company.is_active,
        'is_active': Company.is_active,
        'created_at': Company.created_at,
    }
    default_order = [Company.created_at.desc(), Company.id.desc()]

    def apply_filters(self, query):
        search = clean_str(request.args.get('search'))
        status_filter = parse_status_filter(request.args.get('status'))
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
        return query

    def serialize_item(self, item):
        return item.to_dict(include_stats=True)

    def get(self):
        return self.ok(data=self.paginated_list())

    def post(self):
        data = self.load_schema(CompanyCreateSchema)
        name = data['name']
        code = data['code'].upper() if data.get('code') else slugify_code(name, fallback='COMP')
        company_email = data['email'].lower() if data.get('email') else None
        admin_email = data['admin_email'].lower()

        if Company.query.filter(db.func.lower(Company.name) == name.lower()).first():
            return self.fail(
                'A company with this name already exists.',
                409,
                errors={'name': 'Duplicate company name.'},
                code='DUPLICATE_COMPANY',
            )

        if Company.query.filter(db.func.lower(Company.code) == code.lower()).first():
            return self.fail(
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

            if User.query.filter(db.func.lower(User.email) == admin_email).first():
                db.session.rollback()
                return self.fail(
                    'Company Admin email is already in use. Company creation rolled back.',
                    409,
                    errors={'admin_email': 'Email already exists.'},
                    code='DUPLICATE_ADMIN_EMAIL',
                )

            company_admin = User(
                company_id=company.id,
                role_id=company_admin_role.id,
                name=data['admin_name'],
                email=admin_email,
                phone=clean_str(data.get('admin_phone')),
                is_active=True,
                created_by=g.current_user.id,
            )
            company_admin.set_password(data['admin_password'])
            db.session.add(company_admin)
            db.session.commit()
        except IntegrityError as exc:
            db.session.rollback()
            return self.fail(
                f'Atomic company & admin provisioning failed and was rolled back: {str(exc.orig)}',
                409,
                code='TRANSACTION_ROLLED_BACK',
            )
        except Exception:
            db.session.rollback()
            raise

        return self.created(
            data={
                'company': company.to_dict(include_stats=True),
                'company_admin': company_admin.to_dict(include_outlets=False, include_permissions=True),
            },
            message='Company and initial Company Admin created successfully.',
        )


class CompanyDetailResource(BaseResource):
    decorators = [require_super_admin]

    def get(self, company_id):
        company = db.session.get(Company, company_id)
        if not company:
            return self.fail('Company not found.', 404, code='NOT_FOUND')
        admins = [
            u.to_dict(include_outlets=False)
            for u in User.query.filter_by(company_id=company.id).all()
            if u.is_company_admin
        ]
        data = company.to_dict(include_stats=True)
        data['company_admins'] = admins
        return self.ok(data=data)

    def patch(self, company_id):
        company = db.session.get(Company, company_id)
        if not company:
            return self.fail('Company not found.', 404, code='NOT_FOUND')

        data = self.load_schema(CompanyUpdateSchema, partial=True)
        errors = {}

        if 'name' in data:
            existing = Company.query.filter(
                db.func.lower(Company.name) == data['name'].lower(),
                Company.id != company.id,
            ).first()
            if existing:
                errors['name'] = 'Another company already uses this name.'
            else:
                company.name = data['name']

        if 'code' in data:
            code = data['code'].upper()
            existing = Company.query.filter(
                db.func.lower(Company.code) == code.lower(),
                Company.id != company.id,
            ).first()
            if existing:
                errors['code'] = 'Another company already uses this code.'
            else:
                company.code = code

        if 'email' in data:
            company.email = data['email'].lower() if data['email'] else None
        if 'phone' in data:
            company.phone = clean_str(data['phone'])
        if 'address' in data:
            company.address = clean_str(data['address'])
        if 'is_active' in data:
            company.is_active = data['is_active']

        if errors:
            return self.fail('Validation failed.', 400, errors=errors, code='VALIDATION_ERROR')

        db.session.commit()
        return self.ok(data=company.to_dict(include_stats=True), message='Company updated successfully.')


class CompanyStatusResource(BaseResource):
    decorators = [require_super_admin]

    def patch(self, company_id):
        company = db.session.get(Company, company_id)
        if not company:
            return self.fail('Company not found.', 404, code='NOT_FOUND')

        data = self.load_schema(StatusToggleSchema, partial=True)
        if data.get('is_active') is not None:
            company.is_active = data['is_active']
        else:
            company.is_active = not company.is_active

        db.session.commit()
        state = 'activated' if company.is_active else 'deactivated'
        return self.ok(data=company.to_dict(include_stats=True), message=f'Company {state} successfully.')
