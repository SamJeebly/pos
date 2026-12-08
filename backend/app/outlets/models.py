from app.core.database import db
from app.core.utils import utcnow


class Outlet(db.Model):
    __tablename__ = "outlets"
    __table_args__ = (
        db.UniqueConstraint("company_id", "name", name="uq_outlets_company_name"),
        db.Index("ix_outlets_company_active", "company_id", "is_active"),
    )

    id = db.Column(db.Integer, primary_key=True)
    company_id = db.Column(
        db.Integer, db.ForeignKey("companies.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    name = db.Column(db.String(150), nullable=False)
    code = db.Column(db.String(50), nullable=True, index=True)
    address = db.Column(db.String(300), nullable=True)
    city = db.Column(db.String(100), nullable=True)
    phone = db.Column(db.String(30), nullable=True)
    is_active = db.Column(db.Boolean, nullable=False, default=True, index=True)
    created_by = db.Column(db.Integer, nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    company = db.relationship("Company", back_populates="outlets")
    user_mappings = db.relationship(
        "UserOutlet",
        back_populates="outlet",
        cascade="all, delete-orphan",
        lazy="selectin",
    )
    rider_mappings = db.relationship(
        "RiderOutlet",
        back_populates="outlet",
        cascade="all, delete-orphan",
        lazy="selectin",
    )

    def to_dict(self, include_managers=True):
        data = {
            "id": self.id,
            "company_id": self.company_id,
            "name": self.name,
            "code": self.code,
            "address": self.address,
            "city": self.city,
            "phone": self.phone,
            "is_active": self.is_active,
            "status": "ACTIVE" if self.is_active else "INACTIVE",
            "rider_count": len(self.rider_mappings),
            "created_by": self.created_by,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
        if include_managers:
            data["managers"] = [
                {
                    "id": m.user.id,
                    "name": m.user.name,
                    "email": m.user.email,
                    "is_active": m.user.is_active,
                }
                for m in self.user_mappings
                if m.user is not None
            ]
            data["manager_ids"] = [m.user_id for m in self.user_mappings]
        return data


class UserOutlet(db.Model):
    __tablename__ = "user_outlets"
    __table_args__ = (
        db.UniqueConstraint("user_id", "outlet_id", name="uq_user_outlet"),
        db.Index("ix_user_outlets_user_id", "user_id"),
        db.Index("ix_user_outlets_outlet_id", "outlet_id"),
    )

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    outlet_id = db.Column(
        db.Integer, db.ForeignKey("outlets.id", ondelete="CASCADE"), nullable=False
    )
    created_by = db.Column(db.Integer, nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)

    user = db.relationship("User", back_populates="outlet_mappings")
    outlet = db.relationship("Outlet", back_populates="user_mappings")
