from flask import Blueprint, Response, jsonify

docs_bp = Blueprint("docs", __name__, url_prefix="/api")

OPENAPI_SPEC = {
    "openapi": "3.0.3",
    "info": {
        "title": "ODMS — Order Delivery Management System API",
        "version": "2.0.0",
        "description": (
            "Multi-company Order Delivery Management MVP REST API covering Authentication, "
            "Super Admin Company Provisioning (atomic Company + Company Admin), "
            "Fixed-Catalogue RBAC, Users & Reporting Managers, Outlets & Outlet-Manager Scope, "
            "and OPEN / OUTLET_LINKED Riders."
        ),
    },
    "servers": [{"url": "http://localhost:5001", "description": "Local Development Server"}],
    "components": {
        "securitySchemes": {
            "BearerAuth": {
                "type": "http",
                "scheme": "bearer",
                "bearerFormat": "JWT",
            }
        },
        "schemas": {
            "ErrorResponse": {
                "type": "object",
                "properties": {
                    "success": {"type": "boolean", "example": False},
                    "message": {"type": "string"},
                    "error": {
                        "type": "object",
                        "properties": {
                            "code": {"type": "string"},
                            "message": {"type": "string"},
                            "details": {"type": "object"},
                        },
                    },
                },
            },
        },
    },
    "security": [{"BearerAuth": []}],
    "paths": {
        "/api/health": {
            "get": {
                "tags": ["System"],
                "summary": "Health check",
                "security": [],
                "responses": {"200": {"description": "Service healthy"}},
            }
        },
        "/api/auth/register": {
            "post": {
                "tags": ["Authentication"],
                "summary": "Register a new company and its initial Company Admin atomically",
                "security": [],
                "requestBody": {
                    "required": True,
                    "content": {
                        "application/json": {
                            "schema": {
                                "type": "object",
                                "required": ["company_name", "name", "email", "password"],
                                "properties": {
                                    "company_name": {
                                        "type": "string",
                                        "example": "Metro Express LLC",
                                    },
                                    "company_code": {"type": "string", "example": "METRO_EXP"},
                                    "name": {"type": "string", "example": "Rohan Mehta"},
                                    "email": {
                                        "type": "string",
                                        "example": "admin@metro-express.local",
                                    },
                                    "phone": {"type": "string", "example": "+971-50-123-4567"},
                                    "password": {"type": "string", "example": "Admin@123"},
                                },
                            }
                        }
                    },
                },
                "responses": {
                    "201": {"description": "Company & Company Admin registered with JWT token"},
                    "400": {"description": "Validation error"},
                    "409": {"description": "Duplicate company or email"},
                },
            }
        },
        "/api/auth/login": {
            "post": {
                "tags": ["Authentication"],
                "summary": "Authenticate active user and obtain JWT",
                "security": [],
                "requestBody": {
                    "required": True,
                    "content": {
                        "application/json": {
                            "schema": {
                                "type": "object",
                                "required": ["email", "password"],
                                "properties": {
                                    "email": {"type": "string", "example": "superadmin@odms.local"},
                                    "password": {"type": "string", "example": "Admin@123"},
                                },
                            }
                        }
                    },
                },
                "responses": {
                    "200": {"description": "Authenticated user and JWT token"},
                    "401": {"description": "Invalid credentials"},
                    "403": {"description": "Inactive user, role, or company"},
                },
            }
        },
        "/api/auth/me": {
            "get": {
                "tags": ["Authentication"],
                "summary": (
                    "Get current authenticated user context, permissions, and assigned outlets"
                ),
                "responses": {
                    "200": {"description": "Current user profile"},
                    "401": {"description": "Unauthorized"},
                },
            }
        },
        "/api/auth/logout": {
            "post": {
                "tags": ["Authentication"],
                "summary": "Revoke current JWT session token",
                "responses": {"200": {"description": "Logged out"}},
            }
        },
        "/api/auth/profile": {
            "patch": {
                "tags": ["Authentication"],
                "summary": "Update current user profile (name, phone)",
                "responses": {"200": {"description": "Profile updated"}},
            }
        },
        "/api/auth/profile/avatar": {
            "post": {
                "tags": ["Authentication"],
                "summary": "Upload current user profile photo (multipart/form-data field: avatar)",
                "responses": {"200": {"description": "Avatar uploaded"}},
            }
        },
        "/api/auth/change-password": {
            "post": {
                "tags": ["Authentication"],
                "summary": (
                    "Change current user password (requires current_password and new_password)"
                ),
                "responses": {
                    "200": {"description": "Password changed"},
                    "400": {"description": "Invalid current password"},
                },
            }
        },
        "/api/dashboard/summary": {
            "get": {
                "tags": ["Dashboard"],
                "summary": "Role- and tenant-scoped KPI summary",
                "responses": {"200": {"description": "Dashboard metrics"}},
            }
        },
        "/api/companies": {
            "get": {
                "tags": ["Companies (Super Admin)"],
                "summary": "List companies with search, status filter, and pagination",
                "parameters": [
                    {"name": "search", "in": "query", "schema": {"type": "string"}},
                    {
                        "name": "status",
                        "in": "query",
                        "schema": {"type": "string", "enum": ["active", "inactive"]},
                    },
                    {"name": "page", "in": "query", "schema": {"type": "integer", "default": 1}},
                    {
                        "name": "per_page",
                        "in": "query",
                        "schema": {"type": "integer", "default": 10},
                    },
                ],
                "responses": {
                    "200": {"description": "Paginated company list"},
                    "403": {"description": "Super Admin only"},
                },
            },
            "post": {
                "tags": ["Companies (Super Admin)"],
                "summary": "Atomically create company and initial Company Admin",
                "requestBody": {
                    "required": True,
                    "content": {
                        "application/json": {
                            "schema": {
                                "type": "object",
                                "required": ["name", "admin_name", "admin_email", "admin_password"],
                                "properties": {
                                    "name": {"type": "string", "example": "Swift Logistics LLC"},
                                    "code": {"type": "string", "example": "SWIFT_LOG"},
                                    "email": {"type": "string", "example": "info@swift.local"},
                                    "phone": {"type": "string", "example": "+971-4-123-4567"},
                                    "address": {"type": "string", "example": "Dubai Silicon Oasis"},
                                    "admin_name": {"type": "string", "example": "Meera Kapoor"},
                                    "admin_email": {
                                        "type": "string",
                                        "example": "admin@swift.local",
                                    },
                                    "admin_password": {"type": "string", "example": "Admin@123"},
                                    "admin_phone": {
                                        "type": "string",
                                        "example": "+971-50-765-4321",
                                    },
                                },
                            }
                        }
                    },
                },
                "responses": {
                    "201": {"description": "Company and Company Admin created"},
                    "400": {"description": "Validation error"},
                    "409": {"description": "Duplicate company or admin email (rolled back)"},
                },
            },
        },
        "/api/companies/{id}": {
            "get": {
                "tags": ["Companies (Super Admin)"],
                "summary": "Get company details and admins",
                "parameters": [
                    {"name": "id", "in": "path", "required": True, "schema": {"type": "integer"}}
                ],
                "responses": {
                    "200": {"description": "Company details"},
                    "404": {"description": "Not found"},
                },
            },
            "patch": {
                "tags": ["Companies (Super Admin)"],
                "summary": "Update company details",
                "parameters": [
                    {"name": "id", "in": "path", "required": True, "schema": {"type": "integer"}}
                ],
                "responses": {"200": {"description": "Company updated"}},
            },
        },
        "/api/companies/{id}/status": {
            "patch": {
                "tags": ["Companies (Super Admin)"],
                "summary": "Activate or deactivate company",
                "parameters": [
                    {"name": "id", "in": "path", "required": True, "schema": {"type": "integer"}}
                ],
                "responses": {"200": {"description": "Status updated"}},
            }
        },
        "/api/permissions": {
            "get": {
                "tags": ["Roles & Permissions"],
                "summary": "Get fixed permission catalogue grouped by module",
                "responses": {"200": {"description": "Permission catalogue"}},
            }
        },
        "/api/roles": {
            "get": {
                "tags": ["Roles & Permissions"],
                "summary": "List company roles",
                "responses": {"200": {"description": "Paginated role list"}},
            },
            "post": {
                "tags": ["Roles & Permissions"],
                "summary": "Create company custom role",
                "responses": {
                    "201": {"description": "Custom role created"},
                    "400": {"description": "Invalid permission"},
                },
            },
        },
        "/api/roles/{id}": {
            "get": {
                "tags": ["Roles & Permissions"],
                "summary": "Get company role by ID",
                "parameters": [
                    {"name": "id", "in": "path", "required": True, "schema": {"type": "integer"}}
                ],
                "responses": {"200": {"description": "Role details"}},
            },
            "patch": {
                "tags": ["Roles & Permissions"],
                "summary": "Update custom role (system roles are immutable)",
                "parameters": [
                    {"name": "id", "in": "path", "required": True, "schema": {"type": "integer"}}
                ],
                "responses": {
                    "200": {"description": "Role updated"},
                    "403": {"description": "System role cannot be edited"},
                },
            },
        },
        "/api/roles/{id}/status": {
            "patch": {
                "tags": ["Roles & Permissions"],
                "summary": "Activate or deactivate custom role",
                "parameters": [
                    {"name": "id", "in": "path", "required": True, "schema": {"type": "integer"}}
                ],
                "responses": {"200": {"description": "Role status updated"}},
            }
        },
        "/api/users": {
            "get": {
                "tags": ["Users"],
                "summary": "List company users",
                "responses": {"200": {"description": "Paginated user list"}},
            },
            "post": {
                "tags": ["Users"],
                "summary": "Create company user with role and optional same-company manager_id",
                "responses": {
                    "201": {"description": "User created"},
                    "409": {"description": "Duplicate email"},
                },
            },
        },
        "/api/users/managers": {
            "get": {
                "tags": ["Users"],
                "summary": "List eligible same-company reporting managers",
                "parameters": [
                    {"name": "exclude_user_id", "in": "query", "schema": {"type": "integer"}}
                ],
                "responses": {"200": {"description": "Eligible managers"}},
            }
        },
        "/api/users/{id}": {
            "get": {
                "tags": ["Users"],
                "summary": "Get user details",
                "parameters": [
                    {"name": "id", "in": "path", "required": True, "schema": {"type": "integer"}}
                ],
                "responses": {"200": {"description": "User details"}},
            },
            "patch": {
                "tags": ["Users"],
                "summary": (
                    "Update user, role, or reporting manager (rejects self/cross-company manager)"
                ),
                "parameters": [
                    {"name": "id", "in": "path", "required": True, "schema": {"type": "integer"}}
                ],
                "responses": {
                    "200": {"description": "User updated"},
                    "400": {"description": "Validation/self-manager error"},
                },
            },
        },
        "/api/users/{id}/status": {
            "patch": {
                "tags": ["Users"],
                "summary": "Activate or deactivate user",
                "parameters": [
                    {"name": "id", "in": "path", "required": True, "schema": {"type": "integer"}}
                ],
                "responses": {"200": {"description": "User status updated"}},
            }
        },
        "/api/users/{id}/outlets": {
            "put": {
                "tags": ["Users"],
                "summary": "Replace user-outlet mappings (same-company outlets only)",
                "parameters": [
                    {"name": "id", "in": "path", "required": True, "schema": {"type": "integer"}}
                ],
                "responses": {"200": {"description": "User outlets updated"}},
            }
        },
        "/api/outlets": {
            "get": {
                "tags": ["Outlets"],
                "summary": (
                    "List outlets (all company outlets for Company Admin; "
                    "assigned outlets only for Outlet Manager)"
                ),
                "responses": {"200": {"description": "Paginated outlet list"}},
            },
            "post": {
                "tags": ["Outlets"],
                "summary": "Create company outlet with optional outlet managers",
                "responses": {"201": {"description": "Outlet created"}},
            },
        },
        "/api/outlets/{id}": {
            "get": {
                "tags": ["Outlets"],
                "summary": "Get outlet details (enforces outlet manager scope)",
                "parameters": [
                    {"name": "id", "in": "path", "required": True, "schema": {"type": "integer"}}
                ],
                "responses": {
                    "200": {"description": "Outlet details"},
                    "403": {"description": "Unassigned outlet denied"},
                },
            },
            "patch": {
                "tags": ["Outlets"],
                "summary": "Update outlet details",
                "parameters": [
                    {"name": "id", "in": "path", "required": True, "schema": {"type": "integer"}}
                ],
                "responses": {"200": {"description": "Outlet updated"}},
            },
        },
        "/api/outlets/{id}/status": {
            "patch": {
                "tags": ["Outlets"],
                "summary": "Activate or deactivate outlet",
                "parameters": [
                    {"name": "id", "in": "path", "required": True, "schema": {"type": "integer"}}
                ],
                "responses": {"200": {"description": "Outlet status updated"}},
            }
        },
        "/api/outlets/{id}/managers": {
            "get": {
                "tags": ["Outlets"],
                "summary": "List outlet managers assigned to outlet",
                "parameters": [
                    {"name": "id", "in": "path", "required": True, "schema": {"type": "integer"}}
                ],
                "responses": {"200": {"description": "Outlet managers"}},
            },
            "put": {
                "tags": ["Outlets"],
                "summary": "Assign outlet managers (same-company users only)",
                "parameters": [
                    {"name": "id", "in": "path", "required": True, "schema": {"type": "integer"}}
                ],
                "responses": {"200": {"description": "Outlet managers updated"}},
            },
        },
        "/api/riders": {
            "get": {
                "tags": ["Riders"],
                "summary": "List riders with category/outlet filters and outlet scope enforcement",
                "responses": {"200": {"description": "Paginated rider list"}},
            },
            "post": {
                "tags": ["Riders"],
                "summary": (
                    "Create OPEN or OUTLET_LINKED rider "
                    "(OUTLET_LINKED requires >= 1 same-company outlet)"
                ),
                "responses": {
                    "201": {"description": "Rider created"},
                    "400": {"description": "Category or outlet mapping error"},
                },
            },
        },
        "/api/riders/{id}": {
            "get": {
                "tags": ["Riders"],
                "summary": "Get rider details",
                "parameters": [
                    {"name": "id", "in": "path", "required": True, "schema": {"type": "integer"}}
                ],
                "responses": {"200": {"description": "Rider details"}},
            },
            "patch": {
                "tags": ["Riders"],
                "summary": "Update rider details, category, and outlet mappings",
                "parameters": [
                    {"name": "id", "in": "path", "required": True, "schema": {"type": "integer"}}
                ],
                "responses": {"200": {"description": "Rider updated"}},
            },
        },
        "/api/riders/{id}/status": {
            "patch": {
                "tags": ["Riders"],
                "summary": "Activate or deactivate rider",
                "parameters": [
                    {"name": "id", "in": "path", "required": True, "schema": {"type": "integer"}}
                ],
                "responses": {"200": {"description": "Rider status updated"}},
            }
        },
        "/api/riders/{id}/outlets": {
            "put": {
                "tags": ["Riders"],
                "summary": "Update outlet mappings for an OUTLET_LINKED rider",
                "parameters": [
                    {"name": "id", "in": "path", "required": True, "schema": {"type": "integer"}}
                ],
                "responses": {"200": {"description": "Rider outlet mappings updated"}},
            }
        },
    },
}


@docs_bp.route("/openapi.json", methods=["GET"])
def openapi_json():
    return jsonify(OPENAPI_SPEC)


@docs_bp.route("/docs", methods=["GET"])
def swagger_ui():
    html = """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>ODMS API Docs — Swagger UI</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
</head>
<body style="margin:0;">
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    window.onload = function() {
      SwaggerUIBundle({
        url: '/api/openapi.json',
        dom_id: '#swagger-ui',
        presets: [SwaggerUIBundle.presets.apis],
        layout: 'BaseLayout'
      });
    };
  </script>
</body>
</html>"""
    return Response(html, mimetype="text/html")
