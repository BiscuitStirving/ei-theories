# ei-theories

Four animated custom theories for **Exponential Idle**, built against the official
[Theory SDK](https://github.com/conicgames/theory-sdk) API.

![Pen paths of all four theories](docs/preview.png)

| Theory | What you watch | Income |
|---|---|---|
| **Spirograph** | A gear rolls inside a ring. Milestones swap gears (3 → 11 petals) and finally lift the flower into a 3D bowl. A live gear diagram spins in the corner. | Length of the weighted pen velocity, √c₃·A + √c₄·B, times the petal count |
| **Fourier Epicycles** | A chain of spinning circles draws a heart, a lemniscate, a cat, a star and π. Every "add a circle" purchase visibly sharpens the drawing. | ρ̇ ∝ q, where q̇ ∝ c₃·A and A = 1/(error + 0.05) |
| **Strange Attractor Zoo** | Aizawa, Thomas, Halvorsen, Dadras, Sprott and Chen–Lee, with a slowly spinning camera. Switch specimens with the stage arrows. | Speed through the attractor, √(c₃ẋ² + c₄ẏ² + c₅ż²), normalised per attractor |
| **Double Pendulum** | A chaotic pendulum swings in the corner and its tip traces a ribbon. Tap it to re-release. | √(c₃ω₁² + c₄ω₂²) × (1 + flips)^0.2+ |

Every theory has:
- a ⚙ settings icon on the equation, with drawing speed (cosmetic) and a show/hide toggle for the diagram
- the Adaptive Auto-Buyer (see below)
- 9–10 achievements
- 6–7 story chapters, each one a 5-7-5 haiku plus a meme

## Load them on your phone

Custom theories unlock after the last chapter of the main game. In the game's custom-theory screen, add a theory
from a URL and paste one of these links. The exact button label may differ between game versions; it's the
option that asks for a link to a `.js` file.

```
https://raw.githubusercontent.com/BiscuitStirving/ei-theories/theories-v1/theories/Spirograph.js
https://raw.githubusercontent.com/BiscuitStirving/ei-theories/theories-v1/theories/FourierEpicycles.js
https://raw.githubusercontent.com/BiscuitStirving/ei-theories/theories-v1/theories/AttractorZoo.js
https://raw.githubusercontent.com/BiscuitStirving/ei-theories/theories-v1/theories/DoublePendulum.js
```

Alternatively, use the desktop Theory SDK's live link: point it at a file in `theories/`, then connect from the game.
Runtime errors show up in the SDK log, which is the best way to report a problem.

## Adaptive Auto-Buyer (permanent upgrade, 1e25)

It plays the "active" strategy for you. Toggle it, and auto-publish, in the ⚙ popup.

1. **Payback buying.** Each theory reports the income gain of one more level of each upgrade. The buyer
   purchases an upgrade only if `cost / (income × (gain − 1))` is under a horizon of `k ×` (time since the last
   publication). Near a publication nothing pays back in time, so it stops buying. That's "coasting".
2. **Marginal-value publishing.** It publishes once the instantaneous growth rate of the publication
   multiplier (measured on ρ) falls below `s ×` its average since the last publication. This is the
   optimal-foraging rule.
3. **Learning.** `k ∈ {0.05, 0.15, 0.4, 1, 2.5}` and `s ∈ {¼, ½, 1}` are each picked by an ε-greedy bandit.
   Each publication is one episode, scored by log₁₀ τ gained per hour relative to a running baseline.
   Exploration decays as episodes accumulate.

Measured in the harness: τ after 21 simulated days, one run each, the same "buy all, publish at ×2.5"
player until the buyer is affordable.

| Theory | Passive auto-buyer | Adaptive Auto-Buyer |
|---|---|---|
| Spirograph | 1e104.5 | 1e105.1 |
| Fourier Epicycles | 1e53.9 | 1e55.9 |
| Attractor Zoo | 1e86.6 | 1e87.6 |
| Double Pendulum | 1e152.4 | 1e157.2 |

In a Spirograph ablation, fixed horizons ranged from 1e93.4 (k = 0.05) to 1e107.3 (k = 0.4), and the bandit
landed near the best fixed value. A real limit: in a slow theory there are only ~30 publications in three
weeks, too few for the bandit to tell close arms apart. Most of the gain comes from rules 1 and 2.

## The hidden word

In Fourier Epicycles, once you own 42 circles, a bonus stage appears after your last shape. There the
circles spell **SAHARA**, readable at n = 42 (Don't Panic) and crisp by n = 52. The stage is cosmetic: income keeps using your
best shape. To spell something else, change `var WORD = "SAHARA";` in `src/FourierEpicycles.js`; the letters
A E H I L O R S T U W Y are defined; longer words need more circles to read cleanly. Then run `node build.js`.

![SAHARA at n = 25, 42, 64](docs/word-sahara.png)

## Development

```
src/                 theory sources; src/shared/smart.js is inlined into each one
build.js             node build.js -> theories/*.js (single self-contained files the game loads)
harness/
  mocks.js           Node stand-ins for the game API (BigNumber backed by doubles)
  parse.js           node harness/parse.js theories/*.js   (Esprima, tolerant=false)
  simulate.js        node harness/simulate.js theories/X.js --days 21 --dt 1 [--passive] [--eval "code"]
  trace.js           node harness/trace.js out.html         (pen paths as SVG)
```

`cd harness && npm install` installs Esprima. The simulator checks for NaN/∞, LaTeX brace balance,
graph points inside [-1.5, 1.5]³, state save/load round-trips, and evaluates every UI binding.

### What the harness cannot check (needs a real phone)

- The game runs Jint with operator overloading on BigNumber. The mocks use plain doubles, so any
  behaviour that differs in BigNumber arithmetic only shows up in-game.
- How smooth the overlay animations are: per-tick `translateTo` / `rotateTo` tweens on the gear, epicycle and
  pendulum views, and their frame-rate cost. Each theory has a toggle to hide them.
- Whether calling `theory.publish()` from inside `tick` behaves in-game. It's in the API, but untested here.
- The exact in-game layout of the corner diagrams over the equation area.
