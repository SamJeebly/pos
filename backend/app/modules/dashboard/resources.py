from flask import g
from sqlalchemy import or_

from app.modules.companies.models import Company
from app.modules.outlets.models import Outlet
from app.modules.riders.models import Rider, RiderOutlet
from app.modules.roles.models import Role
from app.modules.users.models import User
from app.utils.auth_guard import get_allowed_outlet_ids, require_auth
from app.utils.resource import BaseResource


class DashboardSummaryResource(BaseResource):
    decorators = [require_auth]

    def get(self):
        user = g.current_user

        if user.is_super_admin:
            total_companies = Company.query.count()
            active_companies = Company.query.filter_by(is_active=True).count()
            total_users = User.query.filter(User.company_id.isnot(None)).count()
            total_outlets = Outlet.query.count()
            total_riders = Rider.query.count()
            recent_companies = Company.query.order_by(Company.created_at.desc()).limit(5).all()
            return self.ok(
                data={
                    'scope': 'GLOBAL',
                    'stats': {
                        'total_companies': total_companies,
                        'active_companies': active_companies,
                        'inactive_companies': total_companies - active_companies,
                        'total_users': total_users,
                        'total_outlets': total_outlets,
                        'total_riders': total_riders,
                    },
                    'recent_companies': [c.to_dict(include_stats=True) for c in recent_companies],
                }
            )

        company_id = user.company_id
        allowed_outlet_ids = get_allowed_outlet_ids(user)

        role_count = Role.query.filter_by(company_id=company_id).count()
        user_count = User.query.filter_by(company_id=company_id).count()
        active_user_count = User.query.filter_by(company_id=company_id, is_active=True).count()

        outlet_q = Outlet.query.filter_by(company_id=company_id)
        if allowed_outlet_ids is not None:
            outlet_q = outlet_q.filter(Outlet.id.in_(allowed_outlet_ids)) if allowed_outlet_ids else outlet_q.filter(False)
        total_outlets = outlet_q.count()
        active_outlets = outlet_q.filter(Outlet.is_active.is_(True)).count()

        rider_q = Rider.query.filter_by(company_id=company_id)
        if allowed_outlet_ids is not None:
            if allowed_outlet_ids:
                rider_q = rider_q.outerjoin(RiderOutlet, RiderOutlet.rider_id == Rider.id).filter(
                    or_(
                        Rider.category == Rider.CATEGORY_OPEN,
                        RiderOutlet.outlet_id.in_(allowed_outlet_ids),
                    )
                ).distinct()
            else:
                rider_q = rider_q.filter(Rider.category == Rider.CATEGORY_OPEN)

        total_riders = rider_q.count()
        open_riders = rider_q.filter(Rider.category == Rider.CATEGORY_OPEN).count()
        outlet_linked_riders = rider_q.filter(Rider.category == Rider.CATEGORY_OUTLET_LINKED).count()

        return self.ok(
            data={
                'scope': 'OUTLET_SCOPED' if allowed_outlet_ids is not None else 'COMPANY',
                'company': user.company.to_dict() if user.company else None,
                'stats': {
                    'total_roles': role_count,
                    'total_users': user_count,
                    'active_users': active_user_count,
                    'total_outlets': total_outlets,
                    'active_outlets': active_outlets,
                    'total_riders': total_riders,
                    'open_riders': open_riders,
                    'outlet_linked_riders': outlet_linked_riders,
                },
            }
        )
