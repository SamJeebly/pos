from flask import Blueprint, g, request
from sqlalchemy import or_

from app.common.auth_guard import (
    reject_cross_company_payload,
    require_auth,
    require_company_user,
    require_permission,
)
from app.common.permissions import COMPANY_PERMISSION_CODES, get_catalogue_for_user
from app.common.responses import apply_sorting, error_response, paginate_query, success_response
from app.common.validators import clean_str, parse_status_filter, slugify_code
from app.extensions import db
from app.modules.roles.models import Role, RolePermission

roles_bp = Blueprint('roles', __name__, url_prefix='/api')


@roles_bp.route('/permissions', methods=['GET'])
@require_auth
def list_permissions():
    catalogue = get_catalogue_for_user(g.current_user.is_super_admin)
    return success_response(data={'modules': catalogue})


@roles_bp.route('/roles', methods=['GET'])
@require_company_user
@require_permission('role.view', 'user.create', 'user.update')
def list_roles():
    user = g.current_user
    search = clean_str(request.args.get('search'))
    status_filter = parse_status_filter(request.args.get('status'))

    query = Role.query.filter_by(company_id=user.company_id)
    if search:
        pattern = f'%{search}%'
        query = query.filter(
            or_(
                Role.name.ilike(pattern),
                Role.code.ilike(pattern),
                Role.description.ilike(pattern),
            )
        )
    if status_filter is not None:
        query = query.filter(Role.is_active.is_(status_filter))

    query = apply_sorting(
        query,
        {
            'name': Role.name,
            'code': Role.code,
            'type': Role.is_system,
            'is_system': Role.is_system,
            'status': Role.is_active,
            'is_active': Role.is_active,
            'created_at': Role.created_at,
        },
        [Role.is_system.desc(), Role.name.asc()],
    )
    result = paginate_query(query, lambda r: r.to_dict(), default_per_page=20)
    return success_response(data=result)


@roles_bp.route('/roles', methods=['POST'])
@require_company_user
@require_permission('role.create')
def create_role():
    user = g.current_user
    data = request.get_json(silent=True) or {}

    cross_err = reject_cross_company_payload(data, user)
    if cross_err:
        return cross_err

    name = clean_str(data.get('name'))
    description = clean_str(data.get('description'))
    permissions = data.get('permissions')

    errors = {}
    if not name:
        errors['name'] = 'Role name is required.'
    if not isinstance(permissions, list) or len(permissions) == 0:
        errors['permissions'] = 'At least one permission must be selected.'
    else:
        invalid_perms = [p for p in permissions if p not in COMPANY_PERMISSION_CODES]
        if invalid_perms:
            errors['permissions'] = f"Unsupported or restricted permissions: {', '.join(map(str, invalid_perms))}."

    if errors:
        return error_response('Validation failed.', 400, errors=errors, code='VALIDATION_ERROR')

    existing = Role.query.filter(
        Role.company_id == user.company_id,
        db.func.lower(Role.name) == name.lower(),
    ).first()
    if existing:
        return error_response(
            'A role with this name already exists in your company.',
            409,
            errors={'name': 'Duplicate role name.'},
            code='DUPLICATE_ROLE',
        )

    role = Role(
        company_id=user.company_id,
        name=name,
        code=slugify_code(name, fallback='CUSTOM_ROLE'),
        description=description,
        is_system=False,
        is_active=bool(data.get('is_active', True)),
        created_by=user.id,
    )
    db.session.add(role)
    db.session.flush()

    for perm_code in sorted(set(permissions)):
        db.session.add(RolePermission(role_id=role.id, permission_code=perm_code))

    db.session.commit()
    return success_response(data=role.to_dict(), message='Custom role created successfully.', status_code=201)


@roles_bp.route('/roles/<int:role_id>', methods=['GET'])
@require_company_user
@require_permission('role.view')
def get_role(role_id):
    user = g.current_user
    role = db.session.get(Role, role_id)
    if not role or role.company_id != user.company_id:
        return error_response('Role not found.', 404, code='NOT_FOUND')
    return success_response(data=role.to_dict())


@roles_bp.route('/roles/<int:role_id>', methods=['PATCH'])
@require_company_user
@require_permission('role.update')
def update_role(role_id):
    user = g.current_user
    role = db.session.get(Role, role_id)
    if not role or role.company_id != user.company_id:
        return error_response('Role not found.', 404, code='NOT_FOUND')

    if role.is_system:
        return error_response('System roles cannot be edited by company users.', 403, code='SYSTEM_ROLE_IMMUTABLE')

    data = request.get_json(silent=True) or {}
    cross_err = reject_cross_company_payload(data, user)
    if cross_err:
        return cross_err

    errors = {}
    if 'name' in data:
        name = clean_str(data.get('name'))
        if not name:
            errors['name'] = 'Role name cannot be empty.'
        else:
            dup = Role.query.filter(
                Role.company_id == user.company_id,
                db.func.lower(Role.name) == name.lower(),
                Role.id != role.id,
            ).first()
            if dup:
                errors['name'] = 'Another role already uses this name.'
            else:
                role.name = name
                role.code = slugify_code(name, fallback='CUSTOM_ROLE')

    if 'description' in data:
        role.description = clean_str(data.get('description'))

    if 'is_active' in data and isinstance(data['is_active'], bool):
        role.is_active = data['is_active']

    if 'permissions' in data:
        permissions = data.get('permissions')
        if not isinstance(permissions, list) or len(permissions) == 0:
            errors['permissions'] = 'At least one permission must be selected.'
        else:
            invalid_perms = [p for p in permissions if p not in COMPANY_PERMISSION_CODES]
            if invalid_perms:
                errors['permissions'] = f"Unsupported or restricted permissions: {', '.join(map(str, invalid_perms))}."

    if errors:
        return error_response('Validation failed.', 400, errors=errors, code='VALIDATION_ERROR')

    if 'permissions' in data:
        RolePermission.query.filter_by(role_id=role.id).delete()
        for perm_code in sorted(set(data['permissions'])):
            db.session.add(RolePermission(role_id=role.id, permission_code=perm_code))

    db.session.commit()
    return success_response(data=role.to_dict(), message='Custom role updated successfully.')


@roles_bp.route('/roles/<int:role_id>/status', methods=['PATCH'])
@require_company_user
@require_permission('role.toggle_status')
def toggle_role_status(role_id):
    user = g.current_user
    role = db.session.get(Role, role_id)
    if not role or role.company_id != user.company_id:
        return error_response('Role not found.', 404, code='NOT_FOUND')

    if role.is_system:
        return error_response('System roles cannot be deactivated.', 403, code='SYSTEM_ROLE_IMMUTABLE')

    data = request.get_json(silent=True) or {}
    if 'is_active' in data and isinstance(data['is_active'], bool):
        role.is_active = data['is_active']
    else:
        role.is_active = not role.is_active

    db.session.commit()
    state = 'activated' if role.is_active else 'deactivated'
    return success_response(data=role.to_dict(), message=f'Role {state} successfully.')
