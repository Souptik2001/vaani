"use client";
import { useState, useEffect, useRef } from "react";
import { HookIndex } from "./developers/hooks/reference";
import Caller from "./caller";
import AgentSetup from "./developers/agent-setup";
import { I, Wave } from "./icons";
import { feeFor } from "../lib/fees";
const pages = ["Studio", "Orders", "Activity", "Rules", "Developers"];
const labels = [
  "Playground",
  "Vaani order activity",
  "Call activity",
  "Store rules",
  "Developers",
];
const clock = (t) =>
  new Date(t).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
const money = (v) =>
  "₹" + v.toLocaleString("en-IN", { maximumFractionDigits: 2 });
async function post(route, data) {
  const r = await fetch("/api/" + route, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const result = await r.json();
  if (!result.ok) throw new Error(result.message || "Request failed");
  return result;
}
function Switch({ on, label, change, disabled }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      type="button"
      className={"switch " + (on ? "on" : "")}
      disabled={disabled}
      onClick={() => change(!on)}
    >
      <i />
    </button>
  );
}
function Empty({ title, detail }) {
  return (
    <div className="empty">
      <I n="Activity" size={27} />
      <h3>{title}</h3>
      <p>{detail}</p>
    </div>
  );
}
function Feed({ events }) {
  return (
    <div className="feed">
      {events.length ? (
        events.map((e) => (
          <div className="event" key={e.id}>
            <div>
              <code>{e.name}</code>
              <time>{clock(e.created)}</time>
            </div>
            <p>{e.note}</p>
            <small>{e.channel}</small>
          </div>
        ))
      ) : (
        <Empty
          title="Waiting for an event"
          detail="Search the store or update a rule to see the hooks that run."
        />
      )}
    </div>
  );
}
function Breakdown({ order }) {
  return (
    <dl className="breakdown">
      <dt>Items</dt>
      <dd>{money(order.subtotal ?? order.total)}</dd>
      {order.vaaniFee !== undefined && (
        <>
          <dt>Vaani fee</dt>
          <dd>{money(order.vaaniFee)}</dd>
        </>
      )}
      <dt>Total</dt>
      <dd>{money(order.total)}</dd>
    </dl>
  );
}
export default function Console() {
  const [seconds, time] = useState(330);
  const [data, set] = useState(),
    [page, nav] = useState(0),
    [error, report] = useState(""),
    [busy, lock] = useState(false);
  const [notice, tell] = useState(""),
    serial = useRef(0);
  const load = async () => {
    const id = ++serial.current;
    try {
      const state = await (
        await fetch("/api/workspace", { cache: "no-store" })
      ).json();
      if (id === serial.current) set(state);
    } catch {
      report("Console unavailable. Check the local server.");
    }
  };
  useEffect(() => {
    load();
    const timer = setInterval(load, 4000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => tell(""), 3300);
      return () => clearTimeout(t);
    }
  }, [notice]);
  const run = async (fn) => {
    if (busy) return;
    lock(true);
    report("");
    try {
      await fn();
      await load();
    } catch (e) {
      report(e.message);
    } finally {
      lock(false);
    }
  };
  if (!data) return <div className="loading">{error || "Opening Vaani…"}</div>;
  const { rules, connected, orders, events, calls } = data;
  const open = (i) => {
    nav(i);
    report("");
    window.scrollTo(0, 0);
  };
  const config = async (change) => {
    await post("settings", { ...rules, ...change });
    tell("Store rules saved");
  };
  return (
    <div className="shell">
      <aside>
        <div className="logo">
          <span>
            <I n="Studio" size={24} />
          </span>
          vaani
        </div>
        <div className="store">
          <I n="store" />
          <div>
            <b>{rules.name}</b>
            <small>Demo workspace</small>
          </div>
        </div>
        <nav>
          {pages.map((name, i) => (
            <button
              key={name}
              className={page === i ? "active" : ""}
              aria-current={page === i ? "page" : undefined}
              disabled={busy}
              onClick={() => open(i)}
            >
              <I n={name} />
              {labels[i]}
              {i === 1 && orders.length > 0 ? <em>{orders.length}</em> : null}
            </button>
          ))}
        </nav>
        <div className="foot">
          <a href="http://127.0.0.1:3211" target="_blank" rel="noreferrer">
            <I n="store" />
            Demo storefront <I n="jack" size={15} />
          </a>
          <div className="badge">
            <i /> Local sandbox
          </div>
        </div>
      </aside>
      <main>
        <div className="top">
          <span>
            Console <b>/</b> {labels[page]}
          </span>
          <div className={"badge " + (!connected ? "bad" : "")}>
            <i />
            {connected ? "Retailer connected" : "Retailer offline"}
          </div>
        </div>
        <div className="workspace">
          <div className="heading">
            <div>
              <h1>{page === 0 ? "Voice playground" : labels[page]}</h1>
              <p>
                {
                  [
                    "Try the same shopping tools your Bolna agent uses.",
                    "Retailer receipts for orders placed through Vaani.",
                    "Review usage estimates and the latest commerce events.",
                    "Configure what shoppers can buy and how calls are priced.",
                    "Connect the voice agent and extend checkout behaviour.",
                  ][page]
                }
              </p>
            </div>
            <a
              className="btn"
              href="https://platform.bolna.ai/agent-studio"
              target="_blank"
              rel="noreferrer"
            >
              Bolna Studio <I n="jack" size={16} />
            </a>
          </div>
          {error && (
            <div className="error" role="alert">
              {error}
              <button onClick={() => report("")} aria-label="Dismiss">
                <I n="close" />
              </button>
            </div>
          )}
          {notice && (
            <div className="toast" role="status">
              <I n="check" />
              {notice}
            </div>
          )}
          <div hidden={page !== 0}>
            <Play
              {...{
                busy,
                run,
                rules,
                config,
                events,
                open,
                connected,
                seconds,
                time,
              }}
            />
          </div>
          {page === 1 && (
            <section>
              <h2>
                Receipts <em>{orders.length}</em>
              </h2>
              {!orders.length ? (
                <Empty
                  title="No orders yet"
                  detail="Confirm a quote in the playground to create a receipt."
                />
              ) : (
                orders.map((o) => (
                  <div className="row" key={o.id}>
                    <div>
                      <b>
                        {o.id} · {o.title}
                      </b>
                      <p>
                        {o.quantity} × {o.pack} · {o.pickup}
                      </p>
                      {o.vaaniFee !== undefined && (
                        <p>
                          Items {money(o.subtotal)} · Vaani fee{" "}
                          {money(o.vaaniFee)}
                        </p>
                      )}
                      <small>
                        {o.customer} · {o.channel} · {new Date(o.created).toLocaleString()}
                      </small>
                    </div>
                    <strong>{money(o.total)}</strong>
                  </div>
                ))
              )}
            </section>
          )}
          {page === 2 && (
            <div className="columns">
              <section>
                <h2>Usage ledger</h2>
                <p>
                  Full-call estimates only. Orders use the fee quoted at
                  checkout.
                </p>
                {calls.length ? (
                  calls.map((c) => (
                    <div key={c.id} className="row">
                      <div>
                        <b>
                          {c.outcome} · {Math.floor(c.seconds / 60)}m{" "}
                          {c.seconds % 60}s
                        </b>
                        <p>{new Date(c.created).toLocaleString()}</p>
                      </div>
                      <strong>{money(c.fee)}</strong>
                    </div>
                  ))
                ) : (
                  <Empty
                    title="No completed calls"
                    detail="Add a sample from Store rules or connect the Bolna webhook."
                  />
                )}
              </section>
              <section>
                <h2>Event log</h2>
                <Feed events={events} />
              </section>
            </div>
          )}
          {page === 3 && (
            <Rules {...{ rules, config, busy, run, tell, seconds, time }} />
          )}
          {page === 4 && <Developer {...{ data, run, tell, busy }} />}
        </div>
      </main>
    </div>
  );
}

function Play({
  busy,
  run,
  rules,
  config,
  events,
  open,
  connected,
  seconds,
  time,
}) {
  const [session, setSession] = useState(null);
  const shop = (payload) => post("shop", { ...payload, execution_id: session.execution_id });
  useEffect(() => { setSession(null); }, [rules.base]);
  const [query, q] = useState("Rice"),
    [budget, b] = useState("500"),
    [result, results] = useState(null);
  const [choice, choose] = useState(null),
    [qty, num] = useState(1),
    [quote, ask] = useState(null),
    [receipt, done] = useState(null);
  const reset = () => {
    results(null);
    choose(null);
    num(1);
    ask(null);
    done(null);
  };
  const discard = async () => {
    if (quote) await shop({ action: "cancel", quoteId: quote.quoteId });
    ask(null);
  };
  const search = async (term = query) => {
    await discard();
    reset();
    results(
      await shop({
        action: "search",
        query: term,
        budget: Number(budget),
      }),
    );
  };
  useEffect(() => {
    reset();
  }, [rules.base, rules.light, rules.excluded, rules.limit, rules.pickup, session?.execution_id]);
  return (
    <div className="columns">
      <div className="stack">
        <Caller {...{ session, setSession, busy, run, post, connected }} />
        {session?.state === "approved" && <>
        <div className="hero">
          <Wave />
          <div className="caption">
            <span>
              <I n="Studio" /> Text simulation
            </span>
            <span>No call credits used</span>
          </div>
          <div className="intro">What would you like to find?</div>
          <form
            className="search"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => search());
            }}
          >
            <label>
              Product
              <input
                aria-label="Product"
                required
                maxLength={80}
                placeholder="Try rice"
                disabled={busy}
                value={query}
                onChange={(e) => q(e.target.value)}
              />
            </label>
            <label>
              Budget (₹)
              <input
                aria-label="Budget"
                type="number"
                min="1"
                max="999999"
                placeholder="Any"
                disabled={busy}
                value={budget}
                onChange={(e) => b(e.target.value)}
              />
            </label>
            <button
              className="lime"
              disabled={busy || !connected || !query.trim()}
            >
              <I n="search" /> Search
            </button>
          </form>
          <div className="suggest">
            Try{" "}
            {["Rice", "Tea", "Dal", "Soap"].map((x) => (
              <button
                disabled={busy}
                key={x}
                onClick={() => {
                  q(x);
                  run(() => search(x));
                }}
              >
                {x}
              </button>
            ))}
          </div>
        </div>
        {receipt ? (
          <section className="success">
            <span className="tag">
              <I n="check" /> Order confirmed
            </span>
            <h2>
              {receipt.id} · {money(receipt.total)}
            </h2>
            <p>
              {receipt.title} · {receipt.pack} × {receipt.quantity}
            </p>
            <Breakdown order={receipt} />
            <p>{receipt.pickup} · Demo only</p>
            <div className="actions">
              <button className="primary" onClick={reset}>
                New search
              </button>
              <button className="btn" onClick={() => open(1)}>
                View Vaani order activity
              </button>
            </div>
          </section>
        ) : quote ? (
          <section>
            <h2>Confirm your order</h2>
            <div className="row">
              <div>
                <b>{quote.title}</b>
                <p>
                  {quote.quantity} × {quote.pack} at {money(quote.price)}
                </p>
              </div>
            </div>
            <Breakdown order={quote} />
            <p>
              Fee locked at {Math.floor(quote.callSeconds / 60)}m{" "}
              {quote.callSeconds % 60}s of simulated call time.
            </p>
            <p>{quote.customer} · {quote.pickup} · Pay on pickup</p>
            <div className="actions">
              <button
                disabled={busy}
                className="primary"
                onClick={() =>
                  run(async () => {
                    const v = await shop({
                      action: "confirm",
                      quoteId: quote.quoteId,
                      confirmation: "YES",
                    });
                    ask(null);
                    done(v.receipt);
                  })
                }
              >
                Confirm order
              </button>
              <button
                className="btn"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await discard();
                    choose(null);
                  })
                }
              >
                Change selection
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await discard();
                    reset();
                  })
                }
              >
                Cancel
              </button>
            </div>
          </section>
        ) : result ? (
          <section>
            <h2>
              Spoken options <em>{result.items.length}</em>
            </h2>
            <p>
              {result.filtered} excluded by availability, budget or store rules.
            </p>
            {result.items.map((p) => (
              <button
                key={p.sku}
                className={
                  "row option " + (choice?.sku === p.sku ? "selected" : "")
                }
                disabled={busy}
                onClick={() => {
                  choose(p);
                  num(1);
                }}
              >
                <I n="box" size={22} />
                <div>
                  <b>{p.title}</b>
                  <p>
                    {p.pack} · {p.sku}
                  </p>
                </div>
                <strong>{money(p.price)}</strong>
                <I n={choice?.sku === p.sku ? "check" : "arrow"} />
              </button>
            ))}
            {!result.items.length && (
              <Empty
                title="No eligible products"
                detail="Try a different product or increase your budget."
              />
            )}
            {choice && (
              <div className="actions">
                <label>
                  Packs{" "}
                  <input
                    className="count"
                    type="number"
                    min="1"
                    value={qty}
                    onChange={(e) => num(e.target.value)}
                  />
                </label>
                <label>
                  Simulated call (seconds)
                  <input
                    className="count"
                    type="number"
                    min="0"
                    max="86400"
                    value={seconds}
                    onChange={(e) =>
                      time(e.target.value === "" ? "" : Number(e.target.value))
                    }
                  />
                </label>
                <button
                  disabled={
                    busy ||
                    !Number.isInteger(seconds) ||
                    seconds < 0 ||
                    seconds > 86400
                  }
                  className="primary"
                  onClick={() =>
                    run(async () =>
                      ask(
                        (
                          await shop({
                            action: "quote",
                            sku: choice.sku,
                            quantity: Number(qty),
                            callSeconds: seconds,
                          })
                        ).quote,
                      ),
                    )
                  }
                >
                  Get quote <I n="arrow" />
                </button>
              </div>
            )}
          </section>
        ) : (
          <section>
            <h2>Shopping flow</h2>
            <div className="flow">
              {[
                ["search", "Search", "Filter the live catalogue"],
                ["box", "Quote", "Check price and stock"],
                ["check", "Confirm", "Create a demo order"],
              ].map(([icon, name, desc], i) => (
                <div key={name}>
                  <span>
                    <I n={icon} />
                  </span>
                  <b>{name}</b>
                  <p>{desc}</p>
                </div>
              ))}
            </div>
          </section>
        )}
        </>}
      </div>
      <div className="stack">
        <section>
          <div className="between">
            <h2>Pickup filter</h2>
            <Switch
              label="5 kg pickup limit"
              disabled={busy}
              on={rules.light}
              change={(light) =>
                run(async () => {
                  await discard();
                  await config({ light });
                })
              }
            />
          </div>
          <p>
            Only offer packs up to 5 kg. Search for rice before and after
            switching.
          </p>
          <code>products.filter</code>
        </section>
        <section>
          <div className="between">
            <h2>Live events</h2>
            <button className="link" onClick={() => open(2)}>
              View all <I n="arrow" size={15} />
            </button>
          </div>
          <Feed events={events.slice(0, 4)} />
        </section>
      </div>
    </div>
  );
}

function Rules({ rules, run, config, busy, tell, seconds, time }) {
  const [draft, set] = useState(rules);
  const field = (key, label, type = "text", opts = {}) => (
    <label>
      {label}
      <input
        {...opts}
        type={type}
        value={draft[key]}
        onChange={(e) =>
          set({
            ...draft,
            [key]: type === "number" ? Number(e.target.value) : e.target.value,
          })
        }
      />
    </label>
  );
  return (
    <div className="columns">
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => config(draft));
        }}
      >
        <section className="fields">
          <h2>Store connection</h2>
          {field("name", "Workspace name", "text", {
            maxLength: 52,
            required: true,
          })}
          {field("base", "Merchant API base", "url", { required: true })}
          <p>Choose a URL allowed by the server’s MERCHANT_BASES setting.</p>
          {field("callLimit", "Calls per number in 24 hours", "number", { required: true, min: 1, max: 100 })}
          {field("pickup", "Pickup point", "text", { required: true, maxLength: 100 })}
          <p>The merchant approves each caller. The phone limit applies to Bolna calls only.</p>
          {field("excluded", "Excluded categories", "text", {
            placeholder: "Fashion, Furniture",
          })}
          {field("limit", "Maximum packs per order", "number", {
            min: 1,
            max: 50,
            required: true,
          })}
          <div className="between">
            <b>5 kg pickup limit</b>
            <Switch
              label="5 kg pickup limit"
              on={draft.light}
              change={(light) => set({ ...draft, light })}
            />
          </div>
        </section>
        <section className="fields">
          <h2>Buyer fee policy</h2>
          <p>
            Checkout includes a Vaani fee for each started minute after the free
            allowance. The fee is fixed when quoted. Set the rate to zero to
            waive it. Bolna costs are separate.
          </p>
          {field("free", "Free minutes", "number", {
            min: 0,
            max: 120,
            required: true,
          })}
          {field("fee", "₹ per additional started minute", "number", {
            min: 0,
            max: 100,
            step: 0.01,
            required: true,
          })}
          <button disabled={busy} className="primary">
            Save rules
          </button>
        </section>
      </form>
      <section className="fields">
        <h2>Fee preview</h2>
        <label>
          Call length in seconds
          <input
            type="number"
            min="0"
            max="86400"
            value={seconds}
            onChange={(e) => time(Number(e.target.value))}
          />
        </label>
        <div className="amount">{money(feeFor(seconds, draft))}</div>
        <p>
          Playground uses this duration and your saved rules for new quotes.
          Logging a sample only adds it to Call activity.
        </p>
        <button
          className="btn"
          disabled={
            busy ||
            JSON.stringify(rules) !== JSON.stringify(draft) ||
            !Number.isInteger(seconds) ||
            seconds < 0 ||
            seconds > 86400
          }
          onClick={() =>
            run(async () => {
              await post("sample", { duration: seconds });
              tell("Sample added to Call activity");
            })
          }
        >
          Log simulated call
        </button>
      </section>
    </div>
  );
}

function Developer({ data, run, tell, busy }) {
  const copy = (label, fn) => (
    <button
      className="btn"
      onClick={() =>
        run(async () => {
          const value = await fn();
          await navigator.clipboard.writeText(value);
          tell("Copied to clipboard");
        })
      }
    >
      <I n="copy" size={15} />
      {label}
    </button>
  );
  const setup = (kind) => async () => (await post("setup", { kind })).value;
  return (
    <div className="stack">
      <AgentSetup {...{ data, run, tell, busy, post }} />
      <section>
        <h2>Manual setup</h2>
        <p>
          Use the manual Cascaded editor. In Tools, choose Custom Function →
          Write manually. In Extractions, enable all webhook statuses and add
          the Authorization header.
        </p>
        <div className="row">
          <div>
            <b>Agent instructions</b>
            <p>Saved settings for {data.rules.name} · Pickup only</p>
          </div>
          {copy("Copy prompt", () => data.agent.prompt)}
        </div>
        {data.relay ? (
          <>
            <div className="row">
              <div>
                <b>Shopping function</b>
                <p>{data.relay}/commerce</p>
              </div>
              {copy("Copy tool JSON", setup("tool"))}
            </div>
            <div className="row">
              <div>
                <b>Inbound caller screening</b>
                <p>Calling → Inbound Calling → Internal API. Use the same Authorization header and allow only database matches.</p>
              </div>
              {copy("Copy screening URL", () => data.relay + "/callers")}
            </div>
            <div className="row">
              <div>
                <b>Call status webhook</b>
                <p>{data.relay}/webhook</p>
              </div>
              {copy("Copy webhook URL", () => data.relay + "/webhook")}
            </div>
            <div className="row">
              <div>
                <b>Authorization</b>
                <p>
                  The tool JSON and header include a private relay credential.
                  Keep both private.
                </p>
              </div>
              {copy("Copy header value", setup("header"))}
            </div>
            <div className="row">
              <div>
                <b>Webhook headers</b>
                <p>Paste this private JSON into Extractions → Add headers. Select all statuses.</p>
              </div>
              {copy("Copy headers JSON", async () =>
                JSON.stringify({ Authorization: await setup("header")() }),
              )}
            </div>
            <button
              className="link"
              onClick={() =>
                run(async () => {
                  await navigator.clipboard.writeText("");
                  tell("Clipboard cleared");
                })
              }
            >
              Clear clipboard
            </button>
          </>
        ) : (
          <p>Start the relay to enable tool and webhook setup.</p>
        )}
      </section>
      <section>
        <h2>Merchant SDK</h2>
        <p>The merchant owns account approval, inventory and orders.</p>
        <pre>{`POST  /account
GET   /products?query=rice
GET   /products/{sku}
POST  /orders`}</pre>
      </section>
      <section>
        <div className="between">
          <h2>Merchant hooks</h2>
          <a href="/developers/hooks" className="link">
            Open guide →
          </a>
        </div>
        <p>Choose a hook for its inputs, return value and code example.</p>
        <HookIndex />
      </section>
    </div>
  );
}
