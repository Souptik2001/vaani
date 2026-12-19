import { createServer } from "node:http";
import { timingSafeEqual } from "node:crypto";
import { screenCaller } from "./lib/accounts.js";
import { execute, usage } from "./lib/engine.js";
import { read, write } from "./lib/db.js";

const url = new URL(process.env.RELAY_URL);
if (url.protocol !== "https:")
  throw Error("Set RELAY_URL to your HTTPS origin");
const auth = Buffer.from("Bearer " + read("key"));
let requests = 0;
setInterval(() => {
  requests = 0;
}, 60000).unref();
const server = createServer(async (req, res) => {
  function reply(status, body) {
    res.writeHead(status, {
      "content-type": "application/json",
      "cache-control": "no-store",
    });
    res.end(JSON.stringify(body));
  }
  const screen = req.method === "GET" && req.url.startsWith("/callers?");
  if (!screen && (req.method !== "POST" || !["/commerce", "/webhook"].includes(req.url)))
    return reply(404, { error: "Unknown route" });
  const supplied = Buffer.from(req.headers.authorization || "");
  if (auth.length !== supplied.length || !timingSafeEqual(auth, supplied))
    return reply(401, { error: "Unauthorized" });
  if (++requests > 100) return reply(429, { error: "Rate limit" });
  try {
    if (screen) {
      const params = new URLSearchParams(req.url.split("?")[1]);
      const phone = (params.get("contact_number") || "").replace(/^ /, "+");
      return reply(200, screenCaller(params.get("execution_id"), phone));
    }
    let body = "";
    req.setEncoding("utf8");
    for await (const part of req) {
      body += part;
      if (body.length > 262144)
        return reply(413, { error: "Payload too large" });
    }
    const data = JSON.parse(body);
    if (req.url === "/webhook") {
      const result = usage(data);
      return reply(result.ok ? 200 : 400, result);
    }
    reply(200, await execute(data, "Bolna"));
  } catch {
    reply(400, {
      ok: false,
      message: "Check tool arguments and retailer availability.",
    });
  }
});
server.listen(3212, "127.0.0.1", () => {
  write("relay", url.origin);
  console.log("Protected tool relay listening on 3212");
});
