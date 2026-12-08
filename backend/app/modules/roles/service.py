from app.common.permissions import (
    ALL_PERMISSION_CODES,
    COMPANY_PERMISSION_CODES,
    SYSTEM_ROLE_COMPANY_ADMIN,
    SYSTEM_ROLE_SUPER_ADMIN,
)
from app.extensions import db
from app.modules.roles.models import Role, RolePermission


def ensure_super_admin_role():
    role = Role.query.filter_by(code=SYSTEM_ROLE_SUPER_ADMIN, is_system=True, company_id=None).first()
    if not role:
        role = Role(
            company_id=None,
            name='Super Admin',
            code=SYSTEM_ROLE_SUPER_ADMIN,
            description='Global system administrator with full access across all companies.',
            is_system=True,
            is_active=True,
        )
        db.session.add(role)
        db.session.flush()

    existing = {rp.permission_code for rp in role.permissions}
    for code in sorted(ALL_PERMISSION_CODES):
        if code not in existing:
            db.session.add(RolePermission(role_id=role.id, permission_code=code))
    db.session.flush()
    return role


def ensure_company_admin_role(company_id: int, created_by: int = None):
    role = Role.query.filter_by(
        company_id=company_id,
        code=SYSTEM_ROLE_COMPANY_ADMIN,
        is_system=True,
    ).first()
    if not role:
        role = Role(
            company_id=company_id,
            name='Company Admin',
            code=SYSTEM_ROLE_COMPANY_ADMIN,
            description='System role with full access to all modules within the company.',
            is_system=True,
            is_active=True,
            created_by=created_by,
        )
        db.session.add(role)
        db.session.flush()

    existing = {rp.permission_code for rp in role.permissions}
    for code in sorted(COMPANY_PERMISSION_CODES):
        if code not in existing:
            db.session.add(RolePermission(role_id=role.id, permission_code=code))
    db.session.flush()
    return role
