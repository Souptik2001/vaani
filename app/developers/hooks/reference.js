export const hooks = [
  {
    name: "products.filter",
    type: "Filter",
    summary: "Choose which products callers can order.",
    when: "During search, quoting and final confirmation. Vaani first removes invalid, unavailable, voice-ineligible and category-blocked items.",
    input:
      "An array of eligible products. At checkout it contains at most one item.",
    output:
      "Return a subset of the array. Vaani matches by SKU and keeps the original product data and order. This hook can remove items but cannot change prices or restore blocked products.",
    example: `shop.addFilter("products.filter", (items, { rules }) =>
  items.filter(item =>
    !rules.light || (Number.isFinite(item.grams) && item.grams <= 5000)
  )
)`,
  },
  {
    name: "product.describe",
    type: "Filter",
    summary: "Write the description the voice agent receives.",
    when: "For each product offered in search and for the selected product when quoting.",
    input:
      "The first handler receives a copy of the product. Each later handler receives the previous description string.",
    output:
      "Return a short spoken description. Include the pack size and price so the caller can compare options. Replace the starter handler to use this example.",
    example: `shop.addFilter("product.describe", product =>
  product.title + ", " + product.pack + " for " + product.price + " rupees"
)`,
  },
  {
    name: "checkout.validate",
    type: "Filter",
    summary: "Block orders that break a merchant rule.",
    when: "Before issuing a quote and again before sending the order to the retailer.",
    input:
      "The SKU and quantity at quote time. At confirmation the handler receives the order, including the quoted amounts.",
    output:
      "Return true to continue or a short reason to stop. The first refusal ends validation. Keep this check free of side effects because it runs twice.",
    example: `shop.addFilter("checkout.validate", ({ quantity }, { rules }) =>
  quantity <= rules.limit || "Maximum " + rules.limit + " packs per order"
)`,
  },
  {
    name: "order.created",
    type: "Action",
    summary: "Run a follow-up after the retailer confirms an order.",
    when: "After Vaani stores the confirmed receipt. Replaying a completed quote returns its receipt without firing the action again.",
    input:
      "A frozen receipt with the retailer order ID, SKU, quantity, subtotal, applied Vaani fee, final total and channel.",
    output:
      "No return value is needed. A failed action cannot undo the order. Use the receipt ID to deduplicate any external work.",
    example: `shop.addAction("order.created", receipt => {
  console.info("Confirmed order", receipt.id, receipt.total)
})`,
  },
];

export function HookIndex({ local = false }) {
  return (
    <div className="hook-index">
      {hooks.map(({ name, type, summary }) => (
        <a key={name} href={`${local ? "" : "/developers/hooks"}#${name}`}>
          <span>{type}</span>
          <code>{name}</code>
          <span>{summary}</span>
          <span aria-hidden="true">{local ? "↓" : "→"}</span>
        </a>
      ))}
    </div>
  );
}
