import { useState } from "react";

export default function Caller({ session, setSession, busy, run, post, connected }) {
  const [phone, setPhone] = useState("+12025550101");
  const check = () => run(async () => {
    try {
      const result = session
        ? await post("shop", { action: "account", execution_id: session.execution_id })
        : await post("signin", { phone });
      setSession({ ...session, ...result });
    } catch (err) {
      setSession(null);
      throw err;
    }
  });
  const end = () => run(async () => {
    await post("signout", { execution_id: session.execution_id });
    setSession(null);
  });
  if (session?.state === "approved") return (
    <section className="between">
      <div><h2>Signed in · {session.customer}</h2><p>Test call · •••• {phone.slice(-4)}</p></div>
      <button className="btn" disabled={busy} onClick={end}>End call</button>
    </section>
  );
  return (
    <section className="fields">
      <h2>{session ? "Waiting for store approval" : "Sign in before shopping"}</h2>
      {session ? <>
        <p>Approve the request for •••• {phone.slice(-4)} in the test store. If this is a new number, choose to create an account there. The request expires in two minutes.</p>
        <a className="link" href="http://127.0.0.1:3211" target="_blank" rel="noreferrer">Open demo storefront ↗</a>
        <div className="actions">
          <button className="primary" disabled={busy} onClick={check}>Check approval</button>
          <button className="btn" disabled={busy} onClick={end}>Cancel sign-in</button>
        </div>
      </> : <>
        <p>Simulate the phone number supplied by the calling service. Use fictional numbers only.</p>
        <label>Test caller number
          <input type="tel" value={phone} maxLength={16} onChange={e=>setPhone(e.target.value)} />
        </label>
        <div className="caller-options">
          <button className="btn" onClick={()=>setPhone("+12025550101")}>Existing · 0101</button>
          <button className="btn" onClick={()=>setPhone("+12025550102")}>Try · 0102</button>
        </div>
        <p>0101 has an account. Try 0102 to register, then call again to reuse the account.</p>
        <button className="primary" disabled={busy || !connected} onClick={check}>Start test call</button>
      </>}
    </section>
  );
}
