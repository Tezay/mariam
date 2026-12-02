from datetime import UTC, datetime

from ..extensions import db
from ..utils.time import utc_now_naive


class Menu(db.Model):
    __tablename__ = 'menus'
    
    id = db.Column(db.Integer, primary_key=True)
    restaurant_id = db.Column(
        db.Integer, db.ForeignKey('restaurants.id', ondelete='CASCADE'), nullable=False
    )
    date = db.Column(db.Date, nullable=False, index=True)
    status = db.Column(db.String(20), default='draft')  # draft, published
    published_at = db.Column(db.DateTime, nullable=True)
    published_by_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=True)
    created_at = db.Column(db.DateTime, default=utc_now_naive)
    updated_at = db.Column(db.DateTime, default=utc_now_naive, onupdate=utc_now_naive)

    chef_note = db.Column(db.String(300), nullable=True)
    
    items = db.relationship('MenuItem', backref='menu', lazy='dynamic',
                           cascade='all, delete-orphan', order_by='MenuItem.order')
    substitutions = db.relationship(
        'CategorySubstitution',
        lazy='selectin',
        cascade='all, delete-orphan',
        order_by='CategorySubstitution.order',
    )
    published_by = db.relationship('User', backref='published_menus', foreign_keys=[published_by_id])
    
    __table_args__ = (db.UniqueConstraint('restaurant_id', 'date', name='uq_menu_restaurant_date'),)
    
    def __repr__(self):
        return f'<Menu {self.date} - {self.status}>'


class MenuItem(db.Model):
    __tablename__ = 'menu_items'

    id = db.Column(db.Integer, primary_key=True)
    menu_id = db.Column(db.Integer, db.ForeignKey('menus.id', ondelete='CASCADE'), nullable=False)
    category_id = db.Column(db.Integer, db.ForeignKey('menu_categories.id'), nullable=False)
    dish_id = db.Column(
        db.Integer,
        db.ForeignKey('dish_catalog.id', ondelete='RESTRICT'),
        nullable=False,
    )
    order = db.Column(db.Integer, default=0)
    is_out_of_stock = db.Column(db.Boolean, nullable=False, default=False)
    out_of_stock_at = db.Column(db.DateTime(timezone=True), nullable=True)

    __table_args__ = (
        db.Index('ix_menu_items_menu_id_dish_id', 'menu_id', 'dish_id'),
    )

    dish = db.relationship('DishCatalog', lazy='joined')

    def to_dict(self):
        return {
            'id': self.id,
            'menu_id': self.menu_id,
            'category_id': self.category_id,
            'dish_id': self.dish_id,
            'dish': self.dish.to_dict() if self.dish else None,
            'order': self.order,
            'is_out_of_stock': self.is_out_of_stock,
            'out_of_stock_at': self.out_of_stock_at,
        }

    def set_out_of_stock(self, value: bool) -> None:
        if value != self.is_out_of_stock:
            self.out_of_stock_at = datetime.now(UTC) if value else None
        self.is_out_of_stock = value

    def __repr__(self):
        return f'<MenuItem cat={self.category_id} dish={self.dish_id}>'
