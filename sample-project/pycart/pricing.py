"""Pricing, discount, tax, and shipping calculation logic for PyCart."""

from typing import Iterable, Optional
from .models import CartItem, Coupon, OrderSummary


def calculate_subtotal(items: Iterable[CartItem]) -> float:
    """Compute raw cart subtotal before discounts and taxes."""
    total = 0.0
    for item in items:
        if item.quantity < 0 or item.unit_price < 0:
            raise ValueError(f"Invalid price or quantity for SKU {item.sku}")
        total += item.unit_price * item.quantity
    return round(total, 2)


def apply_coupon_discount(subtotal: float, coupon: Optional[Coupon]) -> float:
    """Compute discount amount for a single coupon.

    NOTE: Currently contains known edge-case limitations for benchmark tasks:
    - Does not enforce `coupon.active` consistently when subtotal == min_subtotal.
    - Does not cap discount to `subtotal` for fixed coupons.
    - Does not honor `coupon.max_discount` on percentage coupons.
    """
    if coupon is None or subtotal <= 0:
        return 0.0
    if subtotal < coupon.min_subtotal:
        return 0.0

    if coupon.discount_type == "percent":
        discount = subtotal * (coupon.value / 100.0)
    elif coupon.discount_type == "fixed":
        discount = coupon.value
    else:
        raise ValueError(f"Unsupported discount type: {coupon.discount_type}")

    return round(discount, 2)


def calculate_shipping(discounted_subtotal: float, free_shipping_threshold: float = 100.0) -> float:
    """Flat-rate shipping unless order qualifies for free shipping."""
    if discounted_subtotal <= 0:
        return 0.0
    if discounted_subtotal >= free_shipping_threshold:
        return 0.0
    return 9.99


def calculate_order_summary(
    items: Iterable[CartItem],
    coupon: Optional[Coupon] = None,
    tax_rate: float = 0.08,
) -> OrderSummary:
    """Calculate full order summary including discount, tax, and shipping."""
    item_list = list(items)
    subtotal = calculate_subtotal(item_list)
    discount = apply_coupon_discount(subtotal, coupon)
    taxable_amount = round(subtotal - discount, 2)
    tax = round(taxable_amount * tax_rate, 2)
    shipping = calculate_shipping(taxable_amount)
    total = round(taxable_amount + tax + shipping, 2)

    applied = [coupon.code] if (coupon is not None and discount > 0) else []
    return OrderSummary(
        subtotal=subtotal,
        discount=discount,
        tax=tax,
        shipping=shipping,
        total=total,
        applied_coupons=applied,
    )
