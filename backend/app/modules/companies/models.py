from app.common.time_utils import utcnow
from app.extensions import db


class Company(db.Model):
    __tablename__ = 'companies'

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(150), nullable=False, unique=True, index=True)
    code = db.Column(db.String(50), nullable=False, unique=True, index=True)
    email = db.Column(db.String(150), nullable=True)
    phone = db.Column(db.String(30), nullable=True)
    address = db.Column(db.String(300), nullable=True)
    is_active = db.Column(db.Boolean, nullable=False, default=True, index=True)
    created_by = db.Column(db.Integer, nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    users = db.relationship('User', back_populates='company', lazy='dynamic')
    roles = db.relationship('Role', back_populates='company', lazy='dynamic')
    outlets = db.relationship('Outlet', back_populates='company', lazy='dynamic')
    riders = db.relationship('Rider', back_populates='company', lazy='dynamic')

    def to_dict(self, include_stats=False):
        data = {
            'id': self.id,
            'name': self.name,
            'code': self.code,
            'email': self.email,
            'phone': self.phone,
            'address': self.address,
            'is_active': self.is_active,
            'status': 'ACTIVE' if self.is_active else 'INACTIVE',
            'created_by': self.created_by,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
        }
        if include_stats:
            data['user_count'] = self.users.count()
            data['outlet_count'] = self.outlets.count()
            data['rider_count'] = self.riders.count()
        return data
