import { useState } from "react";

export default function AgentSetup({ data, run, tell, busy, post }) {
  const { agent, rules, relay } = data;
  const { languages, deployment } = agent;
  const [draft, setDraft] = useState(agent.profile);
  const [review, setReview] = useState("");
  const dirty = JSON.stringify(draft) !== JSON.stringify(agent.profile);
  const reviewing = !dirty && review === agent.revision;
  const change = (values) => {
    setReview("");
    setDraft({ ...draft, ...values });
  };
  const save = (event) => {
    event.preventDefault();
    run(async () => {
      await post("agent/profile", draft);
      setDraft({ ...draft, assistant: draft.assistant.trim() });
      tell("Agent settings saved");
    });
  };
  const download = () => run(async () => {
    const { value } = await post("agent/download", {});
    const file = new Blob([JSON.stringify(value, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = "vaani-agent.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });
  const deploy = (event) => {
    event.preventDefault();
    const input = event.currentTarget.elements.apiKey;
    const apiKey = input?.value.trim();
    if (input) input.value = "";
    run(async () => {
      await post("agent/deploy", { revision: review, apiKey });
      tell("Agent created in Bolna");
    });
  };
  return (
    <section className="agent-setup">
      <div className="between">
        <h2>Deploy to Bolna</h2>
        <span className="badge">{agent.name}</span>
      </div>
      <p>Choose how the assistant greets callers at <b>{rules.name}</b>. Change the store name in Store rules.</p>
      <div className="agent-grid">
        <form onSubmit={save}>
          <div className="agent-pair">
            <label>Assistant name
              <input required maxLength={40} value={draft.assistant}
                onChange={e => change({ assistant: e.target.value })} />
            </label>
            <label>Starting language
              <select aria-label="Starting language" value={draft.primary}
                onChange={e => change({ primary: e.target.value })}>
                {draft.languages.map(code => <option key={code} value={code}>{languages[code]}</option>)}
              </select>
            </label>
          </div>
          <fieldset>
            <legend>Call languages</legend>
            <div className="agent-languages">
              {Object.entries(languages).map(([code, label]) => (
                <label key={code}>
                  <input type="checkbox" checked={draft.languages.includes(code)}
                    disabled={code === draft.primary}
                    onChange={e => change({
                      languages: Object.keys(languages).filter(id =>
                        id === code ? e.target.checked : draft.languages.includes(id)),
                    })} />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
          <p>{draft.languages.length > 1 ? "Switches on request or automatic detection." : "Calls stay in the starting language."}</p>
          <div className="actions">
            <button className="btn" disabled={!dirty || busy}>Save settings</button>
            {dirty && <button type="button" className="link" onClick={() => change(agent.profile)}>Discard</button>}
          </div>
        </form>
        <div className="agent-preview">
          <b>Saved greeting · {languages[agent.profile.primary]}</b>
          <p lang={agent.profile.primary}>{agent.greeting}</p>
          <div className="actions">
            <button className="btn" disabled={busy || dirty} onClick={download}>Download JSON</button>
          </div>
          <p>{dirty ? "Save settings to update the greeting and download." :
            "Export uses a relay key placeholder. No credentials included."}</p>
        </div>
      </div>
      {deployment ? (
        <div className="agent-next" role="status">
          {deployment.status === "created" ? (
            <>
              <b>Agent created · <a className="link" href={"https://platform.bolna.ai/agent/" + deployment.id}
                target="_blank" rel="noreferrer">Open in Bolna ↗</a></b>
              <p>In Extractions, add the Authorization header from Manual setup, enable all webhook statuses and save. Then connect a phone number.</p>
              {deployment.revision !== agent.revision && <p>Local settings have changed. Update the existing agent in Bolna using the new settings below.</p>}
            </>
          ) : (
            <b>{deployment.status === "pending" ? "Creation requested." : "Creation unconfirmed."} Check Bolna Studio before retrying. Duplicate deployment is blocked.</b>
          )}
        </div>
      ) : reviewing && relay ? (
        <form className="agent-next" method="post" onSubmit={deploy}>
          <b>Create {agent.name} in your Bolna account?</b>
          <p>{rules.name} · {draft.languages.map(c => languages[c]).join(", ")} · {relay}</p>
          <p>Bolna receives the shopping tool and its private relay credential. After creation, add the webhook header in Extractions. No calls will be placed.</p>
          {agent.hasKey ? <p>Using BOLNA_API_KEY from the server.</p> :
            <label>Bolna API key
              <input name="apiKey" type="password" required autoComplete="off" maxLength={1024} placeholder="Used once, never saved by Vaani" />
            </label>}
          <div className="actions">
            <button className="primary" disabled={busy}>Create agent in Bolna</button>
            <button type="button" className="btn" disabled={busy} onClick={() => setReview("")}>Cancel</button>
          </div>
        </form>
      ) : (
        <div className="row">
          <div>
            <b>{relay ? "HTTPS relay" : "Relay setup required"}</b>
            <p>{relay || "Start the relay with RELAY_URL to connect your store. You can still download the template."}</p>
          </div>
          <button className="primary" disabled={!relay || busy || dirty}
            onClick={() => setReview(agent.revision)}>Review deployment</button>
        </div>
      )}
    </section>
  );
}
