// Usage: node harness/parse.js theories/*.js
// Parses each theory as a classic script with Esprima (tolerant=false), the parser
// family the official SDK uses, and rejects syntax Jint is known to choke on.
"use strict";
const esprima = require("esprima");
const fs = require("fs");
let bad = 0;
for (const f of process.argv.slice(2)) {
  const src = fs.readFileSync(f, "utf8");
  try {
    esprima.parseScript(src, { tolerant: false });
    const banned = [[/\?\./, "optional chaining"], [/^\s*import\s/m, "import statement"], [/\*\*/, "exponent operator"]];
    const hits = banned.filter(([re]) => re.test(src.replace(/\/\/.*$/gm, "").replace(/"(?:\\.|[^"\\])*"/g, '""')));
    if (hits.length) { bad++; console.log(`FAIL ${f}: uses ${hits.map((h) => h[1]).join(", ")}`); }
    else console.log(`ok   ${f}`);
  } catch (e) { bad++; console.log(`FAIL ${f}: ${e.message}`); }
}
process.exitCode = bad ? 1 : 0;
