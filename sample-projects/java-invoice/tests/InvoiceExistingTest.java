import java.util.Arrays;

public class InvoiceExistingTest {
    public static void main(String[] args) {
        InvoiceItem item = new InvoiceItem("SKU-1", 100.0, 2);
        DiscountCoupon coupon = new DiscountCoupon("SAVE10", "percent", 10.0, 50.0, null, true);
        double total = InvoiceCalculator.calculateTotal(Arrays.asList(item), coupon, 0.10);
        if (Math.abs(total - 198.0) > 0.001) {
            throw new AssertionError("Expected 198.0 but got " + total);
        }
        System.out.println("Existing Java regression test passed!");
    }
}
