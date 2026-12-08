"""HTTP Resource handlers for Super Admin company management."""

from flask import g

from app.companies.schemas import CompanyCreateSchema, CompanyUpdateSchema
from app.companies.services import CompanyService
from app.core.resources import BaseResource, ModelResource
from app.core.schemas import StatusToggleSchema
from app.core.security import require_super_admin


class CompanyListResource(ModelResource):
    decorators = [require_super_admin]
    service = CompanyService

    def get(self):
        return self.ok(data=self.paginated_list())

    def post(self):
        data = self.load_schema(CompanyCreateSchema)
        result = self.service.create(data, caller=g.current_user)
        return self.created(
            data=result,
            message="Company and initial Company Admin created successfully.",
        )


class CompanyDetailResource(BaseResource):
    decorators = [require_super_admin]
    service = CompanyService

    def get(self, company_id):
        return self.ok(data=self.service.get_detail(company_id))

    def patch(self, company_id):
        company = self.service.get_or_404(company_id)
        data = self.load_schema(CompanyUpdateSchema, partial=True)
        updated = self.service.update(company, data, caller=g.current_user)
        return self.ok(
            data=self.service.serialize_item(updated),
            message="Company updated successfully.",
        )


class CompanyStatusResource(BaseResource):
    decorators = [require_super_admin]
    service = CompanyService

    def patch(self, company_id):
        company = self.service.get_or_404(company_id)
        data = self.load_schema(StatusToggleSchema, partial=True)
        updated, state = self.service.toggle_status(
            company,
            is_active=data.get("is_active"),
            caller=g.current_user,
        )
        return self.ok(
            data=self.service.serialize_item(updated),
            message=f"Company {state} successfully.",
        )
