# Vaani · Voice commerce for Bolna

Vaani lets a merchant offer a small, spoken selection from its existing catalogue and accept a confirmed pickup order. The retailer owns inventory, pricing and order creation. A Bolna agent and a local Playground use the same checkout logic. This repository contains the integration service, merchant console and [Vaani Agent template](agent/vaani-agent.json). Bring a sandbox retailer API to run checkout.

## Run locally

Use Node.js 24 or newer with built-in SQLite. Tested with Node 26. Use a single merchant per instance.

```sh
npm ci
npm test
npm run build
MERCHANT_API=http://127.0.0.1:3211/api npm start
```

Open [the console](http://127.0.0.1:3210). The tests use in-memory retailer responses and a temporary database. They work without a running store or Bolna account. For local development use `npm run dev`.

- **Playground** exercises search, quote, correction and explicit confirmation after the merchant approves a simulated caller. Confirmation writes to your configured sandbox retailer.
- **Store rules** sets the spoken store name, calls allowed per number over 24 hours, pickup point, API base, category exclusions, pickup weight filter, pack limit, free minutes and fee. Set the fee to zero for merchant-sponsored calls.
- **Vaani order activity** shows the retailer-confirmed breakdown. **Call activity** records estimates for whole calls. Only the quoted amount goes to checkout.
- **Developers** configures the voice assistant, downloads a credential-free Bolna configuration and creates an agent in your Bolna account. See [Connect Bolna](#connect-bolna).

## Account sign-in

1. In the local demo storefront, use **Sign up** for a fictional number A, enter a first name and copy the simulated code shown on the form. Log out. Try **Log in** with an unused number B. This should report that no account exists.
2. In Playground enter A, choose **Start test call** and enter the code shown there. Check the saved name and choose **End call**. Repeat with B. Enter a first name and select **Create account and sign in**. The merchant creates the account through its API. No storefront approval is needed.
3. Start another test call with B to see the saved name. Log in on the website with B to see that shopper’s orders. Website and call sessions are independent. Both accept ten-digit Indian numbers or international numbers including the + prefix. The demo codes simulate SMS and provide no proof of ownership.

For phone calls use the authenticated [Bolna inbound lookup](https://www.bolna.ai/docs/agent-setup/inbound-tab) with a linked number. In Calling → Inbound Calling, choose Internal API, paste **Copy screening URL** from Developers, set the same Authorization header as for the webhook, and enable **Allow incoming phone calls only from the chosen database**. The relay accepts `GET /callers` with `contact_number` (E.164) and `execution_id`. It returns an empty record for ineligible callers. Verify rejection with your number before public use. The default is three unique calls per number in a rolling 24 hours. The Playground is excluded.

For outbound demo calls the authenticated in-progress webhook supplies the number and execution ID. The demo retailer accepts an answered outbound callback as a sandbox shortcut when SMS is unconfigured. Inbound calls require independent merchant verification and fail closed without it. A call without usable phone metadata cannot shop.

The agent asks for consent then calls `shop` with action `account`. For state `code`, use only a dedicated demo call code. Never request website login or payment codes. For `signup`, ask permission, collect a first name and confirm it before passing `firstName` and `confirmation: "YES"`. Only `approved` unlocks shopping and permits greeting the caller by the returned name. The earlier Studio tool supports these steps through reserved searches `__account__`, `__verify__ <demo code>` and `__register__ <first name>` with the same consent requirement.

The backend uses the merchant-approved identity on every action and binds the quote to that session. A pending session expires after two minutes, an approved session ten minutes from start. The limits revoke tool access. They do not end a live phone call by themselves. Use Bolna's call timeout for a hard duration limit. Without inbound screening, an answered call can still cost money.

## Retailer contract

Set `MERCHANT_API` before initial startup. Use an API base without a trailing slash. Optionally set `MERCHANT_BASES` to a comma-separated allowlist of trusted bases selectable in Store rules. Saved settings persist across restarts. Set `RETAILER_TOKEN` in the server environment for bearer authentication. All allowed bases must be trusted to receive the same credential. Use identical settings for the console and relay.

| Request relative to API base | JSON response |
| --- | --- |
| `POST /account` | Receive `{phone, requestId, method}` with optional `code` or `{firstName, register:true}`. Keep the same request ID for each step of a call. Return `state` of `code`, `signup`, `pending`, `denied`, `unavailable` or `approved`. Include the merchant `customer` ID and optional `firstName` only on approval. |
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

Methods are `playground` (local simulation), `callback` (provider-reported outbound call) and `sms` (merchant challenge). Only the simulator may return a `demoCode`. The merchant must match the phone to its customer records and verify ownership through its own trusted channel. Only create a new account after explicit approval. Validate the approved customer and `accountRequest` at order creation. This identifier references the approval and is distinct from the order idempotency key.

Example order

```json
{
  "requestId": "bc83f632-c043-4d60-ad46-4e60c5c23c8a",
  "sku": "R05", "title": "Everyday rice", "pack": "5 kg",
  "price": 325, "category": "grain", "quantity": 1, "total": 325,
  "subtotal": 325, "vaaniFee": 2,
  "description": "Everyday rice, 5 kg, 325 rupees",
  "accountRequest": "c6eeb99d-d67c-4c67-9588-7bcbc83da09f",
  "customer": "C-001", "pickup": "Store counter"
}
```

The retailer must revalidate stock and price atomically and return the original receipt on a repeated `requestId`. Reconcile uncertain writes at the retailer before retrying. A quote expires after ten minutes. Changing the merchant, sandbox buyer, pickup point, price, pack or availability requires a fresh quote.

### Optional checkout fee

In the order request, `total` retains its original meaning of merchandise value and equals `subtotal`. The additional `vaaniFee` is in rupees. A participating store validates both amounts, adds the fee once and returns the final total, for example

```json
{"id":"ORDER-001","status":"confirmed","subtotal":325,"vaaniFee":2,"total":327}
```

Stores can waive the fee by returning the merchandise total and zero fee, or by ignoring the optional fields and sending the original ID and status response. Vaani treats an unacknowledged fee as waived. Quotes and receipts use an inclusive `total`. If the vendor declines the fee, the final receipt is lower than the quote. No money is collected in this demo.

Vaani freezes the amount when it quotes each order. With five free minutes and ₹2 per started minute, 300 seconds is free and 330 seconds adds ₹2. The Playground uses the editable simulated duration shared with Fee preview. Only saved rules affect quotes. A completion webhook never changes an order.

## Extend a merchant

Edit [lib/merchant.js](lib/merchant.js) and restart both processes after rebuilding. Replace `httpAdapter` with an object implementing async `account({phone, requestId, method, code, firstName, register})`, `search(query)`, `get(sku)` and `order(body)` to map another API. Register trusted server-side JavaScript inside `merchant()` before returning `shop`.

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

The [JSON template](agent/vaani-agent.json) ships with the service. [The renderer](lib/bolna.js) turns it into a [Bolna v2 creation request](https://www.bolna.ai/docs/api-reference/agent/v2/create) using the settings for one merchant. Install a separate instance and private data directory per merchant. No existing agent ID, phone number or Bolna account is bundled.

### Create an agent from the console

1. In **Store rules**, set the workspace name as callers should hear it, the API base and a pickup point accepted by the merchant sandbox. Save and verify the Playground can quote an item.
2. Keep the console on loopback. Forward only port 3212 with an HTTPS tunnel, for example `ngrok http http://127.0.0.1:3212 --inspect=false`. Run `RELAY_URL=https://your-tunnel.example npm run relay` in a separate terminal. Both processes must share the same local `DATA_DIR` (default `.data`). Check that you control the displayed HTTPS origin each time you deploy.
3. Open **Developers → Deploy to Bolna**. Choose the assistant name, starting language and any other [call languages](https://www.bolna.ai/docs/customizations/multilingual-config-reference). Save settings. English, Hindi, Bengali, Kannada, Tamil and Telugu are selected initially. Selecting one language disables switching.
4. Choose **Review deployment**. Check the merchant, languages and relay. Supply a Bolna API key for this request or set `BOLNA_API_KEY` on the console server before startup. The server variable takes precedence. **Create agent in Bolna** sends the configuration and private shopping tool credential to Bolna. The console stores the returned agent ID. This step creates a new agent without connecting a number or placing a call.
5. **Finish webhook authentication before testing.** Open the created agent in [Agent Studio](https://platform.bolna.ai/agent-studio). In **Extractions → Webhook Configuration**, check the URL ends in `/webhook`, enable **Add headers**, and paste **Manual setup → Copy headers JSON** from Vaani. Select **All statuses**, save the agent and clear the clipboard. Without this header the relay rejects events and call fees cannot be timed. Check the voice and model options in your account before linking your inbound phone number.

The initial provider choices are Sarvam Saaras v4, Sarvam Priya on Bulbul v3, GPT-5.4 mini and Vobiz. Review account access, pricing and language quality before calls. Edit the template and rebuild for different providers. This is a sandbox assistant with demo disclosures in each greeting.

### Download or configure manually

**Download JSON** produces a merchant-specific API payload. The file in Git is the editable source template. The download contains `{{relay_key}}` in the shopping function and uses `https://relay.example.invalid` if the relay has never been started. For a separate deployment process, substitute the correct HTTPS origin in both URLs and replace the entire shopping function `api_token` with the private header value at runtime. Submit the payload to `POST https://api.bolna.ai/v2/agent` with your own Bolna API key as bearer authorization. Finish step 5 above. Never commit filled credentials.

Alternatively create a Cascaded agent in Studio. Under **Manual setup**, copy the saved prompt, configure the greeting and languages, paste **Copy tool JSON** into **Tools → Custom Function → Write manually**, and set the webhook URL and headers as above. [Custom function guide](https://www.bolna.ai/docs/tool-calling/custom-function-calls). The manual tool JSON and header copies contain private credentials. Keep them off shared screens.

### Deployment lifecycle

Vaani creates one agent per workspace through its deployment button. It cannot detect agents previously created by hand or from a download. Local edits do not overwrite a remote agent. Update the existing agent in Studio after changing a greeting, languages or relay address. A new relay origin requires updating both tool and webhook URLs.

A rejected key can be corrected and submitted again. After an ambiguous response or interrupted deployment, creation stays blocked to prevent duplicates. Check the target account in Studio. If an agent exists, use it and finish webhook setup. Only after confirming no agent exists and no request is in flight, stop the console and clear the unfinished local marker from the project directory using the same `DATA_DIR`.

```sh
node --input-type=module -e 'import {db,read} from "./lib/db.js"; if (["unknown","pending"].includes(read("deployment")?.status)) db.prepare("DELETE FROM kv WHERE k=?").run("deployment")'
```

Restart the console and review the deployment again.

### Runtime contract

The relay accepts authenticated JSON POSTs and the authenticated caller screening GET. `/commerce` dispatches `shop` actions. Search takes `query` and optional `budget`. Quote takes `sku` and `quantity`. Cancel takes `quoteId`. Confirm requires `quoteId` and `confirmation` equal to `YES` after spoken approval.

Enable all [webhook statuses](https://www.bolna.ai/docs/post-call/polling-call-status-webhooks). Pass the [system execution ID](https://www.bolna.ai/docs/prompting/using-context) as `execution_id` on each action. Update both the prompt and tool for existing agents. The relay times each call from receipt of the first matching `in-progress` event, so delivery delays can reduce the fee. Missing timing waives the fee. A completed event records the full-call estimate once per execution using `conversation_duration` or `duration` in seconds.

Stop the tunnel after the demo. Keep the SQLite directory, credentials and console private. Use the local Playground for credit-free walkthroughs.

## Scope

This single-merchant sandbox uses simulated approval and pickup. Keep the mock store and console private. Use fictional data only. Never use simulated codes or the answered-callback shortcut for real accounts. Production requires independent proof of phone ownership, authenticated merchant endpoints, trusted provider call binding, consent checks, abuse monitoring, order reconciliation and appropriate data retention. The sandbox has no payment collection, public admin login or phone provisioning.
