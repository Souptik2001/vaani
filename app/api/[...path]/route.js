import { snapshot, read } from "../../../lib/db.js";
import { startPlayground, finishCall } from "../../../lib/accounts.js";
import { execute, saveRules, usage } from "../../../lib/engine.js";
import { tool } from "../../../lib/bolna.js";
import { agentState, deployAgent, downloadAgent, saveProfile } from "../../../lib/deploy.js";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
function local(req) {
  const host = req.headers.get("host");
  return (
    ["127.0.0.1:3210", "localhost:3210"].includes(host) &&
    (!req.headers.get("origin") ||
      req.headers.get("origin") === "http://" + host)
  );
}
const json = (body) =>
  Response.json(body, { headers: { "Cache-Control": "no-store" } });
export async function GET(req) {
  if (!local(req)) return new Response(null, { status: 403 });
  const state = snapshot();
  try {
    const response = await fetch(state.rules.base + "/products?query=", {
      signal: AbortSignal.timeout(2200),
      redirect: "error",
      cache: "no-store",
      headers: process.env.RETAILER_TOKEN
        ? { Authorization: "Bearer " + process.env.RETAILER_TOKEN }
        : {},
    });
    state.connected = response.ok;
    state.catalogue = response.ok ? (await response.json()).length : 0;
  } catch {
    state.connected = false;
  }
  return json({ ...state, agent: agentState() });
}
export async function POST(req, { params }) {
  if (!local(req) || req.headers.get("content-type") !== "application/json")
    return new Response(null, { status: 403 });
  try {
    const { path } = await params;
    const data = await req.json();
    switch (path.join("/")) {
      case "signin":
        return json(await startPlayground(data.phone));
      case "signout":
        finishCall(data.execution_id, "Console");
        return json({ ok: true });
      case "shop":
        return json(await execute(data));
      case "settings":
        return json(saveRules(data));
      case "agent/profile":
        return json(saveProfile(data));
      case "agent/download":
        return json(downloadAgent());
      case "agent/deploy":
        return json(await deployAgent(data));
      case "sample":
        return json(usage(data, true));
      case "setup": {
        const base = read("relay");
        if (!base)
          return json({ ok: false, message: "Start the relay first." });
        return json({
          ok: true,
          value:
            data.kind === "tool"
              ? JSON.stringify(tool(base, read("key")), null, 2)
              : "Bearer " + read("key"),
        });
      }
      default:
        return new Response(null, { status: 404 });
    }
  } catch {
    if (new URL(req.url).pathname.startsWith("/api/agent/"))
      return json({ ok: false, message: "Check the agent settings and deployment status." });
    return json({
      ok: false,
      message:
        "Could not reach the store. Check the API connection and try again.",
    });
  }
}
