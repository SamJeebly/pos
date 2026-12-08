from app.core.database import db
from app.core.utils import utcnow


class Role(db.Model):
    __tablename__ = "roles"
    __table_args__ = (
        db.UniqueConstraint("company_id", "name", name="uq_roles_company_name"),
        db.Index("ix_roles_company_active", "company_id", "is_active"),
    )

    id = db.Column(db.Integer, primary_key=True)
    company_id = db.Column(
        db.Integer, db.ForeignKey("companies.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    name = db.Column(db.String(100), nullable=False)
    code = db.Column(db.String(60), nullable=True, index=True)
    description = db.Column(db.String(300), nullable=True)
    is_system = db.Column(db.Boolean, nullable=False, default=False)
    is_active = db.Column(db.Boolean, nullable=False, default=True, index=True)
    created_by = db.Column(db.Integer, nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    company = db.relationship("Company", back_populates="roles")
    permissions = db.relationship(
        "RolePermission",
        back_populates="role",
        cascade="all, delete-orphan",
        lazy="selectin",
    )
    users = db.relationship("User", back_populates="role", lazy="dynamic")

    @property
    def permission_codes(self):
        return sorted([rp.permission_code for rp in self.permissions])

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "name": self.name,
            "code": self.code,
            "description": self.description,
            "is_system": self.is_system,
            "is_active": self.is_active,
            "status": "ACTIVE" if self.is_active else "INACTIVE",
            "permissions": self.permission_codes,
            "user_count": self.users.count(),
            "created_by": self.created_by,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class RolePermission(db.Model):
    __tablename__ = "role_permissions"
    __table_args__ = (
        db.UniqueConstraint("role_id", "permission_code", name="uq_role_permission"),
        db.Index("ix_role_permissions_role_id", "role_id"),
    )

    id = db.Column(db.Integer, primary_key=True)
    role_id = db.Column(db.Integer, db.ForeignKey("roles.id", ondelete="CASCADE"), nullable=False)
    permission_code = db.Column(db.String(80), nullable=False)

    role = db.relationship("Role", back_populates="permissions")
