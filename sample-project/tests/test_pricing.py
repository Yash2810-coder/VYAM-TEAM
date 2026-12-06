"""Existing regression tests for PyCart pricing module."""

import pytest
from pycart.models import CartItem, Coupon
from pycart.pricing import calculate_subtotal, calculate_order_summary


def test_basic_subtotal():
    items = [
        CartItem(sku="A1", name="Keyboard", unit_price=50.0, quantity=2),
        CartItem(sku="B2", name="Mouse", unit_price=25.0, quantity=1),
    ]
    assert calculate_subtotal(items) == 125.0


def test_order_summary_without_coupon():
    items = [CartItem(sku="A1", name="Keyboard", unit_price=60.0, quantity=1)]
    summary = calculate_order_summary(items, tax_rate=0.10)
    assert summary.subtotal == 60.0
    assert summary.discount == 0.0
    assert summary.tax == 6.0
    assert summary.shipping == 9.99
    assert summary.total == 75.99


def test_percent_coupon_above_threshold():
    items = [CartItem(sku="A1", name="Monitor", unit_price=200.0, quantity=1)]
    coupon = Coupon(code="SAVE10", discount_type="percent", value=10.0, min_subtotal=100.0)
    summary = calculate_order_summary(items, coupon=coupon, tax_rate=0.05)
    assert summary.discount == 20.0
    assert summary.tax == 9.0
    assert summary.shipping == 0.0
    assert summary.total == 189.0


def test_negative_price_raises():
    items = [CartItem(sku="BAD", name="Broken", unit_price=-5.0, quantity=1)]
    with pytest.raises(ValueError):
        calculate_subtotal(items)
