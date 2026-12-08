from flask import Blueprint

from app.modules.companies.resources import (
    CompanyDetailResource,
    CompanyListResource,
    CompanyStatusResource,
)
from app.utils.resource import register_resource

companies_bp = Blueprint('companies', __name__, url_prefix='/api/companies')

register_resource(companies_bp, CompanyListResource, '', 'companies_list')
register_resource(companies_bp, CompanyDetailResource, '/<int:company_id>', 'companies_detail')
register_resource(companies_bp, CompanyStatusResource, '/<int:company_id>/status', 'companies_status')
