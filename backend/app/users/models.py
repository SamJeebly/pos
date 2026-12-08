from werkzeug.security import check_password_hash, generate_password_hash

from app.core.database import db
from app.core.utils import utcnow


class User(db.Model):
    __tablename__ = "users"
    __table_args__ = (
        db.Index("ix_users_company_active", "company_id", "is_active"),
        db.Index("ix_users_manager_id", "manager_id"),
    )

    id = db.Column(db.Integer, primary_key=True)
    company_id = db.Column(
        db.Integer, db.ForeignKey("companies.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    role_id = db.Column(
        db.Integer, db.ForeignKey("roles.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    manager_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    name = db.Column(db.String(150), nullable=False)
    email = db.Column(db.String(150), nullable=False, unique=True, index=True)
    phone = db.Column(db.String(30), nullable=True)
    avatar_url = db.Column(db.String(300), nullable=True)
    password_hash = db.Column(db.String(255), nullable=False)
    is_active = db.Column(db.Boolean, nullable=False, default=True, index=True)
    created_by = db.Column(db.Integer, nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    company = db.relationship("Company", back_populates="users")
    role = db.relationship("Role", back_populates="users", lazy="joined")
    manager = db.relationship("User", remote_side=[id], backref="direct_reports", lazy="joined")
    outlet_mappings = db.relationship(
        "UserOutlet",
        back_populates="user",
        cascade="all, delete-orphan",
        lazy="selectin",
    )

    def set_password(self, raw_password: str):
        self.password_hash = generate_password_hash(raw_password)

    def check_password(self, raw_password: str) -> bool:
        return check_password_hash(self.password_hash, raw_password)

    @property
    def is_super_admin(self) -> bool:
        return bool(self.role and self.role.is_system and self.role.code == "SUPER_ADMIN")

    @property
    def is_company_admin(self) -> bool:
        return bool(self.role and self.role.is_system and self.role.code == "COMPANY_ADMIN")

    @property
    def assigned_outlet_ids(self):
        return [m.outlet_id for m in self.outlet_mappings]

    @property
    def permissions(self):
        if not self.role or not self.role.is_active:
            return []
        return self.role.permission_codes

    def to_dict(self, include_outlets=True, include_permissions=False):
        data = {
            "id": self.id,
            "company_id": self.company_id,
            "company_name": self.company.name if self.company else None,
            "role_id": self.role_id,
            "role_name": self.role.name if self.role else None,
            "role_code": self.role.code if self.role else None,
            "is_super_admin": self.is_super_admin,
            "is_company_admin": self.is_company_admin,
            "manager_id": self.manager_id,
            "manager_name": self.manager.name if self.manager else None,
            "name": self.name,
            "email": self.email,
            "phone": self.phone,
            "avatar_url": self.avatar_url,
            "is_active": self.is_active,
            "status": "ACTIVE" if self.is_active else "INACTIVE",
            "created_by": self.created_by,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
        if include_outlets:
            data["assigned_outlets"] = [
                {
                    "id": m.outlet.id,
                    "name": m.outlet.name,
                    "code": m.outlet.code,
                    "is_active": m.outlet.is_active,
                }
                for m in self.outlet_mappings
                if m.outlet is not None
            ]
            data["outlet_ids"] = [m.outlet_id for m in self.outlet_mappings]
        if include_permissions:
            data["permissions"] = self.permissions
        return data
