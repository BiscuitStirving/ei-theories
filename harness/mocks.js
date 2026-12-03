// Node stand-ins for the Exponential Idle custom-theory runtime.
// Modeled on the typed stubs in conicgames/theory-sdk/api. BigNumber is backed
// by plain JS numbers (valid while values stay below ~1e308), so theory code
// runs unmodified, operators included.
"use strict";
const vm = require("vm");
const fs = require("fs");

// ---------------------------------------------------------------- BigNumber
function patchNumber(NumberCtor) {
  const P = (NumberCtor || Number).prototype;
  if (P.__patched) return;
  Object.defineProperty(P, "__patched", { value: true });
  const origToString = P.toString;
  const fmt = (v, d) => {
    if (!isFinite(v)) return String(v);
    const a = Math.abs(v);
    if (a !== 0 && (a >= 1e6 || a < 1e-3)) return v.toExponential(Math.max(0, d)).replace("e+", "e");
    return v.toFixed(Math.max(0, d));
  };
  // BigNumber.toString(decimals): every Number in the sandbox is a BigNumber stand-in.
  P.toString = function (d) { return fmt(+this, d === undefined ? 2 : d); };
  P.__origToString = origToString;
  const m = {
    pow(e) { return Math.pow(+this, +e); }, log() { return Math.log(+this); },
    log2() { return Math.log2(+this); }, log10() { return Math.log10(+this); },
    exp() { return Math.exp(+this); }, exp10() { return Math.pow(10, +this); },
    sqrt() { return Math.sqrt(+this); }, square() { return (+this) * (+this); },
    min(v) { return Math.min(+this, +v); }, max(v) { return Math.max(+this, +v); },
    abs() { return Math.abs(+this); }, round() { return Math.round(+this); },
    floor() { return Math.floor(+this); }, ceil() { return Math.ceil(+this); },
    cos() { return Math.cos(+this); }, sin() { return Math.sin(+this); },
    toNumber() { return +this; }, clone() { return +this; },
  };
  for (const k in m) Object.defineProperty(P, k, { value: m[k], configurable: true, writable: true });
  Object.defineProperty(P, "sign", { get() { return Math.sign(+this); }, configurable: true });
}

const BigNumber = {
  from: (v) => Number(v),
  ZERO: 0, ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5, SIX: 6, SEVEN: 7, EIGHT: 8, NINE: 9,
  TEN: 10, HUNDRED: 100, THOUSAND: 1000, E: Math.E, PI: Math.PI,
};

// ---------------------------------------------------------------- Costs
class Cost {
  getSum(from, to) { let s = 0; for (let l = from; l < to; l++) s += this.getCost(l); return s; }
  getMax(from, cur) { let n = 0, s = 0; while (n < 100000) { s += this.getCost(from + n); if (s > cur) break; n++; } return n; }
}
class FreeCost extends Cost { getCost() { return 0; } }
class ConstantCost extends Cost { constructor(c) { super(); this.c = +c; } getCost() { return this.c; } }
class LinearCost extends Cost { constructor(i, p) { super(); this.i = +i; this.p = +p; } getCost(l) { return this.p * l + this.i; } }
class ExponentialCost extends Cost {
  constructor(i, p) { super(); this.i = +i; this.p = +p; }
  getCost(l) { return this.i * Math.pow(2, this.p * l); }
}
class FirstFreeCost extends Cost { constructor(c) { super(); this.c = c; } getCost(l) { return l === 0 ? 0 : this.c.getCost(l - 1); } }
class StepwiseCost extends Cost { constructor(c, s) { super(); this.c = c; this.s = s; } getCost(l) { return this.c.getCost(Math.floor(l / this.s)); } }
class CompositeCost extends Cost {
  constructor(n, a, b) { super(); this.n = n; this.a = a; this.b = b; }
  getCost(l) { return l < this.n ? this.a.getCost(l) : this.b.getCost(l - this.n); }
}
class CustomCost extends Cost { constructor(f) { super(); this.f = f; } getCost(l) { return +this.f(l); } }

// ---------------------------------------------------------------- Vector3
class Vector3 {
  constructor(x, y, z) { this.x = x; this.y = y; this.z = z; }
  min(v) { return new Vector3(Math.min(this.x, v.x), Math.min(this.y, v.y), Math.min(this.z, v.z)); }
  max(v) { return new Vector3(Math.max(this.x, v.x), Math.max(this.y, v.y), Math.max(this.z, v.z)); }
  get length() { return Math.hypot(this.x, this.y, this.z); }
  get minComponent() { return Math.min(this.x, this.y, this.z); }
  get maxComponent() { return Math.max(this.x, this.y, this.z); }
  // Theories must not rely on Vector3 operator overloading (Node can't emulate it).
  valueOf() { throw new Error("Vector3 used with an arithmetic operator; use component math"); }
}

// ---------------------------------------------------------------- UI
const enumOf = (names) => Object.fromEntries(names.map((n) => [n, { name: n, toString: () => n }]));
const viewMethods = ["fadeTo", "relScaleTo", "scaleTo", "scaleXTo", "scaleYTo", "relRotateTo", "rotateTo", "rotateXTo", "rotateYTo", "translateTo"];

// Property types the game enforces (it rejects e.g. a number for Box.cornerRadius).
// A function value is always allowed: the game treats it as a binding.
function checkProp(type, key, val, sandboxRef) {
  if (typeof val === "function" || val === undefined) return;
  const S = sandboxRef.s;
  const isColor = (v) => v && typeof v === "object" && (v.__color || "r" in v || "hex" in v || "name" in v);
  const fail = (exp) => { throw new Error(`Invalid type for '${key}' on ${type}. Expected: ${exp}, Actual: ${typeof val === "object" ? (val && val.constructor && val.constructor.name) : typeof val}`); };
  if (key === "cornerRadius") {
    if (type === "Box") { if (!(S && val instanceof S.CornerRadius)) fail("CornerRadius"); }
    else if (typeof val !== "number") fail("number");
  }
  if ((key === "margin" || key === "padding") && !(S && val instanceof S.Thickness)) fail("Thickness");
  if (["color", "backgroundColor", "borderColor", "textColor", "onColor", "thumbColor"].includes(key) && !isColor(val)) fail("Color");
  if (["widthRequest", "heightRequest", "rotation", "rotationX", "rotationY", "translationX", "translationY", "scale", "opacity", "anchorX", "anchorY", "fontSize", "row", "column"].includes(key) && typeof val !== "number") fail("number");
  if (["widthRequest", "heightRequest"].includes(key) && !isFinite(val)) fail("finite number");
}
const sandboxRefGlobal = { s: null };

function makeUI(registry) {
  const create = (type) => (params) => {
    for (const k of Object.keys(params || {})) checkProp(type, k, params[k], sandboxRefGlobal);
    const v = { __type: type, width: 100, height: 100, x: 0, y: 0, opacity: 1, rotation: 0, translationX: 0, translationY: 0, scale: 1, isVisible: true, children: [] };
    Object.assign(v, params || {});
    v.__anims = 0;
    for (const m of viewMethods) v[m] = function (...args) {
      for (const a of args) if (typeof a === "number" && !isFinite(a)) throw new Error(`${type}.${m} got non-finite ${a}`);
      v.__anims++;
      if (m === "translateTo") { v.translationX = args[0]; v.translationY = args[1]; }
      if (m === "rotateTo") v.rotation = args[0];
      if (m === "fadeTo") v.opacity = args[0];
      if (m === "scaleTo") v.scale = args[0];
    };
    if (type === "Popup") { v.show = () => { registry.popups.push(v); }; v.hide = () => {}; }
    registry.views.push(v);
    // later assignments (view.cornerRadius = ...) are checked too
    return new Proxy(v, { set(o, k, val) { if (typeof k === "string" && !k.startsWith("__")) checkProp(type, k, val, sandboxRefGlobal); o[k] = val; return true; } });
  };
  const ui = { screenWidth: 400, screenHeight: 800, screenDensity: 2, realScreenWidth: 800, realScreenHeight: 1600,
    showCustomTheoryAchievements() {}, showCustomTheoryStory() {} };
  for (const t of ["ActivityIndicator", "Box", "Button", "CheckBox", "Entry", "Frame", "Grid", "Image", "Label", "LatexLabel", "Popup", "ProgressBar", "Slider", "ScrollView", "StackLayout", "Switch"])
    ui["create" + t] = create(t);
  return ui;
}

// Evaluates every function-valued property of a view tree, as the game does when binding.
function evaluateBindings(view, seen = new Set()) {
  if (!view || typeof view !== "object" || seen.has(view)) return 0;
  seen.add(view);
  let n = 0;
  for (const k of Object.keys(view)) {
    if (k.startsWith("__") || k.startsWith("on") || viewMethods.includes(k) || k === "show" || k === "hide") continue;
    const val = view[k];
    if (typeof val === "function") { const r = val(); n++; if (typeof r === "number" && !isFinite(r)) throw new Error(`binding ${k} -> ${r}`); }
  }
  for (const c of [].concat(view.children || [], view.content || [])) n += evaluateBindings(c, seen);
  return n;
}

// ---------------------------------------------------------------- Theory
function makeTheory(state) {
  const mkUpgrade = (kind, id, currency, cost) => {
    const u = { kind, id, currency, cost, level: 0, maxLevel: kind === "milestone" ? cost : Infinity, isAvailable: true, isAutoBuyable: true,
      description: "", info: "", getDescription: null, getInfo: null, boughtOrRefunded: null, bought: null, refunded: null };
    if (kind === "milestone") u.cost = null;
    u.buy = (amount) => {
      let n = 0;
      if (amount < 0) amount = 1e6;
      for (let i = 0; i < amount && u.level < u.maxLevel; i++) {
        if (kind === "milestone") { if (state.milestonesUnused() <= 0) break; }
        else { const c = +u.cost.getCost(u.level); if (+u.currency.value < c) break; u.currency.value = +u.currency.value - c; }
        u.level++; n++;
      }
      if (n > 0) { if (u.bought) u.bought(n); if (u.boughtOrRefunded) u.boughtOrRefunded(n); }
      return n;
    };
    u.refund = (amount) => { const n = Math.min(amount, u.level); u.level -= n; if (n && u.boughtOrRefunded) u.boughtOrRefunded(-n); };
    state.upgrades[kind].push(u);
    return u;
  };
  const t = {
    primaryEquationScale: 1, primaryEquationHeight: 40, secondaryEquationScale: 1, secondaryEquationHeight: 30,
    id: 0, name: "test", symbol: "τ", latexSymbol: "\\tau", isUnlocked: true,
    get currencies() { return state.currencies; },
    get upgrades() { return state.upgrades.regular; },
    get permanentUpgrades() { return state.upgrades.permanent; },
    get milestoneUpgrades() { return state.upgrades.milestone; },
    get isPublicationAvailable() { return state.pub && state.pub.level > 0; },
    get isBuyAllAvailable() { return state.buyAll && state.buyAll.level > 0; },
    get isAutoBuyerAvailable() { return state.auto && state.auto.level > 0; },
    get isAutoBuyerActive() { return true; },
    get tau() { return state.tau; },
    get tauPublished() { return state.tauPublished; },
    get publicationMultiplier() { return state.pubMult(state.tauPublished); },
    get nextPublicationMultiplier() { return state.pubMult(state.tau); },
    getPublicationMultiplier: (tau) => state.pubMult(tau),
    get canPublish() { return state.tau > state.tauPublished; },
    get milestonesUnused() { return state.milestonesUnused(); },
    get milestonesTotal() { return state.milestonesTotal(); },
    get nextMilestone() { return Math.pow(10, state.milestoneCost.getCost(state.milestonesTotal())); },
    get achievements() { return state.achievements; },
    get storyChapters() { return state.story; },
    createCurrency(symbol, latex) { const c = { value: 0, symbol: symbol || "ρ", latexSymbol: latex || "\\rho" }; state.currencies.push(c); return c; },
    createUpgrade: (id, c, cost) => mkUpgrade("regular", id, c, cost),
    createSingularUpgrade: (id, c, cost) => mkUpgrade("singular", id, c, cost),
    createPermanentUpgrade: (id, c, cost) => mkUpgrade("permanent", id, c, cost),
    createMilestoneUpgrade: (id, maxLevel) => mkUpgrade("milestone", id, null, maxLevel),
    createPublicationUpgrade(id, c, cost) { const u = mkUpgrade("permanent", id, c, new ConstantCost(cost)); u.maxLevel = 1; state.pub = u; return u; },
    createBuyAllUpgrade(id, c, cost) { const u = mkUpgrade("permanent", id, c, new ConstantCost(cost)); u.maxLevel = 1; state.buyAll = u; return u; },
    createAutoBuyerUpgrade(id, c, cost) { const u = mkUpgrade("permanent", id, c, new ConstantCost(cost)); u.maxLevel = 1; state.auto = u; return u; },
    setMilestoneCost(cost) { state.milestoneCost = cost; },
    invalidatePrimaryEquation() { state.invalidations++; }, invalidateSecondaryEquation() { state.invalidations++; },
    invalidateTertiaryEquation() { state.invalidations++; }, invalidateQuaternaryValues() { state.invalidations++; },
    clearGraph() { state.graphClears++; },
    createAchievementCategory(id, name) { return { id, name }; },
    createAchievement(id, cat, name, desc, cond, progress) { const a = { id, name, description: desc, cond, isUnlocked: false, isSecret: false }; state.achievements.push(a); return a; },
    createSecretAchievement(id, cat, name, desc, hint, cond) { const a = { id, name, description: desc, hint, cond, isUnlocked: false, isSecret: true }; state.achievements.push(a); return a; },
    createStoryChapter(id, title, text, cond) { const s = { id, title, text, cond, isUnlocked: false }; state.story.push(s); return s; },
    publish() { state.publish(); }, reset() {}, tick() {},
  };
  return t;
}

// ---------------------------------------------------------------- Loader
function loadTheory(file, opts = {}) {
  const registry = { views: [], popups: [], logs: [] };
  const state = {
    currencies: [], upgrades: { regular: [], singular: [], permanent: [], milestone: [] },
    achievements: [], story: [], tau: 0, tauPublished: 0, maxTau: 0, invalidations: 0, graphClears: 0,
    milestoneCost: new LinearCost(25, 25),
  };
  const theory = makeTheory(state);
  const sandbox = {
    theory, BigNumber, Vector3, ui: makeUI(registry),
    FreeCost, ConstantCost, LinearCost, ExponentialCost, FirstFreeCost, StepwiseCost, CompositeCost, CustomCost,
    parseBigNumber: (s) => Number(s),
    QuaternaryEntry: function (name, value) { this.name = name; this.value = value; },
    Utils: {
      getMath: (s) => "\\(" + s + "\\)",
      getMathTo: (a, b) => "\\(" + a + "\\rightarrow " + b + "\\)",
      getStepwisePowerSum(level, base, step, offset) {
        const ip = Math.floor(level / step), mp = level - ip * step, d = step / (base - 1);
        return (d + mp) * Math.pow(base, ip) - d + offset;
      },
    },
    Localization: new Proxy({ language: "en", isRTL: false, format: (t, ...a) => t.replace(/\{(\d)\}/g, (_, i) => a.flat()[i]) },
      { get: (o, k) => (k in o ? o[k] : (...args) => `${String(k)}(${args.join(",")})`) }),
    Color: Object.assign(enumOf(["DEFAULT", "TRANSPARENT", "DARK_BACKGROUND", "MEDIUM_BACKGROUND", "LIGHT_BACKGROUND", "BORDER", "TEXT", "TEXT_MEDIUM", "TEXT_DARK", "DEACTIVATED_UPGRADE", "SWITCH_BACKGROUND", "SELECTION_SELECTED", "SELECTION_DESELECTED"]),
      { fromRgb: (r, g, b) => ({ r, g, b, a: 1 }), fromRgba: (r, g, b, a) => ({ r, g, b, a }), fromHex: (h) => { if (!/^#[0-9a-fA-F]{6,8}$/.test(h)) throw new Error("bad hex " + h); return { hex: h }; } }),
    LayoutOptions: enumOf(["START", "CENTER", "END", "FILL", "START_AND_EXPAND", "CENTER_AND_EXPAND", "END_AND_EXPAND", "FILL_AND_EXPAND"]),
    TextAlignment: enumOf(["START", "CENTER", "END"]),
    FontAttributes: enumOf(["NONE", "BOLD", "ITALIC"]),
    StackOrientation: enumOf(["VERTICAL", "HORIZONTAL"]),
    Easing: enumOf(["BOUNCE_IN", "BOUNCE_OUT", "CUBIC_IN", "CUBIC_INOUT", "CUBIC_OUT", "LINEAR", "SIN_IN", "SIN_INOUT", "SIN_OUT", "SPRING_IN", "SPRING_OUT"]),
    TouchType: Object.assign(enumOf(["ENTERED", "EXITED", "MOVED", "PRESSED", "SHORTPRESS_RELEASED", "LONGPRESS", "LONGPRESS_RELEASED", "CANCELLED"])),
    Thickness: function (l, t, r, b) { Object.assign(this, { l, t, r, b }); },
    CornerRadius: function (a, b, c, d) { Object.assign(this, { a, b, c, d }); },
    ImageSource: new Proxy({ fromUri: (u) => ({ uri: u }) }, { get: (o, k) => (k in o ? o[k] : { icon: String(k) }) }),
    Theme: enumOf(["STANDARD", "DARK", "LIGHT"]),
    Sound: { playClick() {} },
    game: { settings: { theme: { name: "DARK" } }, isCalculatingOfflineProgress: false },
    log: (m) => registry.logs.push(String(m)),
    Math, console,
  };
  for (const k of Object.keys(sandbox.TouchType)) sandbox.TouchType[k].isReleased = () => k.endsWith("RELEASED");
  sandboxRefGlobal.s = sandbox;
  const ctx = vm.createContext(sandbox);
  patchNumber(vm.runInContext("Number", ctx));
  const src = fs.readFileSync(file, "utf8");
  vm.runInContext(src, ctx, { filename: file });
  const g = (name) => vm.runInContext(`typeof ${name} === "undefined" ? undefined : ${name}`, ctx);
  state.pubMult = (tau) => { const f = g("getPublicationMultiplier"); return f ? Math.max(1, +f(tau)) : 1; };
  state.milestonesTotal = () => { let n = 0; const tau = Math.max(state.maxTau, 0); while (n < 200 && tau >= Math.pow(10, state.milestoneCost.getCost(n))) n++; return n; };
  state.milestonesUnused = () => state.milestonesTotal() - state.upgrades.milestone.reduce((s, u) => s + u.level, 0);
  state.publish = () => {
    if (!theory.isPublicationAvailable || state.tau <= state.tauPublished) return false;
    const pre = g("prePublish"); if (pre) pre();
    state.tauPublished = state.tau; state.tau = 0;
    for (const c of state.currencies) c.value = 0;
    for (const u of state.upgrades.regular.concat(state.upgrades.singular)) u.level = 0;
    const post = g("postPublish"); if (post) post();
    return true;
  };
  return { ctx, g, state, theory, registry, run: (code) => vm.runInContext(code, ctx) };
}

module.exports = { loadTheory, evaluateBindings, patchNumber };
