"""Business logic for Super Admin company provisioning and CRUD operations."""

from sqlalchemy.exc import IntegrityError

from app.companies.models import Company
from app.core.crud import BaseCRUDService
from app.core.database import db
from app.core.exceptions import ConflictException, ValidationException
from app.core.utils import clean_str, slugify_code
from app.roles.services import ensure_company_admin_role
from app.users.models import User


class CompanyService(BaseCRUDService):
    model = Company
    resource_name = "Company"
    tenant_scoped = False
    search_fields = (Company.name, Company.code, Company.email)
    status_field = "is_active"
    sort_map = {
        "name": Company.name,
        "code": Company.code,
        "email": Company.email,
        "phone": Company.phone,
        "status": Company.is_active,
        "is_active": Company.is_active,
        "created_at": Company.created_at,
    }
    default_order = [Company.created_at.desc(), Company.id.desc()]

    @classmethod
    def serialize_item(cls, item: Company) -> dict:
        return item.to_dict(include_stats=True)

    @classmethod
    def get_detail(cls, company_id: int) -> dict:
        company = cls.get_or_404(company_id)
        admins = [
            u.to_dict(include_outlets=False)
            for u in User.query.filter_by(company_id=company.id).all()
            if u.is_company_admin
        ]
        data = company.to_dict(include_stats=True)
        data["company_admins"] = admins
        return data

    @classmethod
    def create(cls, data: dict, caller=None) -> dict:
        name = data["name"]
        code = data["code"].upper() if data.get("code") else slugify_code(name, fallback="COMP")
        company_email = data["email"].lower() if data.get("email") else None
        admin_email = data["admin_email"].lower()

        if Company.query.filter(db.func.lower(Company.name) == name.lower()).first():
            raise ConflictException(
                "A company with this name already exists.",
                errors={"name": "Duplicate company name."},
                code="DUPLICATE_COMPANY",
            )

        if Company.query.filter(db.func.lower(Company.code) == code.lower()).first():
            raise ConflictException(
                "A company with this code already exists.",
                errors={"code": "Duplicate company code."},
                code="DUPLICATE_COMPANY_CODE",
            )

        try:
            company = Company(
                name=name,
                code=code,
                email=company_email,
                phone=clean_str(data.get("phone")),
                address=clean_str(data.get("address")),
                is_active=bool(data.get("is_active", True)),
                created_by=caller.id if caller else None,
            )
            db.session.add(company)
            db.session.flush()

            company_admin_role = ensure_company_admin_role(
                company.id,
                created_by=caller.id if caller else None,
            )

            if User.query.filter(db.func.lower(User.email) == admin_email).first():
                db.session.rollback()
                raise ConflictException(
                    "Company Admin email is already in use. Company creation rolled back.",
                    errors={"admin_email": "Email already exists."},
                    code="DUPLICATE_ADMIN_EMAIL",
                )

            company_admin = User(
                company_id=company.id,
                role_id=company_admin_role.id,
                name=data["admin_name"],
                email=admin_email,
                phone=clean_str(data.get("admin_phone")),
                is_active=True,
                created_by=caller.id if caller else None,
            )
            company_admin.set_password(data["admin_password"])
            db.session.add(company_admin)
            db.session.commit()
        except ConflictException:
            raise
        except IntegrityError as exc:
            db.session.rollback()
            raise ConflictException(
                f"Atomic company & admin provisioning failed and was rolled back: {exc.orig}",
                code="TRANSACTION_ROLLED_BACK",
            ) from exc
        except Exception:
            db.session.rollback()
            raise

        return {
            "company": company.to_dict(include_stats=True),
            "company_admin": company_admin.to_dict(
                include_outlets=False,
                include_permissions=True,
            ),
        }

    @classmethod
    def update(cls, instance: Company, data: dict, caller=None) -> Company:
        errors = {}

        if "name" in data:
            existing = Company.query.filter(
                db.func.lower(Company.name) == data["name"].lower(),
                Company.id != instance.id,
            ).first()
            if existing:
                errors["name"] = "Another company already uses this name."
            else:
                instance.name = data["name"]

        if "code" in data:
            code = data["code"].upper()
            existing = Company.query.filter(
                db.func.lower(Company.code) == code.lower(),
                Company.id != instance.id,
            ).first()
            if existing:
                errors["code"] = "Another company already uses this code."
            else:
                instance.code = code

        if "email" in data:
            instance.email = data["email"].lower() if data["email"] else None
        if "phone" in data:
            instance.phone = clean_str(data["phone"])
        if "address" in data:
            instance.address = clean_str(data["address"])
        if "is_active" in data:
            instance.is_active = data["is_active"]

        if errors:
            raise ValidationException("Validation failed.", errors=errors, code="VALIDATION_ERROR")

        db.session.commit()
        return instance
