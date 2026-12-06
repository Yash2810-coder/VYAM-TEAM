"""Existing regression tests for PyCart inventory manager."""

import pytest
from pycart.inventory import InventoryManager, InsufficientStockError


def test_add_and_reserve_stock():
    inv = InventoryManager()
    inv.add_stock("SKU-1", 10)
    assert inv.get_available("SKU-1") == 10
    assert inv.reserve("SKU-1", 4) is True
    assert inv.get_available("SKU-1") == 6


def test_release_restores_available():
    inv = InventoryManager()
    inv.add_stock("SKU-1", 5)
    inv.reserve("SKU-1", 3)
    assert inv.release("SKU-1", 2) is True
    assert inv.get_available("SKU-1") == 4


def test_reserve_insufficient_raises():
    inv = InventoryManager()
    inv.add_stock("SKU-1", 2)
    with pytest.raises(InsufficientStockError):
        inv.reserve("SKU-1", 5)
