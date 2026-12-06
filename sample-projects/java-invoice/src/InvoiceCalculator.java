import java.util.List;

public class InvoiceCalculator {
    public static double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }

    public static double calculateSubtotal(List<InvoiceItem> items) {
        double sum = 0.0;
        for (InvoiceItem item : items) {
            if (item.unitPrice < 0 || item.quantity < 0) {
                throw new IllegalArgumentException("Negative price or quantity for SKU: " + item.sku);
            }
            sum += item.unitPrice * item.quantity;
        }
        return round2(sum);
    }

    public static double applyCoupon(double subtotal, DiscountCoupon coupon) {
        if (coupon == null || subtotal <= 0 || subtotal < coupon.minSubtotal) {
            return 0.0;
        }
        /* NOTE: Known limitations - ignores coupon.active, ignores maxDiscount, does not clamp fixed discount */
        double discount;
        if ("percent".equals(coupon.type)) {
            discount = subtotal * (coupon.value / 100.0);
        } else if ("fixed".equals(coupon.type)) {
            discount = coupon.value;
        } else {
            throw new IllegalArgumentException("Unsupported coupon type: " + coupon.type);
        }
        return round2(discount);
    }

    public static double calculateTotal(List<InvoiceItem> items, DiscountCoupon coupon, double taxRate) {
        double subtotal = calculateSubtotal(items);
        double discount = applyCoupon(subtotal, coupon);
        double taxable = round2(subtotal - discount);
        double tax = round2(taxable * taxRate);
        return round2(taxable + tax);
    }
}
