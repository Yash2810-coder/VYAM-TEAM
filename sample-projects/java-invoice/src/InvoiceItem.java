public class InvoiceItem {
    public final String sku;
    public final double unitPrice;
    public final int quantity;

    public InvoiceItem(String sku, double unitPrice, int quantity) {
        this.sku = sku;
        this.unitPrice = unitPrice;
        this.quantity = quantity;
    }
}
