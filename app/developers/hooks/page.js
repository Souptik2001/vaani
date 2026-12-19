import { HookIndex, hooks } from "./reference";

export const metadata = { title: "Merchant hooks · Vaani Developers" };

export default function HookReference() {
  return (
    <main className="hook-guide stack" id="top">
      <header>
        <a className="link" href="/">
          ← Vaani console
        </a>
        <h1>Merchant hooks</h1>
        <p>
          Filters shape the shopping flow. An action runs after checkout. Select
          a hook to see its contract and example.
        </p>
      </header>
      <section>
        <h2>Hook index</h2>
        <HookIndex local />
      </section>
      <section>
        <h2>Where to add your code</h2>
        <p>
          In <code>lib/merchant.js</code>, register handlers inside{" "}
          <code>merchant(base)</code> before <code>return shop</code>. The
          starter already registers all four hooks. Replace the matching example
          to change its behaviour. Rebuild the console and restart both the
          console and relay.
        </p>
        <p>
          Handlers run in registration order and may be asynchronous. Vaani
          waits up to two seconds per handler. Each filter receives a second
          argument with <code>rules</code>, <code>shop</code> and{" "}
          <code>channel</code> (Console or Bolna).
        </p>
      </section>
      {hooks.map(({ name, type, summary, when, input, output, example }) => (
        <section key={name} id={name}>
          <div className="between">
            <h2>{name}</h2>
            <span className="badge">{type}</span>
          </div>
          <p>{summary}</p>
          <h3>When it runs</h3>
          <p>{when}</p>
          <h3>Input</h3>
          <p>{input}</p>
          <h3>Return value</h3>
          <p>{output}</p>
          <pre>{example}</pre>
          <a className="link" href="#top">
            Back to index ↑
          </a>
        </section>
      ))}
    </main>
  );
}
