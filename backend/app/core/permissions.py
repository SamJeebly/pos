"""Fixed permission catalogue for the Order Delivery Management System (ODMS) MVP."""

SYSTEM_ROLE_SUPER_ADMIN = "SUPER_ADMIN"
SYSTEM_ROLE_COMPANY_ADMIN = "COMPANY_ADMIN"

PERMISSION_CATALOGUE = [
    {
        "module": "companies",
        "label": "Company Management",
        "super_admin_only": True,
        "permissions": [
            {
                "code": "company.view",
                "label": "View Companies",
                "description": "List and view company details",
            },
            {
                "code": "company.create",
                "label": "Create Company",
                "description": "Create companies and initial Company Admin",
            },
            {
                "code": "company.update",
                "label": "Update Company",
                "description": "Edit company profile details",
            },
            {
                "code": "company.toggle_status",
                "label": "Activate / Deactivate Company",
                "description": "Change company active status",
            },
        ],
    },
    {
        "module": "roles",
        "label": "Role & Permission Management",
        "super_admin_only": False,
        "permissions": [
            {
                "code": "role.view",
                "label": "View Roles",
                "description": "List and inspect roles and permissions",
            },
            {
                "code": "role.create",
                "label": "Create Custom Role",
                "description": "Create company custom roles",
            },
            {
                "code": "role.update",
                "label": "Update Custom Role",
                "description": "Edit custom roles and permissions",
            },
            {
                "code": "role.toggle_status",
                "label": "Activate / Deactivate Role",
                "description": "Change custom role active status",
            },
        ],
    },
    {
        "module": "users",
        "label": "User Management",
        "super_admin_only": False,
        "permissions": [
            {
                "code": "user.view",
                "label": "View Users",
                "description": "List and view company users",
            },
            {
                "code": "user.create",
                "label": "Create User",
                "description": "Add new users within the company",
            },
            {
                "code": "user.update",
                "label": "Update User",
                "description": "Edit user details and assigned role",
            },
            {
                "code": "user.toggle_status",
                "label": "Activate / Deactivate User",
                "description": "Enable or disable company users",
            },
            {
                "code": "user.assign_manager",
                "label": "Assign Reporting Manager",
                "description": "Assign or update a user reporting manager",
            },
        ],
    },
    {
        "module": "outlets",
        "label": "Outlet Management",
        "super_admin_only": False,
        "permissions": [
            {
                "code": "outlet.view",
                "label": "View Outlets",
                "description": "List and view company or assigned outlets",
            },
            {
                "code": "outlet.create",
                "label": "Create Outlet",
                "description": "Create new outlets within the company",
            },
            {
                "code": "outlet.update",
                "label": "Update Outlet",
                "description": "Edit outlet details",
            },
            {
                "code": "outlet.toggle_status",
                "label": "Activate / Deactivate Outlet",
                "description": "Enable or disable outlets",
            },
            {
                "code": "outlet.assign_manager",
                "label": "Assign Outlet Managers",
                "description": "Map users as outlet managers",
            },
        ],
    },
    {
        "module": "riders",
        "label": "Rider Management",
        "super_admin_only": False,
        "permissions": [
            {
                "code": "rider.view",
                "label": "View Riders",
                "description": "List and view riders in scope",
            },
            {
                "code": "rider.create",
                "label": "Create Rider",
                "description": "Register OPEN or OUTLET_LINKED riders",
            },
            {
                "code": "rider.update",
                "label": "Update Rider",
                "description": "Edit rider details and category",
            },
            {
                "code": "rider.toggle_status",
                "label": "Activate / Deactivate Rider",
                "description": "Enable or disable riders",
            },
            {
                "code": "rider.assign_outlet",
                "label": "Map Rider Outlets",
                "description": "Assign outlets to OUTLET_LINKED riders",
            },
        ],
    },
]

ALL_PERMISSION_CODES = {
    perm["code"] for group in PERMISSION_CATALOGUE for perm in group["permissions"]
}

COMPANY_PERMISSION_CODES = {
    perm["code"]
    for group in PERMISSION_CATALOGUE
    if not group["super_admin_only"]
    for perm in group["permissions"]
}

SUPER_ADMIN_ONLY_PERMISSIONS = ALL_PERMISSION_CODES - COMPANY_PERMISSION_CODES


def get_catalogue_for_user(is_super_admin: bool):
    if is_super_admin:
        return PERMISSION_CATALOGUE
    return [g for g in PERMISSION_CATALOGUE if not g["super_admin_only"]]
