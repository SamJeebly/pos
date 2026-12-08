from app.companies.models import Company
from app.core.database import db
from app.outlets.models import Outlet, UserOutlet
from app.riders.models import Rider, RiderOutlet
from app.roles.models import Role, RolePermission
from app.roles.services import ensure_company_admin_role, ensure_super_admin_role
from app.users.models import User


def seed_system_defaults(include_demo_data: bool = True):
    """Idempotent seeding of Super Admin and optional demo multi-company records."""
    super_role = ensure_super_admin_role()

    super_admin = User.query.filter_by(email="superadmin@odms.local").first()
    if not super_admin:
        super_admin = User(
            company_id=None,
            role_id=super_role.id,
            name="System Super Admin",
            email="superadmin@odms.local",
            phone="+971-50-000-0001",
            is_active=True,
        )
        super_admin.set_password("Admin@123")
        db.session.add(super_admin)
        db.session.flush()

    if include_demo_data and Company.query.count() == 0:
        # Company 1: Jeebly Express Logistics
        c1 = Company(
            name="Jeebly Express Logistics",
            code="JEEBLY_EXP",
            email="ops@jeebly-demo.local",
            phone="+971-4-555-0100",
            address="Business Bay, Dubai, UAE",
            is_active=True,
            created_by=super_admin.id,
        )
        db.session.add(c1)
        db.session.flush()

        c1_admin_role = ensure_company_admin_role(c1.id, created_by=super_admin.id)

        c1_admin = User(
            company_id=c1.id,
            role_id=c1_admin_role.id,
            name="Aarav Sharma",
            email="admin@jeebly-demo.local",
            phone="+971-50-111-2200",
            is_active=True,
            created_by=super_admin.id,
        )
        c1_admin.set_password("Admin@123")
        db.session.add(c1_admin)
        db.session.flush()

        om_role = Role(
            company_id=c1.id,
            name="Outlet Manager",
            code="OUTLET_MANAGER",
            description="Manages assigned outlets and outlet-linked riders.",
            is_system=False,
            is_active=True,
            created_by=c1_admin.id,
        )
        db.session.add(om_role)
        db.session.flush()
        for perm in [
            "outlet.view",
            "outlet.update",
            "rider.view",
            "rider.create",
            "rider.update",
            "rider.assign_outlet",
        ]:
            db.session.add(RolePermission(role_id=om_role.id, permission_code=perm))

        ops_role = Role(
            company_id=c1.id,
            name="Operations Coordinator",
            code="OPS_COORDINATOR",
            description="Read-only operations visibility across users, outlets, and riders.",
            is_system=False,
            is_active=True,
            created_by=c1_admin.id,
        )
        db.session.add(ops_role)
        db.session.flush()
        for perm in ["user.view", "outlet.view", "rider.view"]:
            db.session.add(RolePermission(role_id=ops_role.id, permission_code=perm))

        o1 = Outlet(
            company_id=c1.id,
            name="Dubai Marina Hub",
            code="DXB-MRN",
            address="Marina Walk Tower 4",
            city="Dubai",
            phone="+971-4-555-0101",
            is_active=True,
            created_by=c1_admin.id,
        )
        o2 = Outlet(
            company_id=c1.id,
            name="Downtown Central Kitchen",
            code="DXB-DWT",
            address="Boulevard Plaza 2",
            city="Dubai",
            phone="+971-4-555-0102",
            is_active=True,
            created_by=c1_admin.id,
        )
        o3 = Outlet(
            company_id=c1.id,
            name="Abu Dhabi Corniche Store",
            code="AUH-CRN",
            address="Corniche Road West",
            city="Abu Dhabi",
            phone="+971-2-555-0103",
            is_active=True,
            created_by=c1_admin.id,
        )
        db.session.add_all([o1, o2, o3])
        db.session.flush()

        om_user = User(
            company_id=c1.id,
            role_id=om_role.id,
            manager_id=c1_admin.id,
            name="Priya Nair",
            email="manager@jeebly-demo.local",
            phone="+971-50-222-3300",
            is_active=True,
            created_by=c1_admin.id,
        )
        om_user.set_password("Manager@123")
        db.session.add(om_user)
        db.session.flush()
        db.session.add(UserOutlet(user_id=om_user.id, outlet_id=o1.id, created_by=c1_admin.id))

        r1 = Rider(
            company_id=c1.id,
            name="Rashid Khan",
            phone="+971-55-900-1001",
            email="rashid.rider@jeebly-demo.local",
            vehicle_type="Motorbike",
            vehicle_number="DXB-A-4821",
            category=Rider.CATEGORY_OPEN,
            is_active=True,
            created_by=c1_admin.id,
        )
        r2 = Rider(
            company_id=c1.id,
            name="Vikram Patel",
            phone="+971-55-900-1002",
            email="vikram.rider@jeebly-demo.local",
            vehicle_type="Scooter",
            vehicle_number="DXB-B-7732",
            category=Rider.CATEGORY_OUTLET_LINKED,
            is_active=True,
            created_by=c1_admin.id,
        )
        r3 = Rider(
            company_id=c1.id,
            name="Omar Hassan",
            phone="+971-55-900-1003",
            email="omar.rider@jeebly-demo.local",
            vehicle_type="Van",
            vehicle_number="AUH-C-9914",
            category=Rider.CATEGORY_OUTLET_LINKED,
            is_active=True,
            created_by=c1_admin.id,
        )
        db.session.add_all([r1, r2, r3])
        db.session.flush()
        db.session.add(RiderOutlet(rider_id=r2.id, outlet_id=o1.id, created_by=c1_admin.id))
        db.session.add(RiderOutlet(rider_id=r3.id, outlet_id=o2.id, created_by=c1_admin.id))
        db.session.add(RiderOutlet(rider_id=r3.id, outlet_id=o3.id, created_by=c1_admin.id))

        # Company 2: FreshMart Retail Group (demonstrates strict multi-company tenant isolation)
        c2 = Company(
            name="FreshMart Retail Group",
            code="FRESHMART",
            email="ops@freshmart-demo.local",
            phone="+971-4-555-0200",
            address="JLT Cluster D, Dubai, UAE",
            is_active=True,
            created_by=super_admin.id,
        )
        db.session.add(c2)
        db.session.flush()

        c2_admin_role = ensure_company_admin_role(c2.id, created_by=super_admin.id)
        c2_admin = User(
            company_id=c2.id,
            role_id=c2_admin_role.id,
            name="Zara Al-Mansoor",
            email="admin@freshmart-demo.local",
            phone="+971-50-333-4400",
            is_active=True,
            created_by=super_admin.id,
        )
        c2_admin.set_password("Admin@123")
        db.session.add(c2_admin)
        db.session.flush()

        c2_outlet = Outlet(
            company_id=c2.id,
            name="JLT Express Store",
            code="FM-JLT",
            address="Cluster D Ground Floor",
            city="Dubai",
            phone="+971-4-555-0201",
            is_active=True,
            created_by=c2_admin.id,
        )
        db.session.add(c2_outlet)
        db.session.flush()

    db.session.commit()
    return super_admin
