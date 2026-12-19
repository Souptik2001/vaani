import { createHash } from "node:crypto";
import { db, read, rules, write } from "./db.js";
import { buildAgent, defaultProfile, languages, profileFrom, validName } from "./bolna.js";

const fail = message => ({ ok: false, message });

export function saveProfile(data) {
  const profile = profileFrom(data);
  if (!profile) return fail("Check the assistant name and select a starting language.");
  write("profile", profile);
  return { ok: true };
}

function config(key) {
  return buildAgent(rules().name, read("profile") || defaultProfile, read("relay"), key);
}

// Hash the public preview so an old tab cannot deploy different settings.
function revision(payload) {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

export function agentState() {
  const payload = config();
  return {
    profile: read("profile") || defaultProfile,
    languages,
    name: payload.agent_config.agent_name,
    greeting: payload.agent_config.agent_welcome_message,
    prompt: payload.agent_prompts.task_1.system_prompt,
    hasKey: Boolean(process.env.BOLNA_API_KEY?.trim()),
    revision: revision(payload),
    deployment: read("deployment"),
  };
}

export function downloadAgent() {
  return { ok: true, value: config() };
}

export async function deployAgent(data) {
  const key = (process.env.BOLNA_API_KEY || data.apiKey || "").trim();
  if (!key || /\s/.test(key) || key.length > 1024)
    return fail("Provide a valid Bolna API key.");
  const relay = read("relay");
  if (!relay || !relay.startsWith("https://") || new URL(relay).origin !== relay)
    return fail("Start the HTTPS relay before deploying.");
  if (!validName(rules().name, 52) || data.revision !== revision(config()))
    return fail("Review the latest store and agent settings before deploying.");
  const payload = config(read("key"));
  // Only one create request per workspace. Never retry an ambiguous POST.
  const lock = db.prepare("INSERT OR IGNORE INTO kv VALUES ('deployment',?)")
    .run(JSON.stringify({ status: "pending", revision: data.revision }));
  if (!lock.changes) return fail("Check the existing deployment in Bolna Studio.");
  try {
    const result = await fetch("https://api.bolna.ai/v2/agent", {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20000),
      redirect: "error",
      cache: "no-store",
    });
    if ([400, 401, 403, 404, 422, 429].includes(result.status)) {
      db.prepare("DELETE FROM kv WHERE k='deployment'").run();
      return fail("Bolna rejected the request (" + result.status +
        "). Check your API key, account and model settings.");
    }
    if (!result.ok) throw Error();
    const { agent_id } = await result.json();
    if (typeof agent_id !== "string" || !/^[a-z0-9_-]{1,100}$/i.test(agent_id))
      throw Error();
    write("deployment", { status: "created", id: agent_id, revision: data.revision });
    return { ok: true };
  } catch {
    write("deployment", { status: "unknown", revision: data.revision });
    return fail("Creation is unconfirmed. Check Agent Studio before any retry.");
  }
}
