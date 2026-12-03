// Usage: node harness/trace.js out.html
// Records each theory's 3D-graph pen path at several milestone states and draws them as SVG panels
// (oblique projection, older points fade like the in-game trail).
"use strict";
const { loadTheory } = require("./mocks");
const fs = require("fs");
const scenes = [
  ["Spirograph", [["start", ""], ["5-petal gear, pen out", "gearMs.level=1; pen.level=6; updateGearShape();"], ["9 petals, 3D", "gearMs.level=3; depthMs.level=1; pen.level=10; updateAvailability();"]], 420],
  ["FourierEpicycles", [["heart, n=3", "harm.level=2;"], ["heart, n=12", "harm.level=11;"], ["cat, n=30", "shapeMs.level=2; shapeIndex=2; harm.level=29;"], ["star, n=9 (Gibbs)", "shapeMs.level=3; shapeIndex=3; harm.level=8;"], ["pi, n=60", "shapeMs.level=4; shapeIndex=4; harm.level=59;"]], 245],
  ["AttractorZoo", [0, 1, 2, 3, 4, 5].map((i) => [null, `specimenMs.level=5; switchTo(${i}); spinOn=false;`]), 1500],
  ["DoublePendulum", [["90°", ""], ["150°", "angleMs.level=2; release();"], ["179°", "angleMs.level=4; release();"]], 900],
];
const panels = [];
for (const [name, states, n] of scenes) {
  for (const [label, code] of states) {
    const T = loadTheory(`theories/${name}.js`);
    T.run(code);
    const lbl = label || T.run("zooName(current)");
    for (let i = 0; i < 200; i++) T.g("tick")(0.1, 1); // warm-up
    const pts = [];
    for (let i = 0; i < n; i++) { T.g("tick")(0.1, 1); const p = T.g("get3DGraphPoint")(); pts.push([p.x, p.y, p.z]); }
    panels.push([name.replace(/([a-z])([A-Z])/g, "$1 $2"), lbl, pts]);
  }
}
const W = 220;
const proj = (p) => [W / 2 + (p[0] + 0.35 * p[2]) * W * 0.4, W / 2 - (p[1] + 0.2 * p[2]) * W * 0.4];
let html = `<!doctype html><meta charset="utf-8"><style>body{background:#111;color:#ddd;font:13px system-ui;margin:12px}
.g{display:flex;flex-wrap:wrap;gap:10px}.p{background:#1b1b1f;border-radius:8px;padding:6px}.p div{text-align:center}</style><div class="g">`;
for (const [name, label, pts] of panels) {
  let segs = "";
  for (let i = 1; i < pts.length; i++) {
    const a = proj(pts[i - 1]), b = proj(pts[i]);
    const o = (0.15 + 0.85 * i / pts.length).toFixed(2);
    segs += `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="#7ec8ff" stroke-opacity="${o}" stroke-width="1.2"/>`;
  }
  html += `<div class="p"><svg width="${W}" height="${W}">${segs}</svg><div><b>${name}</b><br>${label}</div></div>`;
}
fs.writeFileSync(process.argv[2] || "trace.html", html + "</div>");
console.log("panels:", panels.length);
