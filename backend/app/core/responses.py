"""Standardized JSON response builders, sorting, and pagination helpers."""

from flask import jsonify, request


def success_response(data=None, message="Success", status_code=200, meta=None):
    payload = {
        "success": True,
        "message": message,
        "data": data,
    }
    if meta is not None:
        payload["meta"] = meta
    return jsonify(payload), status_code


def error_response(message="Bad Request", status_code=400, errors=None, code=None):
    payload = {
        "success": False,
        "message": message,
        "error": {
            "code": code or f"HTTP_{status_code}",
            "message": message,
        },
    }
    if errors:
        payload["error"]["details"] = errors
    return jsonify(payload), status_code


def parse_pagination_params(params=None, default_per_page=10, max_per_page=100):
    args = request.args if params is None else params
    try:
        page = max(1, int(args.get("page", 1)))
    except (TypeError, ValueError):
        page = 1
    try:
        per_page = int(args.get("per_page", default_per_page))
        per_page = max(1, min(per_page, max_per_page))
    except (TypeError, ValueError):
        per_page = default_per_page
    return page, per_page


def apply_sorting(query, sort_map: dict, default_order: list, params=None):
    """Safely apply asc/desc sorting from query params (?sort_by=...&sort_dir=asc|desc)."""
    args = request.args if params is None else params
    sort_by = (args.get("sort_by") or "").strip().lower()
    sort_dir = (args.get("sort_dir") or "asc").strip().lower()
    if sort_by and sort_by in sort_map:
        col = sort_map[sort_by]
        order_expr = col.desc() if sort_dir == "desc" else col.asc()
        return query.order_by(order_expr)
    if default_order:
        return query.order_by(*default_order)
    return query


def paginate_query(query, serializer, default_per_page=10, params=None):
    page, per_page = parse_pagination_params(params=params, default_per_page=default_per_page)
    total = query.count()
    items = query.offset((page - 1) * per_page).limit(per_page).all()
    total_pages = max(1, (total + per_page - 1) // per_page)
    return {
        "items": [serializer(item) for item in items],
        "pagination": {
            "page": page,
            "per_page": per_page,
            "total": total,
            "total_pages": total_pages,
            "has_next": page < total_pages,
            "has_prev": page > 1,
        },
    }
