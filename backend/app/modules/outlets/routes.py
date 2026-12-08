from flask import Blueprint

from app.modules.outlets.resources import (
    OutletDetailResource,
    OutletListResource,
    OutletManagersResource,
    OutletStatusResource,
)
from app.utils.resource import register_resource

outlets_bp = Blueprint('outlets', __name__, url_prefix='/api/outlets')

register_resource(outlets_bp, OutletListResource, '', 'outlets_list')
register_resource(outlets_bp, OutletDetailResource, '/<int:outlet_id>', 'outlets_detail')
register_resource(outlets_bp, OutletStatusResource, '/<int:outlet_id>/status', 'outlets_status')
register_resource(outlets_bp, OutletManagersResource, '/<int:outlet_id>/managers', 'outlets_managers')
