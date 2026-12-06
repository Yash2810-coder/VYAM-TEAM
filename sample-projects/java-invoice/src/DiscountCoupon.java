public class DiscountCoupon {
    public final String code;
    public final String type; // "percent" or "fixed"
    public final double value;
    public final double minSubtotal;
    public final Double maxDiscount;
    public final boolean active;

    public DiscountCoupon(String code, String type, double value, double minSubtotal, Double maxDiscount, boolean active) {
        this.code = code;
        this.type = type;
        this.value = value;
        this.minSubtotal = minSubtotal;
        this.maxDiscount = maxDiscount;
        this.active = active;
    }
}
