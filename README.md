# Vaani · Voice commerce for Bolna

Vaani lets a merchant offer a small, spoken selection from its existing catalogue and accept a confirmed pickup order. The retailer owns inventory, pricing and order creation. A Bolna agent and a local Playground use the same checkout logic. This repository contains the integration service and merchant console. Bring a sandbox retailer API to run checkout.

## Run locally

Use Node.js 24 or newer with built-in SQLite. Tested with Node 26. Use a single merchant per instance.

```sh
npm ci
npm test
npm run build
MERCHANT_API=http://127.0.0.1:3211/api npm start
```

Open [the console](http://127.0.0.1:3210). The tests use in-memory retailer responses and a temporary database. They work without a running store or Bolna account. For local development use `npm run dev`.

- **Playground** exercises search, quote, correction and explicit confirmation using fictional buyer DEMO-01. Confirmation writes to your configured sandbox retailer.
- **Store rules** sets the store label, API base, category exclusions, pickup weight filter, pack limit, free minutes and fee. Set the fee to zero for merchant-sponsored calls.
- **Vaani order activity** shows retailer receipts for orders placed through Vaani. **Call activity** records durations and estimated fees. Every started minute after the free allowance counts. Five free minutes and ₹2 per minute give a ₹2 estimate for 330 seconds. No payment is collected.
- **Developers** exports the starter prompt, tool and webhook settings. Adapt the demo identity, pickup point and wording to match your sandbox.

## Retailer contract

Set `MERCHANT_API` before initial startup. Use an API base without a trailing slash. Optionally set `MERCHANT_BASES` to a comma-separated allowlist of trusted bases selectable in Store rules. Saved settings persist across restarts. Set `RETAILER_TOKEN` in the server environment for bearer authentication. All allowed bases must be trusted to receive the same credential. Use identical settings for the console and relay.

| Request relative to API base | JSON response |
| --- | --- |
| `GET /products?query=rice` | Array of product objects. Support an empty query for the console's catalogue check. |
| `GET /products/R05` | Fresh product object for quotation and revalidation |
| `POST /orders` | `{"id":"ORDER-001","status":"confirmed"}` after acceptance |

Example product

```json
{
  "sku": "R05", "title": "Everyday rice", "pack": "5 kg",
  "price": 325, "stock": 20, "grams": 5000,
  "category": "grain", "voiceEligible": true
}
```

Use rupees for money, whole packs for stock and a stable SKU of 1–64 letters, digits, underscores or hyphens. Only explicitly eligible, available products pass. Vaani offers at most two options in ascending price order. A budget limits price per pack.

Example order

```json
{
  "requestId": "bc83f632-c043-4d60-ad46-4e60c5c23c8a",
  "sku": "R05", "title": "Everyday rice", "pack": "5 kg",
  "price": 325, "category": "grain", "quantity": 1, "total": 325,
  "description": "Everyday rice, 5 kg, 325 rupees",
  "customer": "DEMO-01", "pickup": "Village collection centre"
}
```

The retailer must revalidate stock and price atomically and return the original receipt on a repeated `requestId`. Reconcile uncertain writes at the retailer before retrying. A quote expires after ten minutes. Changing the merchant, price, pack or availability requires a fresh quote.

## Extend a merchant

Edit [lib/merchant.js](lib/merchant.js) and restart both processes after rebuilding. Replace `httpAdapter` with an object implementing async `search(query)`, `get(sku)` and `order(body)` to map another API. Register trusted server-side JavaScript inside `merchant()` before returning `shop`.

```js
shop.addFilter("products.filter", items =>
  items.filter(p => p.category !== "fragile")
)
shop.addFilter("checkout.validate", ({ quantity }) =>
  quantity <= 2 || "Only two packs per pickup"
)
shop.addAction("order.created", receipt => {
  console.info("Pickup ready for processing", receipt.id)
})
```

Filters run in registration order. Product filters can remove SKUs. The existing `product.describe` hook converts a product to speech text. Subsequent description filters receive that text. Validators must return `true` or a refusal message. Hooks have a two-second wait limit. The post-order action is best effort and cannot undo a retailer receipt.

## Connect Bolna

1. Keep the console on loopback. Forward only port 3212 with an HTTPS tunnel, for example `ngrok http http://127.0.0.1:3212 --inspect=false`. In a separate terminal from this directory run `RELAY_URL=https://your-tunnel.example npm run relay`. Both processes must share the same local `DATA_DIR` (default `.data`).
2. In [Agent Studio](https://platform.bolna.ai/agent-studio) create a Cascaded agent. Use the Developers panel to copy the prompt and paste the tool JSON into Tools → Custom Function → Write manually. See [Bolna custom functions](https://www.bolna.ai/docs/tool-calling/custom-function-calls).
3. In Extractions, paste the webhook URL and enable headers. Use the key `Authorization` with the full copied header value. Save the agent and clear the clipboard. Treat both exports as secrets. Reconfigure both destinations if the tunnel changes.
4. The relay accepts authenticated JSON POSTs only. `/commerce` dispatches `shop` actions. Search takes `query` and optional `budget`. Quote takes `sku` and `quantity`. Cancel takes `quoteId`. Confirm requires `quoteId` and `confirmation` equal to `YES` after spoken approval. `/webhook` ignores other statuses and records completed calls once per execution `id` using `conversation_duration` or `duration` in seconds.
5. Stop the tunnel after the demo. Keep the SQLite directory, credentials and console private. Use the local Playground for credit-free walkthroughs.

## Scope

This is a single-merchant hackathon sandbox. Buyer verification, spoken consent and pickup are simulated. A tool credential authenticates the integration only. There is no per-caller identity binding, payment collection, public admin login or phone provisioning. Before real orders, add verified customer and call binding, independent consent checks, merchant authentication, abuse controls, durable order reconciliation and an appropriate retention policy. Use only fictional data with this build.
