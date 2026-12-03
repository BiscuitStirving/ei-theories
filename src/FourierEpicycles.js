var id = "ei_theories_fourier_epicycles";
var name = "Fourier Epicycles";
var description =
    "Any closed drawing is a sum of spinning circles.\n\n" +
    "Each shape is broken into its Fourier series. The pen sits at the tip of a chain of n circles, " +
    "the biggest first. With few circles the drawing is a blob; buy harmonics and it sharpens into a heart, a star, a cat...\n\n" +
    "Accuracy A = 1/(error + 0.05) feeds q, and q feeds ρ. Harder shapes (corners!) converge slowly but pay more.\n" +
    "Use the stage arrows to switch between unlocked shapes. Tap the gear icon for drawing settings.";
var authors = "ei-theories";
var version = 1;

// ------------------------------------------------------------------ state
var currency;
var c1, c2, c3, harm;
var shapeMs, accExp, c3Exp, qExp;
var q = BigNumber.ZERO;
var u = 0;                 // position along the drawing, in [0, 1)
var shapeIndex = 0;
var loopsDrawn = 0;
var animSpeed = 1;
var showMechanism = true;
var quaternaryEntries = [];
var smartIncome = BigNumber.ZERO;
var qDelay = 0.5;
var milestoneExponents = [10, 18, 25, 31, 36, 40, 44, 47, 50, 53, 56];

// ------------------------------------------------------------------ shapes and their spectra
var N = 256;
var WORD = "SAHARA";       // the word spelled out at exactly n = WORD_N circles
var WORD_N = 42;
var WORD_INDEX = 5;     // spectra[5] is the word
var wordMode = false;
var shapeNames = ["Heart", "Lemniscate", "Cat", "Star", "\\pi"];
var shapeBonus = [1, 2, 5, 12, 30];

var rawShape = (i) => {
    let pts = [];
    if (i == 0) {
        for (let k = 0; k < 64; ++k) {
            let s = 2 * Math.PI * k / 64, sn = Math.sin(s);
            pts.push([16 * sn * sn * sn, 13 * Math.cos(s) - 5 * Math.cos(2 * s) - 2 * Math.cos(3 * s) - Math.cos(4 * s)]);
        }
    } else if (i == 1) {
        for (let k = 0; k < 64; ++k) {
            let s = 2 * Math.PI * k / 64, d = 1 + Math.sin(s) * Math.sin(s);
            pts.push([Math.cos(s) / d, Math.sin(s) * Math.cos(s) / d]);
        }
    } else if (i == 2) {
        pts = [[-0.9, -0.3], [-1, 0.4], [-0.8, 1.0], [-0.4, 0.55], [0.4, 0.55], [0.8, 1.0], [1, 0.4], [0.9, -0.3], [0.5, -0.75], [0, -0.85], [-0.5, -0.75]];
    } else if (i == 3) {
        for (let k = 0; k < 10; ++k) {
            let a = Math.PI / 2 + k * Math.PI / 5, r = k % 2 == 0 ? 1 : 0.4;
            pts.push([r * Math.cos(a), r * Math.sin(a)]);
        }
    } else if (i == WORD_INDEX) {
        pts = wordPath(WORD);
    } else {
        pts = [[-1, 0.55], [-0.85, 0.75], [1, 0.75], [1, 0.6], [0.45, 0.6], [0.45, -0.55], [0.6, -0.7], [0.75, -0.6], [0.55, -0.85],
               [0.3, -0.7], [0.3, 0.6], [-0.3, 0.6], [-0.45, -0.85], [-0.6, -0.85], [-0.45, 0.6], [-0.8, 0.6]];
    }
    return pts;
}

// block letters as single strokes: [anchor x, path]. Each path starts and ends at (anchor, 0) on the baseline;
// letters hang from short posts on an underline, which carries the pen from letter to letter.
var letterStrokes = {
    "T": [0.3, [[0.3, 0], [0.3, 1], [-0.1, 1], [0.7, 1], [0.3, 1], [0.3, 0]]],
    "A": [0, [[0, 0], [0.3, 1], [0.6, 0], [0.45, 0.5], [0.15, 0.5], [0, 0]]],
    "U": [0.3, [[0.3, 0], [0.15, 0], [0, 0.15], [0, 1], [0, 0.15], [0.15, 0], [0.45, 0], [0.6, 0.15], [0.6, 1], [0.6, 0.15], [0.45, 0], [0.3, 0]]],
    "H": [0, [[0, 0], [0, 1], [0, 0.5], [0.6, 0.5], [0.6, 1], [0.6, 0], [0.6, 0.5], [0, 0.5], [0, 0]]],
    "I": [0.3, [[0.3, 0], [0, 0], [0.6, 0], [0.3, 0], [0.3, 1], [0, 1], [0.6, 1], [0.3, 1], [0.3, 0]]],
    "E": [0, [[0, 0], [0.6, 0], [0, 0], [0, 0.5], [0.45, 0.5], [0, 0.5], [0, 1], [0.6, 1], [0, 1], [0, 0]]],
    "L": [0, [[0, 0], [0, 1], [0, 0], [0.6, 0], [0, 0]]],
    "O": [0.3, [[0.3, 0], [0.6, 0], [0.6, 1], [0, 1], [0, 0], [0.3, 0]]],
    "Y": [0.3, [[0.3, 0], [0.3, 0.5], [0, 1], [0.3, 0.5], [0.6, 1], [0.3, 0.5], [0.3, 0]]],
    "W": [0, [[0, 0], [0, 1], [0, 0], [0.3, 0.5], [0.6, 0], [0.6, 1], [0.6, 0], [0.3, 0.5], [0, 0]]],
    "S": [0, [[0, 0], [0.6, 0], [0.6, 0.5], [0, 0.5], [0, 1], [0.6, 1], [0, 1], [0, 0.5], [0.6, 0.5], [0.6, 0], [0, 0]]],
    "R": [0, [[0, 0], [0, 1], [0.5, 1], [0.6, 0.85], [0.6, 0.65], [0.5, 0.5], [0, 0.5], [0.6, 0], [0, 0.5], [0, 0]]]
};
// a word as one closed path; the path closes by running back along the underline
var wordPath = (w) => {
    let pts = [], x = 0;
    for (let i = 0; i < w.length; ++i) {
        let L = letterStrokes[w[i]] || letterStrokes["O"];
        let a = L[0], st = L[1];
        pts.push([x + a, -0.3]);
        for (let k = 0; k < st.length; ++k) pts.push([x + st[k][0], st[k][1]]);
        pts.push([x + a, -0.3]);
        x += 0.9;
    }
    return pts;
}

// resample a closed polyline to N points equally spaced by arc length, centred and scaled into [-1, 1]
var resample = (pts) => {
    let m = pts.length, lens = [], total = 0;
    for (let k = 0; k < m; ++k) {
        let a = pts[k], b = pts[(k + 1) % m];
        let l = Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1]));
        lens.push(l); total += l;
    }
    let out = [], seg = 0, acc = 0;
    for (let k = 0; k < N; ++k) {
        let target = total * k / N;
        while (acc + lens[seg] < target && seg < m - 1) { acc += lens[seg]; seg += 1; }
        let f = lens[seg] > 0 ? (target - acc) / lens[seg] : 0;
        let a = pts[seg], b = pts[(seg + 1) % m];
        out.push([a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])]);
    }
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (let k = 0; k < N; ++k) { minX = Math.min(minX, out[k][0]); maxX = Math.max(maxX, out[k][0]); minY = Math.min(minY, out[k][1]); maxY = Math.max(maxY, out[k][1]); }
    let cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, sc = 2 / Math.max(maxX - minX, maxY - minY);
    for (let k = 0; k < N; ++k) out[k] = [(out[k][0] - cx) * sc, (out[k][1] - cy) * sc];
    return out;
}

// terms: [frequency, re, im, amplitude] sorted by amplitude (DC term first)
var spectra = [];
var tailEnergy = [];   // tailEnergy[s][n] = relative L2 error using the first n terms
var buildSpectra = () => {
    let cosT = [], sinT = [];
    for (let j = 0; j < N; ++j) { cosT.push(Math.cos(2 * Math.PI * j / N)); sinT.push(Math.sin(2 * Math.PI * j / N)); }
    for (let s = 0; s <= WORD_INDEX; ++s) {
        let pts = resample(rawShape(s));
        let terms = [];
        for (let k = -N / 2; k < N / 2; ++k) {
            let re = 0, im = 0;
            for (let j = 0; j < N; ++j) {
                let idx = ((-k * j) % N + N) % N;   // angle -2*pi*k*j/N from the table
                let c = cosT[idx], sn = sinT[idx];
                re += pts[j][0] * c - pts[j][1] * sn;
                im += pts[j][0] * sn + pts[j][1] * c;
            }
            re /= N; im /= N;
            terms.push([k, re, im, Math.sqrt(re * re + im * im)]);
        }
        let dc = terms.filter((t) => t[0] == 0);
        let rest = terms.filter((t) => t[0] != 0).sort((a, b) => b[3] - a[3]);
        let sorted = dc.concat(rest);
        let energy = 0;
        for (let k = 1; k < sorted.length; ++k) energy += sorted[k][3] * sorted[k][3];
        let tails = [], tail = energy;
        tails.push(1);
        for (let k = 1; k < sorted.length; ++k) { tail -= sorted[k][3] * sorted[k][3]; tails.push(Math.sqrt(Math.max(0, tail) / energy)); }
        spectra.push(sorted);
        tailEnergy.push(tails);
    }
}
buildSpectra();

var getN = (level) => 1 + level;                       // number of circles
var getErr = (level) => tailEnergy[shapeIndex][Math.min(getN(level), N - 1)];
var getA = (level) => 1 / (getErr(level) + 0.05);
var getAExp = () => 1 + 0.1 * accExp.level;
var getC1 = (level) => Utils.getStepwisePowerSum(level, 2, 10, 0);
var getC2 = (level) => BigNumber.TWO.pow(level);
var getC3 = (level) => BigNumber.TWO.pow(level);
var getC3Exp = () => 1 + 0.05 * c3Exp.level;
var getQExp = () => 1 + 0.1 * qExp.level;

var drawIndex = () => wordMode ? WORD_INDEX : shapeIndex;
var drawN = () => wordMode ? WORD_N : getN(harm.level);
var wordUnlocked = () => getN(harm.level) >= WORD_N;

// pen position from the first n terms at parameter u
var penAt = (uu, n) => {
    let terms = spectra[drawIndex()], x = 0, y = 0;
    let m = Math.min(n + 1, terms.length);
    for (let k = 0; k < m; ++k) {
        let a = 2 * Math.PI * terms[k][0] * uu, c = Math.cos(a), s = Math.sin(a);
        x += terms[k][1] * c - terms[k][2] * s;
        y += terms[k][1] * s + terms[k][2] * c;
    }
    return [x, y];
}

var init = () => {
    currency = theory.createCurrency();

    {
        let getDesc = (level) => "c_1=" + getC1(level).toString(0);
        c1 = theory.createUpgrade(0, currency, new FirstFreeCost(new ExponentialCost(10, Math.log2(2))));
        c1.getDescription = (_) => Utils.getMath(getDesc(c1.level));
        c1.getInfo = (amount) => Utils.getMathTo(getDesc(c1.level), getDesc(c1.level + amount));
    }
    {
        let getDesc = (level) => "c_2=2^{" + level + "}";
        let getInfo = (level) => "c_2=" + getC2(level).toString(0);
        c2 = theory.createUpgrade(1, currency, new ExponentialCost(20, Math.log2(64)));
        c2.getDescription = (_) => Utils.getMath(getDesc(c2.level));
        c2.getInfo = (amount) => Utils.getMathTo(getInfo(c2.level), getInfo(c2.level + amount));
    }
    {
        let getDesc = (level) => "c_3=2^{" + level + "}";
        let getInfo = (level) => "c_3=" + getC3(level).toString(0);
        c3 = theory.createUpgrade(2, currency, new ExponentialCost(50, Math.log2(16)));
        c3.getDescription = (_) => Utils.getMath(getDesc(c3.level));
        c3.getInfo = (amount) => Utils.getMathTo(getInfo(c3.level), getInfo(c3.level + amount));
    }
    {
        let getDesc = (level) => "n=" + getN(level);
        harm = theory.createUpgrade(3, currency, new ExponentialCost(30, Math.log2(30)));
        harm.maxLevel = 63;
        harm.getDescription = (_) => "Add a circle: " + Utils.getMath(getDesc(harm.level));
        harm.getInfo = (amount) => Utils.getMathTo(getDesc(harm.level) + ",\\;A=" + getA(harm.level).toFixed(2), getDesc(harm.level + amount) + ",\\;A=" + getA(harm.level + amount).toFixed(2));
        harm.boughtOrRefunded = (_) => { theory.invalidateSecondaryEquation(); theory.clearGraph(); updateCircleShapes(); };
    }

    theory.createPublicationUpgrade(0, currency, 1e6);
    theory.createBuyAllUpgrade(1, currency, 1e12);
    theory.createAutoBuyerUpgrade(2, currency, 1e20);
    createSmartUpgrade(3, 1e25);

    theory.setMilestoneCost(new CustomCost((level) => BigNumber.from(milestoneExponents[Math.min(level, milestoneExponents.length - 1)] + 1000 * Math.max(0, level - milestoneExponents.length + 1))));

    {
        shapeMs = theory.createMilestoneUpgrade(0, shapeNames.length - 1);
        shapeMs.getDescription = (_) => "Unlock the " + shapeNames[Math.min(shapeMs.level + 1, shapeNames.length - 1)].replace("\\pi", "π") + " (shape bonus " + Utils.getMath("\\times" + shapeBonus[Math.min(shapeMs.level + 1, shapeNames.length - 1)]) + ")";
        shapeMs.getInfo = shapeMs.getDescription;
        shapeMs.boughtOrRefunded = (_) => { shapeIndex = shapeMs.level; onShapeChanged(); };
    }
    {
        accExp = theory.createMilestoneUpgrade(1, 3);
        accExp.description = Localization.getUpgradeIncCustomExpDesc("A", "0.1");
        accExp.info = Localization.getUpgradeIncCustomExpInfo("A", "0.1");
        accExp.boughtOrRefunded = (_) => theory.invalidatePrimaryEquation();
    }
    {
        c3Exp = theory.createMilestoneUpgrade(2, 3);
        c3Exp.description = Localization.getUpgradeIncCustomExpDesc("c_3", "0.05");
        c3Exp.info = Localization.getUpgradeIncCustomExpInfo("c_3", "0.05");
        c3Exp.boughtOrRefunded = (_) => theory.invalidatePrimaryEquation();
    }
    {
        qExp = theory.createMilestoneUpgrade(3, 1);
        qExp.description = Localization.getUpgradeIncCustomExpDesc("q", "0.1");
        qExp.info = Localization.getUpgradeIncCustomExpInfo("q", "0.1");
        qExp.boughtOrRefunded = (_) => theory.invalidatePrimaryEquation();
    }

    let cat = theory.createAchievementCategory(0, "Drawings");
    let cat2 = theory.createAchievementCategory(1, "Progress");
    theory.createAchievement(0, cat, "Blob", "Draw anything at all.", () => loopsDrawn >= 1);
    theory.createAchievement(1, cat, "Recognisable", "Get the error below 10%.", () => getErr(harm.level) < 0.1);
    theory.createAchievement(2, cat, "Pixel Perfect", "Get the error below 1%.", () => getErr(harm.level) < 0.01);
    theory.createAchievement(3, cat, "Here Kitty", "Unlock the Cat.", () => shapeMs.level >= 2);
    theory.createAchievement(4, cat, "Sharp Corners", "Unlock π.", () => shapeMs.level >= 4);
    theory.createAchievement(5, cat2, "Harmonic", "Reach 1e25 τ.", () => theory.tau > BigNumber.from(1e25));
    theory.createAchievement(6, cat2, "Spectral", "Reach 1e100 τ.", () => theory.tau > BigNumber.from(1e100));
    theory.createAchievement(7, cat2, "Fourier's Heir", "Reach 1e150 τ.", () => theory.tau > BigNumber.from(1e150));
    theory.createSecretAchievement(9, cat, "Don't Panic", "Watch " + WORD_N + " circles spell a word.", "What is six times seven?", () => wordSeen);
    theory.createSecretAchievement(8, cat, "Gibbs", "Draw the star with exactly 9 circles.", "Overshoot at the corners...", () => shapeIndex == 3 && getN(harm.level) == 9);

    // story chapters: each one is a haiku (5-7-5) plus a meme
    let story = (id, title, haiku, meme, cond) => theory.createStoryChapter(id, title, haiku.join("\n") + "\n\n" + meme, cond);
    story(0, "Circles All the Way Down",
        ["One circle spinning", "it draws a lonely round blob", "each heart begins here"],
        "Fourier, 1807: everything is circles.\nThe examiners: *visible confusion*",
        () => true);
    story(1, "It Looks Like Something",
        ["Add one more circle", "the blob blushes, finds its shape", "oh, it was a heart"],
        "Is this a heart?\n(It is. It really is.)",
        () => getErr(harm.level) < 0.1);
    story(2, "Here Kitty",
        ["Two pointy ears drawn", "by circles chasing circles", "i can has more? yes"],
        "Somewhere a keyboard cat\nplays a little song for you.",
        () => shapeMs.level >= 2);
    story(3, "Corners",
        ["The star overshoots", "nine percent, every corner", "this is fine. It shines."],
        "The Gibbs phenomenon:\nadd circles forever, still a 9% spike.\nThis is fine. Stars are supposed to sparkle.",
        () => shapeMs.level >= 3);
    story(4, "Pi Day",
        ["Even pi gives in", "to enough spinning circles", "galaxy brain: pi"],
        "Drawing pi with circles,\nwhich are made of pi.\nBig brain time.",
        () => shapeMs.level >= 4);
    story(5, "Perfect Picture",
        ["Never gonna stop", "never gonna let you down", "circles spin for you"],
        "You just got Fourier-rolled.\nThe drawing is done, and it is beautiful.",
        () => accExp.level >= 3);
    story(6, "Forty-Two",
        ["Forty-two circles", "spinning in a careful dance", "they spell Sahara"],
        "The answer to life, the universe and everything\nwas never a number. It was a drawing.\nDon't panic. (Use the stage arrows.)",
        () => wordUnlocked());
}

var onShapeChanged = () => {
    theory.invalidatePrimaryEquation();
    theory.invalidateSecondaryEquation();
    theory.clearGraph();
    updateCircleShapes();
}

// stages: the unlocked shapes, then (once you own 42 circles) the word. The word is cosmetic:
// income keeps using your best unlocked shape while it is on screen.
var canGoToPreviousStage = () => wordMode || shapeIndex > 0;
var canGoToNextStage = () => !wordMode && (shapeIndex < shapeMs.level || wordUnlocked());
var goToPreviousStage = () => {
    if (wordMode) wordMode = false; else shapeIndex = Math.max(0, shapeIndex - 1);
    onShapeChanged();
}
var goToNextStage = () => {
    if (shapeIndex < shapeMs.level) shapeIndex += 1;
    else if (wordUnlocked()) { wordMode = true; wordSeen = true; }
    onShapeChanged();
}
var wordSeen = false;

// ------------------------------------------------------------------ tick
var tick = (elapsedTime, multiplier) => {
    if (wordMode && !wordUnlocked()) { wordMode = false; onShapeChanged(); }   // e.g. after a publication resets the circles
    u += animSpeed / 240;
    if (u >= 1) { u -= 1; loopsDrawn += 1; }

    if (c1.level > 0) {
        let dt = BigNumber.from(elapsedTime * multiplier);
        let bonus = theory.publicationMultiplier;
        let qdot = getC3(c3.level).pow(getC3Exp()) * BigNumber.from(Math.pow(getA(harm.level), getAExp()));
        q += dt * qdot;
        let income = bonus * getC1(c1.level) * getC2(c2.level) * BigNumber.from(shapeBonus[wordMode ? shapeMs.level : shapeIndex]) * q.pow(getQExp()) / BigNumber.TEN;
        currency.value += dt * income;
        smartIncome = income;
    }
    let wantPublish = smartTick(elapsedTime * multiplier);
    updateMechanism(elapsedTime);
    theory.invalidateTertiaryEquation();
    if (wantPublish) theory.publish();
}

var smartTargets = () => {
    let a0 = Math.pow(getA(harm.level), getAExp());
    let a1 = Math.pow(getA(Math.min(harm.level + 1, harm.maxLevel)), getAExp());
    // c3 and A raise q-dot, so their payoff arrives gradually as q accumulates: count half of it
    let delayed = (g) => 1 + qDelay * (g - 1);
    let g1 = c1.level == 0 ? 2 : (getC1(c1.level + 1) / getC1(c1.level)).toNumber();
    return [
        [c1, g1],
        [c2, 2],
        [c3, delayed(Math.pow(2, getC3Exp()))],
        [harm, delayed(a1 / a0)]
    ];
}

// ------------------------------------------------------------------ graph & equations
var get3DGraphPoint = () => {
    let p = penAt(u, drawN());
    return new Vector3(0.9 * p[0], 0.9 * p[1], 0);
}

var getPrimaryEquation = () => {
    theory.primaryEquationHeight = 55;
    let r = "\\dot{\\rho}=\\frac{c_1c_2 b_s}{10}q";
    if (qExp.level > 0) r += "^{" + getQExp().toFixed(2) + "}";
    r += "\\\\\\dot{q}=c_3";
    if (c3Exp.level > 0) r += "^{" + getC3Exp().toFixed(2) + "}";
    r += "A";
    if (accExp.level > 0) r += "^{" + getAExp().toFixed(1) + "}";
    r += ",\\;A=\\frac{1}{\\varepsilon_n+0.05}";
    return r;
}

var getSecondaryEquation = () => {
    theory.secondaryEquationHeight = 45;
    if (wordMode)
        return "z(u)=\\sum_{k\\in K_{" + WORD_N + "}}c_k e^{2\\pi i k u}\\\\\\text{" + WORD + " (cosmetic), }b_s=" + shapeBonus[shapeMs.level] + ",\\;" + theory.latexSymbol + "=\\max\\rho";
    return "z(u)=\\sum_{k\\in K_n}c_k e^{2\\pi i k u}\\\\" +
        "\\text{" + shapeNames[shapeIndex].replace("\\pi", "") + "}" + (shapeIndex == 4 ? "\\pi" : "") +
        ",\\;b_s=" + shapeBonus[shapeIndex] + ",\\;n=" + getN(harm.level) + ",\\;" + theory.latexSymbol + "=\\max\\rho";
}

var getTertiaryEquation = () => "\\varepsilon_n=" + (100 * getErr(harm.level)).toFixed(2) + "\\%,\\;A=" + getA(harm.level).toFixed(2) + ",\\;q=" + q.toString(2);

var getQuaternaryEntries = () => {
    if (quaternaryEntries.length == 0) {
        quaternaryEntries.push(new QuaternaryEntry("n", null));
        quaternaryEntries.push(new QuaternaryEntry("\\varepsilon", null));
        quaternaryEntries.push(new QuaternaryEntry("u", null));
    }
    quaternaryEntries[0].value = getN(harm.level).toString();
    quaternaryEntries[1].value = (100 * getErr(harm.level)).toFixed(1) + "\\%";
    quaternaryEntries[2].value = u.toFixed(2);
    return quaternaryEntries;
}

// ------------------------------------------------------------------ epicycle overlay (first few circles)
var SHOWN = 5;
var viewSize = Math.max(80, Math.min(120, Math.round(ui.screenWidth * 0.26)));
var penColor = Color.fromHex("#4fc3f7");
var circleViews = [];
for (let k = 0; k < SHOWN; ++k)
    circleViews.push(ui.createFrame({
        widthRequest: 4, heightRequest: 4, cornerRadius: 2, padding: new Thickness(0), hasShadow: false,
        borderColor: k == 0 ? Color.TEXT : Color.TEXT_MEDIUM, backgroundColor: Color.TRANSPARENT,
        horizontalOptions: LayoutOptions.START, verticalOptions: LayoutOptions.START
    }));
// round dots are Frames: Box.cornerRadius needs a CornerRadius object, Frame.cornerRadius takes a number
var penView = ui.createFrame({
    widthRequest: 6, heightRequest: 6, cornerRadius: 6 / 2, padding: new Thickness(0), hasShadow: false,
    backgroundColor: penColor, borderColor: penColor,
    horizontalOptions: LayoutOptions.START, verticalOptions: LayoutOptions.START
});

var updateCircleShapes = () => {
    let terms = spectra[drawIndex()];
    for (let k = 0; k < SHOWN; ++k) {
        let visible = k < drawN();
        let r = terms[k + 1][3] * viewSize * 0.45;
        let d = Math.max(2, 2 * r);
        circleViews[k].widthRequest = d;
        circleViews[k].heightRequest = d;
        circleViews[k].cornerRadius = d / 2;
        circleViews[k].isVisible = visible;
    }
}

var updateMechanism = (elapsedTime) => {
    if (!showMechanism) return;
    let ms = Math.max(16, Math.min(250, elapsedTime * 1000));
    let terms = spectra[drawIndex()];
    let half = viewSize / 2, sc = viewSize * 0.45;
    let x = terms[0][1], y = terms[0][2];
    for (let k = 0; k < SHOWN; ++k) {
        let t = terms[k + 1];
        let r = t[3] * sc, d = Math.max(2, 2 * r);
        circleViews[k].translateTo(half + x * sc - d / 2, half - y * sc - d / 2, ms, Easing.LINEAR);
        let a = 2 * Math.PI * t[0] * u, c = Math.cos(a), s = Math.sin(a);
        if (k + 1 <= drawN()) { x += t[1] * c - t[2] * s; y += t[1] * s + t[2] * c; }
    }
    let p = penAt(u, drawN());
    penView.translateTo(half + p[0] * sc - 3, half - p[1] * sc - 3, ms, Easing.LINEAR);
}

// ------------------------------------------------------------------ settings popup
var createSettingsPopup = () => {
    let speedSlider = ui.createSlider({
        minimum: -2, maximum: 2, value: Math.log2(animSpeed),
        onValueChanged: () => { animSpeed = Math.pow(2, Math.round(speedSlider.value * 4) / 4); }
    });
    let mechSwitch = ui.createSwitch({
        isToggled: showMechanism, horizontalOptions: LayoutOptions.END,
        onToggled: () => { showMechanism = mechSwitch.isToggled; Sound.playClick(); }
    });
    let popup = ui.createPopup({
        title: "Drawing Settings",
        content: ui.createStackLayout({
            children: [
                ui.createLatexLabel({ text: () => "Pen speed: \\(\\times" + animSpeed.toFixed(2) + "\\)", horizontalTextAlignment: TextAlignment.CENTER }),
                speedSlider,
                ui.createLatexLabel({ text: "Cosmetic only: income does not depend on pen speed.", fontSize: 11, horizontalTextAlignment: TextAlignment.CENTER, margin: new Thickness(0, 0, 0, 8) }),
                ui.createGrid({
                    columnDefinitions: ["1*", "auto"],
                    children: [
                        ui.createLatexLabel({ text: "Show epicycles", column: 0, verticalTextAlignment: TextAlignment.CENTER }),
                        ui.createGrid({ column: 1, children: [mechSwitch] })
                    ]
                }),
                ui.createStackLayout({ children: smartSettingsRows() }),
                ui.createButton({ text: "Clear drawing", margin: new Thickness(0, 8, 0, 0), onClicked: () => { Sound.playClick(); theory.clearGraph(); } }),
                ui.createButton({ text: "Close", onClicked: () => popup.hide() })
            ]
        })
    });
    return popup;
}

var settingsIcon = ui.createImage({
    source: ImageSource.SETTINGS, widthRequest: 22, heightRequest: 22, margin: new Thickness(6),
    horizontalOptions: LayoutOptions.START, verticalOptions: LayoutOptions.START,
    onTouched: (e) => { if (e.type.isReleased()) { Sound.playClick(); createSettingsPopup().show(); } }
});

var getEquationOverlay = () => ui.createGrid({
    inputTransparent: true, cascadeInputTransparent: false,
    children: [
        settingsIcon,
        ui.createGrid({
            widthRequest: viewSize, heightRequest: viewSize, margin: new Thickness(0, 6, 6, 0),
            horizontalOptions: LayoutOptions.END, verticalOptions: LayoutOptions.START,
            inputTransparent: true, opacity: 0.8,
            isVisible: () => showMechanism,
            children: circleViews.concat([penView])
        })
    ]
});

//#include smart

// ------------------------------------------------------------------ publication / persistence
var getPublicationMultiplier = (tau) => tau.pow(0.2);
var getPublicationMultiplierFormula = (symbol) => "{" + symbol + "}^{0.2}";
var getTau = () => currency.value;

var prePublish = () => smartPrePublish();
var postPublish = () => { q = BigNumber.ZERO; u = 0; theory.clearGraph(); smartPostPublish(); }

var getInternalState = () => [q.toString(6), u, shapeIndex, loopsDrawn, animSpeed, showMechanism ? 1 : 0, smartGetState(), wordMode ? 1 : 0, wordSeen ? 1 : 0].join(" ");

var setInternalState = (s) => {
    let v = s.split(" ");
    let num = (i, def) => { let x = v.length > i ? parseFloat(v[i]) : NaN; return isNaN(x) ? def : x; };
    if (v.length > 0 && v[0].length > 0) q = parseBigNumber(v[0]);
    u = num(1, 0) % 1;
    shapeIndex = Math.max(0, Math.round(num(2, 0)));
    loopsDrawn = num(3, 0);
    animSpeed = Math.min(4, Math.max(0.25, num(4, 1)));
    showMechanism = num(5, 1) != 0;
    if (v.length > 6) smartSetState(v[6]);
    wordMode = num(7, 0) != 0;
    wordSeen = num(8, 0) != 0;
}

var resume = () => {
    shapeIndex = Math.min(shapeIndex, shapeMs.level);
    if (wordMode && !wordUnlocked()) wordMode = false;
    updateCircleShapes();
}

init();
updateCircleShapes();
