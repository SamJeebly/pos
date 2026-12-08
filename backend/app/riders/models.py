from app.core.database import db
from app.core.utils import utcnow


class Rider(db.Model):
    __tablename__ = "riders"
    __table_args__ = (
        db.CheckConstraint("category IN ('OPEN', 'OUTLET_LINKED')", name="ck_riders_category"),
        db.Index("ix_riders_company_category", "company_id", "category"),
        db.Index("ix_riders_company_active", "company_id", "is_active"),
    )

    CATEGORY_OPEN = "OPEN"
    CATEGORY_OUTLET_LINKED = "OUTLET_LINKED"
    VALID_CATEGORIES = {CATEGORY_OPEN, CATEGORY_OUTLET_LINKED}

    id = db.Column(db.Integer, primary_key=True)
    company_id = db.Column(
        db.Integer, db.ForeignKey("companies.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    name = db.Column(db.String(150), nullable=False)
    phone = db.Column(db.String(30), nullable=False)
    email = db.Column(db.String(150), nullable=True)
    vehicle_type = db.Column(db.String(50), nullable=True)
    vehicle_number = db.Column(db.String(50), nullable=True)
    category = db.Column(db.String(20), nullable=False, index=True)
    is_active = db.Column(db.Boolean, nullable=False, default=True, index=True)
    created_by = db.Column(db.Integer, nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    company = db.relationship("Company", back_populates="riders")
    outlet_mappings = db.relationship(
        "RiderOutlet",
        back_populates="rider",
        cascade="all, delete-orphan",
        lazy="selectin",
    )

    @property
    def outlet_ids(self):
        return [m.outlet_id for m in self.outlet_mappings]

    def to_dict(self):
        return {
            "id": self.id,
            "company_id": self.company_id,
            "name": self.name,
            "phone": self.phone,
            "email": self.email,
            "vehicle_type": self.vehicle_type,
            "vehicle_number": self.vehicle_number,
            "category": self.category,
            "is_active": self.is_active,
            "status": "ACTIVE" if self.is_active else "INACTIVE",
            "outlets": [
                {
                    "id": m.outlet.id,
                    "name": m.outlet.name,
                    "code": m.outlet.code,
                    "is_active": m.outlet.is_active,
                }
                for m in self.outlet_mappings
                if m.outlet is not None
            ],
            "outlet_ids": self.outlet_ids,
            "created_by": self.created_by,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class RiderOutlet(db.Model):
    __tablename__ = "rider_outlets"
    __table_args__ = (
        db.UniqueConstraint("rider_id", "outlet_id", name="uq_rider_outlet"),
        db.Index("ix_rider_outlets_rider_id", "rider_id"),
        db.Index("ix_rider_outlets_outlet_id", "outlet_id"),
    )

    id = db.Column(db.Integer, primary_key=True)
    rider_id = db.Column(db.Integer, db.ForeignKey("riders.id", ondelete="CASCADE"), nullable=False)
    outlet_id = db.Column(
        db.Integer, db.ForeignKey("outlets.id", ondelete="CASCADE"), nullable=False
    )
    created_by = db.Column(db.Integer, nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)

    rider = db.relationship("Rider", back_populates="outlet_mappings")
    outlet = db.relationship("Outlet", back_populates="rider_mappings")
