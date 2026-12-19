import { Commerce, httpAdapter } from "./sdk.js";

// Replace the HTTP adapter or extend this module for a different store.
export function merchant(base) {
  const shop = new Commerce(httpAdapter(base, process.env.RETAILER_TOKEN));
  shop.addFilter("products.filter", (items, { rules }) =>
    items.filter(
      (p) => !rules.light || (Number.isFinite(p.grams) && p.grams <= 5000),
    ),
  );
  shop.addFilter(
    "product.describe",
    (product) =>
      product.title + ", " + product.pack + ", " + product.price + " rupees",
  );
  shop.addFilter("checkout.validate", ({ quantity }, { rules }) =>
    quantity > rules.limit
      ? "Maximum " + rules.limit + " packs per order"
      : true,
  );
  shop.addAction("order.created", (receipt) => {
    console.info("Retailer confirmed order", receipt.id);
    return receipt;
  });
  return shop;
}
