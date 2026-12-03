// Usage: node harness/simulate.js theories/Spirograph.js [--days 14] [--pub 2.5] [--quiet]
// Plays a theory with an "auto-buy everything, publish at ratio X" strategy and
// prints a progression table plus sanity checks.
"use strict";
const { loadTheory, evaluateBindings } = require("./mocks");

const args = process.argv.slice(2);
const file = args[0];
const opt = (name, def) => { const i = args.indexOf("--" + name); return i >= 0 ? Number(args[i + 1]) : def; };
const DAYS = opt("days", 14), PUB_RATIO = opt("pub", 2.5), DT = opt("dt", 0.1);
const quiet = args.includes("--quiet");
const passive = args.includes("--passive"); // never buy the Adaptive Auto-Buyer

const T = loadTheory(file);
const evalIdx = args.indexOf("--eval"); if (evalIdx >= 0) T.run(args[evalIdx + 1]);
const { g, state, theory, registry } = T;
const fn = (n) => g(n);
const problems = [];
const fail = (m) => { if (problems.length < 20) problems.push(m); };

const fmtT = (s) => s < 3600 ? (s / 60).toFixed(1) + "m" : s < 86400 ? (s / 3600).toFixed(2) + "h" : (s / 86400).toFixed(2) + "d";
const lg = (v) => (v > 0 ? Math.log10(v).toFixed(1) : "-inf");
const braces = (s) => { let d = 0; for (const ch of String(s)) { if (ch === "{") d++; if (ch === "}") d--; if (d < 0) return false; } return d === 0; };

const tick = fn("tick"), getTau = fn("getTau");
const all = () => state.upgrades.regular.concat(state.upgrades.singular);
const updateAvailability = () => { const f = fn("updateAvailability"); if (f) f(); };

function buyStuff() {
  const smartU = g("smartUpgrade");
  for (const u of state.upgrades.permanent) if (!(passive && u === smartU) && u.level < u.maxLevel && +u.currency.value >= +u.cost.getCost(u.level)) u.buy(1);
  updateAvailability();
  // milestones: lowest-level-first among available
  for (let guard = 0; guard < 50 && state.milestonesUnused() > 0; guard++) {
    const cands = state.upgrades.milestone.filter((u) => u.isAvailable && u.level < u.maxLevel).sort((a, b) => a.level - b.level || a.id - b.id);
    if (!cands.length) break;
    cands[0].buy(1); updateAvailability();
  }
  // regular: cheapest affordable first (what the auto-buyer + buy-all roughly do)
  for (let guard = 0; guard < 2000; guard++) {
    let best = null, bc = Infinity;
    for (const u of all()) {
      if (!u.isAvailable || u.level >= u.maxLevel || u.isAutoBuyable === false) continue;
      const c = +u.cost.getCost(u.level);
      if (c <= +u.currency.value && c < bc) { best = u; bc = c; }
    }
    if (!best) break;
    best.buy(1); updateAvailability();
  }
}

const events = [];
let lastMilestones = 0, pubs = 0, lastPub = 0, selfPubs = 0;
const origPublish = state.publish;
state.publish = () => { const tp = state.tauPublished, before = theory.publicationMultiplier; const ok = origPublish(); if (ok && inTick) { selfPubs++; events.push([curT, `auto-publish at tau=1e${lg(state.tauPublished)}, mult ${before.toFixed(2)} -> ${theory.publicationMultiplier.toFixed(2)}`]); } return ok; };
let inTick = false, curT = 0;
const bbox = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
const resume = fn("resume"); if (resume) resume();
updateAvailability();

const totalTicks = Math.round(DAYS * 86400 / DT);
const checkpoints = new Set([600, 1800, 3600, 3 * 3600, 6 * 3600, 12 * 3600, 86400, 2 * 86400, 4 * 86400, 7 * 86400, 10 * 86400, 14 * 86400, 21 * 86400, 28 * 86400].map((s) => Math.round(s / DT)));
const rows = [];
const t0 = Date.now();
for (let i = 1; i <= totalTicks; i++) {
  curT = i * DT; inTick = true; tick(DT, 1); inTick = false;
  const tau = +getTau();
  if (!isFinite(tau) || isNaN(tau)) { fail(`tau not finite at ${fmtT(i * DT)}: ${tau}`); break; }
  if (tau > state.tau) state.tau = tau;
  if (state.tau > state.maxTau) state.maxTau = state.tau;

  if (i % 3 === 0 && DT <= 0.1) {
    const p3 = fn("get3DGraphPoint");
    if (p3) {
      const p = p3();
      const c = [p.x, p.y, p.z];
      for (let k = 0; k < 3; k++) { if (!isFinite(c[k])) fail(`graph point NaN at ${fmtT(i * DT)}`); bbox.min[k] = Math.min(bbox.min[k], c[k]); bbox.max[k] = Math.max(bbox.max[k], c[k]); }
      const tr = fn("get3DGraphTranslation"); if (tr) { const q = tr(); if (![q.x, q.y, q.z].every(isFinite)) fail("translation NaN"); }
    }
  }
  if (i % Math.max(1, Math.round(1 / DT)) === 0) {
    buyStuff();
    for (const a of state.achievements.concat(state.story)) if (!a.isUnlocked && a.cond()) { a.isUnlocked = true; events.push([i * DT, (a.title ? "story: " : "achievement: ") + (a.title || a.name)]); }
    const mt = state.milestonesTotal();
    if (mt > lastMilestones) { events.push([i * DT, `milestone ${mt} (tau=1e${lg(state.maxTau)})`]); lastMilestones = mt; }
    const smartPub = !passive && g("smartActive") && g("smartActive")() && g("smartPublish");
    if (!smartPub && theory.isPublicationAvailable && theory.nextPublicationMultiplier / theory.publicationMultiplier >= PUB_RATIO) {
      const before = theory.publicationMultiplier;
      if (state.publish()) { pubs++; lastPub = i * DT; events.push([i * DT, `publish #${pubs} at tau=1e${lg(state.tauPublished)}, mult ${before.toFixed(2)} -> ${theory.publicationMultiplier.toFixed(2)}`]); }
    }
  }
  if (i % Math.round(600 / DT) === 0) {
    for (const n of ["getPrimaryEquation", "getSecondaryEquation", "getTertiaryEquation"]) {
      const f = fn(n); if (!f) continue;
      const s = f(); if (typeof s !== "string") fail(`${n} returned ${typeof s}`); else if (!braces(s)) fail(`${n} unbalanced braces: ${s}`);
      if (/NaN|undefined|Infinity/.test(s)) fail(`${n} contains NaN/undefined: ${s}`);
    }
    const q = fn("getQuaternaryEntries"); if (q) for (const e of q()) if (e.value != null && /NaN|undefined/.test(String(e.value))) fail(`quaternary ${e.name}=${e.value}`);
    for (const u of all().concat(state.upgrades.milestone)) {
      const d = u.getDescription ? u.getDescription(1) : u.description, inf = u.getInfo ? u.getInfo(1) : u.info;
      for (const s of [d, inf]) if (typeof s !== "string" || /NaN|undefined/.test(s) || !braces(s)) fail(`upgrade ${u.kind}#${u.id} text: ${s}`);
    }
    for (const n of ["getEquationOverlay", "getEquationUnderlay"]) {
      const f = fn(n); if (!f) continue;
      if (!state["__" + n]) state["__" + n] = f();
      evaluateBindings(state["__" + n]);
    }
  }
  if (checkpoints.has(i)) rows.push([i * DT, state.maxTau, theory.publicationMultiplier, state.milestonesTotal(), pubs + selfPubs, all().map((u) => u.level).join("/")]);
}
const secs = (Date.now() - t0) / 1000;

// internal state round trip
const gs = fn("getInternalState"), ss = fn("setInternalState");
if (gs && ss) {
  const s1 = gs(); ss(s1); const s2 = gs();
  if (s1 !== s2) fail(`internal state round-trip differs:\n  ${s1}\n  ${s2}`);
  ss(""); ss("garbage 1 2 x"); ss(s1);
}
if (fn("getCompletion")) { const c = +fn("getCompletion")(); if (!(c >= 0 && c <= 100)) fail("completion out of range " + c); }

if (!quiet) for (const [t, e] of events) console.log(fmtT(t).padStart(8), " ", e);
console.log("\n  time     maxTau   pubMult  miles pubs  levels");
for (const r of rows) console.log(fmtT(r[0]).padStart(7), ("1e" + lg(r[1])).padStart(9), r[2].toExponential(2).padStart(9), String(r[3]).padStart(5), String(r[4]).padStart(4), " ", r[5]);
console.log(`\ngraph bbox: [${bbox.min.map((v) => v.toFixed(2))}] .. [${bbox.max.map((v) => v.toFixed(2))}]`);
if (isFinite(bbox.min[0]) && Math.max(...bbox.max.map(Math.abs), ...bbox.min.map(Math.abs)) > 1.5) fail("graph points leave [-1.5,1.5]^3");
console.log(`achievements ${state.achievements.filter((a) => a.isUnlocked).length}/${state.achievements.length}, story ${state.story.filter((a) => a.isUnlocked).length}/${state.story.length}, views ${registry.views.length}, sim ${secs.toFixed(1)}s`);
if (registry.logs.length) console.log("logs:", registry.logs.slice(0, 5));
console.log(problems.length ? "PROBLEMS:\n - " + problems.join("\n - ") : "OK: no problems found");
process.exitCode = problems.length ? 1 : 0;
