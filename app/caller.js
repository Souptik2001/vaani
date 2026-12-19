import { useState } from "react";

export default function Caller({ session, setSession, busy, run, post, connected }) {
  const [phone, setPhone] = useState("+12025550101");
  const [code, setCode] = useState("");
  const [firstName, setName] = useState("");
  const signup = session?.state === "signup";
  const verify = session?.state === "code";
  const clear = () => { setSession(null); setCode(""); setName(""); };
  const check = event => {
    event.preventDefault();
    run(async () => {
      try {
        const result = session
          ? await post("shop", {
              action: "account", execution_id: session.execution_id,
              ...(verify ? {code} : {}),
              ...(signup ? {firstName, confirmation:"YES"} : {}),
            })
          : await post("signin", { phone });
        setSession({
          ...result, execution_id: session?.execution_id ?? result.execution_id,
          ...(result.state === "code" ? {demoCode: result.demoCode || session?.demoCode} : {}),
        });
        setCode("");
      } catch (err) {
        clear();
        throw err;
      }
    });
  };
  const end = () => run(async () => {
    await post("signout", { execution_id: session.execution_id });
    clear();
  });
  if (session?.state === "approved") return (
    <section className="between">
      <div>
        <h2>{session.firstName ? "Welcome, " + session.firstName : "Signed in"}</h2>
        <p>{session.customer} · Test call · •••• {phone.slice(-4)}</p>
      </div>
      <button className="btn" disabled={busy} onClick={end}>End call</button>
    </section>
  );
  return (
    <section>
      <form className="fields" onSubmit={check}>
        {!session ? <>
          <h2>Sign in before shopping</h2>
          <p>Simulate a phone call with a test number. Use the same number on the demo storefront.</p>
          <label>Test caller number
            <input type="tel" required disabled={busy} value={phone} maxLength={22} onChange={e=>setPhone(e.target.value)} />
          </label>
          <div className="caller-options">
            <button type="button" className="btn" disabled={busy} onClick={()=>setPhone("+12025550101")}>Existing · 0101</button>
            <button type="button" className="btn" disabled={busy} onClick={()=>setPhone("+12025550102")}>Try · 0102</button>
          </div>
          <p>Use 0101 for Swapnil or 0102 to try signup. No SMS or phone credits used.</p>
        </> : verify ? <>
          <h2>Verify your test number</h2>
          {session.demoCode && <p>Simulated SMS for •••• {phone.slice(-4)} · <strong>{session.demoCode}</strong></p>}
          <p>{session.message}</p>
          <label>Call test code
            <input autoFocus inputMode="numeric" required maxLength={6} pattern="[0-9]{6}" value={code} onChange={e=>setCode(e.target.value)} />
          </label>
        </> : signup ? <>
          <h2>{session.existing ? "Add a first name" : "Create a shopping account"}</h2>
          <p>{session.existing ? "Choose how the assistant greets you." : "No account yet. Sign up with this number to shop by phone or on the website."}</p>
          <label>First name
            <input autoFocus required maxLength={40} value={firstName} onChange={e=>setName(e.target.value)} />
          </label>
        </> : <p>{session.message}</p>}
        <div className="caller-options">
          <button className="primary" disabled={busy || !connected}>
            {!session ? "Start test call" : verify ? "Verify number" : signup ?
              (session.existing ? "Save and sign in" : "Create account and sign in") : "Check verification"}
          </button>
          {session && <button type="button" className="btn" disabled={busy} onClick={end}>Cancel sign-in</button>}
        </div>
      </form>
    </section>
  );
}
