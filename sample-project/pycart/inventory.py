"""Inventory tracking and reservation manager for PyCart."""

from typing import Dict
from .models import StockItem


class InsufficientStockError(Exception):
    """Raised when attempting to reserve more units than available."""


class InventoryManager:
    """In-memory stock reservation tracker."""

    def __init__(self) -> None:
        self._stock: Dict[str, StockItem] = {}

    def add_stock(self, sku: str, quantity: int) -> StockItem:
        if quantity < 0:
            raise ValueError("Stock quantity cannot be negative")
        if sku in self._stock:
            self._stock[sku].available += quantity
        else:
            self._stock[sku] = StockItem(sku=sku, available=quantity)
        return self._stock[sku]

    def get_available(self, sku: str) -> int:
        item = self._stock.get(sku)
        return item.available if item else 0

    def reserve(self, sku: str, quantity: int) -> bool:
        if quantity <= 0:
            raise ValueError("Reservation quantity must be positive")
        item = self._stock.get(sku)
        if item is None or item.available < quantity:
            raise InsufficientStockError(f"Insufficient stock for SKU {sku}")
        item.available -= quantity
        item.reserved += quantity
        return True

    def release(self, sku: str, quantity: int) -> bool:
        if quantity <= 0:
            raise ValueError("Release quantity must be positive")
        item = self._stock.get(sku)
        if item is None or item.reserved < quantity:
            return False
        item.reserved -= quantity
        item.available += quantity
        return True
