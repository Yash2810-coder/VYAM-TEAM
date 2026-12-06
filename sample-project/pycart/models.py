"""Core domain models for PyCart Billing Engine."""

from dataclasses import dataclass, field
from typing import Optional


@dataclass
class CartItem:
    sku: str
    name: str
    unit_price: float
    quantity: int
    category: str = "general"


@dataclass
class Coupon:
    code: str
    discount_type: str  # "percent" or "fixed"
    value: float
    min_subtotal: float = 0.0
    max_discount: Optional[float] = None
    active: bool = True


@dataclass
class OrderSummary:
    subtotal: float
    discount: float
    tax: float
    shipping: float
    total: float
    applied_coupons: list[str] = field(default_factory=list)


@dataclass
class StockItem:
    sku: str
    available: int
    reserved: int = 0
