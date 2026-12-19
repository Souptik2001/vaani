import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "vaani-caller-"));
const { execute, usage, saveRules } = await import("../lib/engine.js");
const { rules, db } = await import("../lib/db.js");
const { startPlayground, screenCaller, finishCall } = await import("../lib/accounts.js");
const phone = "+12025550101";
const call = (id, action, extra) => execute({ execution_id:id, action, ...extra }, "Bolna");
const search = { query:"tea" };
const events = [];
const approvals = new Map();
global.fetch = async (url, init) => {
  const body = init.body && JSON.parse(init.body);
  events.push({url,body});
  if (url.endsWith("/account"))
    return Response.json(approvals.get(body.requestId) ?? { state:"pending" });
  if (url.endsWith("/orders"))
    return Response.json({ id:"X",status:"confirmed" });
  const p = { sku:"TEA", pack:"1",price:10,title:"Tea",stock:5,voiceEligible:true };
  return Response.json(url.includes("?") ? [p] : p);
};
test("no guest browsing or spoofed buyer, even for direct tool calls", async () => {
  for (const action of ["account","search","quote","confirm"])
    assert.equal((await call("fake",action,{phone,customer:"OTHER",...search})).ok,false);
  assert.equal(events.length,0);
});
test("merchant verifies the provider's number and sessions cannot cross calls", async () => {
  usage({ id:"call-1",status:"in-progress",telephony_data:{call_type:"inbound",from_number:phone} });
  assert.equal((await call("call-1","account",{phone:"+12025550199"})).state,"pending");
  const { requestId,phone:received } = events.at(-1).body;
  assert.equal(received,phone);
  assert.equal((await call("call-1","search",search)).ok,false);
  approvals.set(requestId,{state:"approved",customer:"BUYER"});
  assert.equal((await call("call-1","account")).state,"approved");
  assert.equal((await call("call-1","search",search)).items.length,1);
  const {quote} = await call("call-1","quote",{sku:"TEA",quantity:1,customer:"OTHER"});
  assert.equal(quote.customer,"BUYER");
  assert.equal(quote.accountRequest,undefined);
  assert.ok(screenCaller("call-2",phone).eligible);
  await call("call-2","account");
  approvals.set(events.at(-1).body.requestId,{state:"approved",customer:"BUYER"});
  await call("call-2","account");
  const confirm = {quoteId:quote.quoteId,confirmation:"YES"};
  assert.equal((await call("call-2","confirm",confirm)).ok,false);
  assert.equal((await call("call-1","confirm",confirm)).receipt.customer,"BUYER");
  assert.equal(events.at(-1).body.accountRequest,requestId);
  usage({id:"call-1",status:"completed",duration:30});
  assert.equal((await call("call-1","search",search)).ok,false);
  assert.deepEqual(screenCaller("call-1",phone),{});
});
test("screening counts unique calls and enforces the rolling phone limit", () => {
  const number="+12025550120";
  saveRules({...rules(),callLimit:1});
  assert.ok(screenCaller("abc",number).eligible);
  assert.ok(screenCaller("abc",number).eligible);
  assert.deepEqual(screenCaller("def",number),{});
  assert.deepEqual(screenCaller("abc","+12025550121"),{});
  assert.deepEqual(screenCaller("hidden","blocked"),{});
});
test("Playground isolates channels, denial, expiry and sign-out", async () => {
  assert.equal((await startPlayground("123")).ok,false);
  const a = await startPlayground(phone);
  const id = a.execution_id;
  assert.equal((await call(id,"account")).ok,false);
  approvals.set(events.at(-1).body.requestId,{state:"denied"});
  assert.equal((await execute({execution_id:id,action:"account"})).ok,false);
  const b = await startPlayground(phone);
  db.prepare("UPDATE signins SET started=? WHERE id=?").run(Date.now()-121000,b.execution_id);
  assert.equal((await execute({execution_id:b.execution_id,action:"account"})).ok,false);
  const c = await startPlayground(phone);
  finishCall(c.execution_id,"Console");
  assert.equal((await execute({execution_id:c.execution_id,action:"account"})).ok,false);
});
