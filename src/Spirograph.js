var id = "ei_theories_spirograph";
var name = "Spirograph";
var description =
    "A small gear rolls inside a big ring, and a pen fixed to the gear draws a flower.\n\n" +
    "The pen's velocity is the sum of two spinning vectors: the gear's centre circling the ring (A) " +
    "and the pen circling the gear's centre (B). Your income is the length of the weighted sum c₃A + c₄B, " +
    "so it surges when the two line up and dips at the cusps where they cancel.\n\n" +
    "Milestones swap gears for more petals and finally lift the pen off the page into 3D.\n" +
    "Tap the gear icon on the equation to change the drawing speed or hide the gear diagram.";
var authors = "ei-theories";
var version = 1;

// ------------------------------------------------------------------ state
var currency;
var c1, c2, c3, c4, c5, pen;
var gearMs, c3Exp, c4Exp, depthMs;
var t = 0;              // gear angle (radians)
var figures = 0;        // completed figures this publication
var bestFigures = 0;
var animSpeed = 1;      // cosmetic only: radians per tick multiplier
var showMechanism = true;
var lastSpeed = 0;
var quaternaryEntries = [];
var smartIncome = BigNumber.ZERO;

// gear ratios r/R = p/q; the figure has q petals and closes after p turns
var milestoneExponents = [10, 18, 25, 31, 36, 40, 44, 47, 50, 53, 56];
var gears = [[1, 3], [2, 5], [3, 7], [4, 9], [5, 11]];
var getP = () => gears[gearMs.level][0];
var getQ = () => gears[gearMs.level][1];
var getR = () => getP() / getQ();
var getK = () => (1 - getR()) / getR();
var getD = (level) => getR() * (0.5 + 0.15 * level);
var getDepth = () => depthMs.level > 0 ? 0.35 : 0;

var getC1 = (level) => Utils.getStepwisePowerSum(level, 2, 10, 0);
var getC2 = (level) => BigNumber.TWO.pow(level);
var getC3 = (level) => BigNumber.THREE.pow(level);
var getC4 = (level) => BigNumber.FIVE.pow(level);
var getC5 = (level) => BigNumber.SEVEN.pow(level);
var getC3Exp = (level) => 1 + 0.05 * level;
var getC4Exp = (level) => 1 + 0.05 * level;

var init = () => {
    currency = theory.createCurrency();

    // c1
    {
        let getDesc = (level) => "c_1=" + getC1(level).toString(0);
        c1 = theory.createUpgrade(0, currency, new FirstFreeCost(new ExponentialCost(10, Math.log2(2))));
        c1.getDescription = (_) => Utils.getMath(getDesc(c1.level));
        c1.getInfo = (amount) => Utils.getMathTo(getDesc(c1.level), getDesc(c1.level + amount));
    }
    // c2
    {
        let getDesc = (level) => "c_2=2^{" + level + "}";
        let getInfo = (level) => "c_2=" + getC2(level).toString(0);
        c2 = theory.createUpgrade(1, currency, new ExponentialCost(20, Math.log2(64)));
        c2.getDescription = (_) => Utils.getMath(getDesc(c2.level));
        c2.getInfo = (amount) => Utils.getMathTo(getInfo(c2.level), getInfo(c2.level + amount));
    }
    // c3
    {
        let getDesc = (level) => "c_3=3^{" + level + "}";
        let getInfo = (level) => "c_3=" + getC3(level).toString(0);
        c3 = theory.createUpgrade(2, currency, new ExponentialCost(100, 1.15 * Math.log2(3)));
        c3.getDescription = (_) => Utils.getMath(getDesc(c3.level));
        c3.getInfo = (amount) => Utils.getMathTo(getInfo(c3.level), getInfo(c3.level + amount));
    }
    // c4
    {
        let getDesc = (level) => "c_4=5^{" + level + "}";
        let getInfo = (level) => "c_4=" + getC4(level).toString(0);
        c4 = theory.createUpgrade(3, currency, new ExponentialCost(1000, 1.15 * Math.log2(5)));
        c4.getDescription = (_) => Utils.getMath(getDesc(c4.level));
        c4.getInfo = (amount) => Utils.getMathTo(getInfo(c4.level), getInfo(c4.level + amount));
    }
    // c5 (needs the 3D milestone)
    {
        let getDesc = (level) => "c_5=7^{" + level + "}";
        let getInfo = (level) => "c_5=" + getC5(level).toString(0);
        c5 = theory.createUpgrade(4, currency, new ExponentialCost(1e30, 1.15 * Math.log2(7)));
        c5.getDescription = (_) => Utils.getMath(getDesc(c5.level));
        c5.getInfo = (amount) => Utils.getMathTo(getInfo(c5.level), getInfo(c5.level + amount));
    }
    // pen offset d: changes the drawing every level
    {
        let getDesc = (level) => "d=" + getD(level).toFixed(3);
        pen = theory.createUpgrade(5, currency, new ExponentialCost(50, Math.log2(1e4)));
        pen.maxLevel = 10;
        pen.getDescription = (_) => "Move the pen: " + Utils.getMath(getDesc(pen.level));
        pen.getInfo = (amount) => Utils.getMathTo(getDesc(pen.level), getDesc(pen.level + amount));
        pen.boughtOrRefunded = (_) => { theory.invalidateSecondaryEquation(); restartDrawing(); };
    }

    theory.createPublicationUpgrade(0, currency, 1e5);
    theory.createBuyAllUpgrade(1, currency, 1e12);
    theory.createAutoBuyerUpgrade(2, currency, 1e20);
    createSmartUpgrade(3, 1e25);

    // tightening gaps: unlocks keep arriving as growth slows down
    theory.setMilestoneCost(new CustomCost((level) => BigNumber.from(milestoneExponents[Math.min(level, milestoneExponents.length - 1)] + 1000 * Math.max(0, level - milestoneExponents.length + 1))));

    {
        gearMs = theory.createMilestoneUpgrade(0, gears.length - 1);
        gearMs.getDescription = (_) => "Swap to a " + gears[Math.min(gearMs.level + 1, gears.length - 1)][1] + "-petal gear (" + Utils.getMath("\\times n") + ")";
        gearMs.getInfo = (_) => "Gear ratio " + Utils.getMath("r/R=" + gears[Math.min(gearMs.level + 1, gears.length - 1)][0] + "/" + gears[Math.min(gearMs.level + 1, gears.length - 1)][1]);
        gearMs.boughtOrRefunded = (_) => { theory.invalidatePrimaryEquation(); theory.invalidateSecondaryEquation(); restartDrawing(); updateGearShape(); };
    }
    {
        c3Exp = theory.createMilestoneUpgrade(1, 3);
        c3Exp.description = Localization.getUpgradeIncCustomExpDesc("c_3", "0.05");
        c3Exp.info = Localization.getUpgradeIncCustomExpInfo("c_3", "0.05");
        c3Exp.boughtOrRefunded = (_) => theory.invalidatePrimaryEquation();
    }
    {
        c4Exp = theory.createMilestoneUpgrade(2, 3);
        c4Exp.description = Localization.getUpgradeIncCustomExpDesc("c_4", "0.05");
        c4Exp.info = Localization.getUpgradeIncCustomExpInfo("c_4", "0.05");
        c4Exp.boughtOrRefunded = (_) => theory.invalidatePrimaryEquation();
    }
    {
        depthMs = theory.createMilestoneUpgrade(3, 1);
        depthMs.description = "Lift the pen into 3D: add " + Utils.getMath("\\sqrt{c_5}\\vec{Z}");
        depthMs.info = "Adds a vertical wobble and the " + Utils.getMath("c_5") + " term";
        depthMs.boughtOrRefunded = (_) => { theory.invalidatePrimaryEquation(); updateAvailability(); restartDrawing(); };
    }

    // achievements
    let cat = theory.createAchievementCategory(0, "Drawings");
    let cat2 = theory.createAchievementCategory(1, "Progress");
    theory.createAchievement(0, cat, "First Flower", "Complete one full drawing.", () => bestFigures >= 1);
    theory.createAchievement(1, cat, "Loop-de-loop", "Move the pen outside the gear (d > r).", () => getD(pen.level) > getR());
    theory.createAchievement(2, cat, "Seven Petals", "Draw with the 7-petal gear.", () => gearMs.level >= 2);
    theory.createAchievement(3, cat, "Eleven Petals", "Draw with the 11-petal gear.", () => gearMs.level >= 4);
    theory.createAchievement(4, cat, "Off the Page", "Lift the pen into 3D.", () => depthMs.level > 0);
    theory.createAchievement(5, cat2, "Doodler", "Reach 1e25 τ.", () => theory.tau > BigNumber.from(1e25));
    theory.createAchievement(6, cat2, "Draftsman", "Reach 1e100 τ.", () => theory.tau > BigNumber.from(1e100));
    theory.createAchievement(7, cat2, "Master of Gears", "Reach 1e150 τ.", () => theory.tau > BigNumber.from(1e150));
    theory.createSecretAchievement(8, cat, "Hypnotised", "Complete 100 drawings in a single publication.", "Just keep watching...", () => figures >= 100);


    // story chapters: each one is a haiku (5-7-5) plus a meme
    let story = (id, title, haiku, meme, cond) => theory.createStoryChapter(id, title, haiku.join("\n") + "\n\n" + meme, cond);
    story(0, "A Box in the Attic",
        ["Dusty box of gears", "one small wheel inside a ring", "the pen starts to dance"],
        "One does not simply\ndraw just one flower.",
        () => true);
    story(1, "Interference",
        ["Two arrows spinning", "one pulls left and one pulls right", "a cusp, then we soar"],
        "Speed nearly stops at every cusp.\nTask failed successfully.",
        () => c4.level > 0);
    story(2, "Outside the Lines",
        ["The pen leaves the gear", "loops inside of loops of loops", "colouring outside"],
        "Mom said stay inside the lines.\nMom is not here.\nIt's free real estate.",
        () => getD(pen.level) > getR());
    story(3, "New Gear Smell",
        ["Five petals unfold", "the old flower was fine but", "number must go up"],
        "Me: I have enough petals.\nAlso me: *buys another gear*\nStonks.",
        () => gearMs.level >= 1);
    story(4, "Lift Off",
        ["Paper was a cage", "the flower climbs into space", "the sky is petals"],
        "Wait, it's all three-dimensional?\nAlways has been.",
        () => depthMs.level > 0);
    story(5, "Eleven Petals",
        ["Eleven petals", "perfectly balanced, as all", "flowers should be. Bloom."],
        "You did it. The gears are humming.\nGo touch grass (it also has petals).",
        () => gearMs.level >= 4);
    updateAvailability();
}

var updateAvailability = () => {
    c5.isAvailable = depthMs.level > 0;
}

// ------------------------------------------------------------------ geometry
// pen position, relative to ring radius R = 1
var penX = (a) => (1 - getR()) * Math.cos(a) + getD(pen.level) * Math.cos(getK() * a);
var penY = (a) => (1 - getR()) * Math.sin(a) - getD(pen.level) * Math.sin(getK() * a);
var maxRadius = () => 1 - getR() + getD(pen.level);
// 3D: the flower curls up into a bowl, height grows with distance from the centre
var penZ = (a) => { let x = penX(a), y = penY(a), m = maxRadius(); return getDepth() * (2 * (x * x + y * y) / (m * m) - 1); }

var restartDrawing = () => { theory.clearGraph(); }

// ------------------------------------------------------------------ tick
var tick = (elapsedTime, multiplier) => {
    let period = 2 * Math.PI * getP();
    let step = animSpeed * period / 400;
    t += step;
    if (t >= period) { t -= period; figures += 1; if (figures > bestFigures) bestFigures = figures; }

    // velocity components (derivative with respect to t)
    let s = 1 - getR(), d = getD(pen.level), k = getK(), q = getQ();
    let ax = -s * Math.sin(t), ay = s * Math.cos(t);
    let bx = -d * k * Math.sin(k * t), by = -d * k * Math.cos(k * t);
    let m = maxRadius();
    let zz = getDepth() * 4 * (penX(t) * (ax + bx) + penY(t) * (ay + by)) / (m * m);

    // weights enter as square roots (like Chaos Theory's sqrt(c3 x'^2 + ...)), which keeps growth polynomial
    let w3 = getC3(c3.level).pow(getC3Exp(c3Exp.level) / 2);
    let w4 = getC4(c4.level).pow(getC4Exp(c4Exp.level) / 2);
    let vx = w3 * ax + w4 * bx;
    let vy = w3 * ay + w4 * by;
    let vz = depthMs.level > 0 ? getC5(c5.level).sqrt() * zz : BigNumber.ZERO;
    let speed = (vx * vx + vy * vy + vz * vz).sqrt();
    lastSpeed = Math.sqrt(ax * ax + ay * ay + bx * bx + by * by + zz * zz);

    if (c1.level > 0) {
        let dt = BigNumber.from(elapsedTime * multiplier);
        let bonus = theory.publicationMultiplier;
        let income = bonus * getC1(c1.level) * getC2(c2.level) * BigNumber.from(q) * speed / BigNumber.TEN;
        currency.value += dt * income;
        smartIncome = smartIncome * BigNumber.from(0.95) + income * BigNumber.from(0.05);
    }
    let wantPublish = smartTick(elapsedTime * multiplier);

    updateMechanism(elapsedTime);
    theory.invalidateTertiaryEquation();
    if (wantPublish) theory.publish();
}

// income gain of one more level of each upgrade, for the Adaptive Auto-Buyer
var smartTargets = () => {
    let s = 1 - getR(), k = getK(), d = getD(pen.level);
    let w3 = getC3(c3.level).pow(getC3Exp(c3Exp.level) / 2);
    let w4 = getC4(c4.level).pow(getC4Exp(c4Exp.level) / 2);
    let w5 = depthMs.level > 0 ? getC5(c5.level).sqrt() : BigNumber.ZERO;
    let a = w3 * BigNumber.from(s), b = w4 * BigNumber.from(d * k), z = w5 * BigNumber.from(getDepth() * 2 * (s + d * k) / maxRadius());
    let total = a + b + z;
    let share = (x) => (x / total).toNumber();
    let dNext = getD(Math.min(pen.level + 1, pen.maxLevel));
    let g1 = c1.level == 0 ? 2 : (getC1(c1.level + 1) / getC1(c1.level)).toNumber();
    return [
        [c1, g1],
        [c2, 2],
        [c3, 1 + (Math.pow(3, getC3Exp(c3Exp.level) / 2) - 1) * share(a)],
        [c4, 1 + (Math.pow(5, getC4Exp(c4Exp.level) / 2) - 1) * share(b)],
        [c5, 1 + (Math.sqrt(7) - 1) * (depthMs.level > 0 ? share(z) : 0)],
        [pen, ((a + w4 * BigNumber.from(dNext * k) + z) / total).toNumber()]
    ];
}

// ------------------------------------------------------------------ graph
var get3DGraphPoint = () => {
    let scale = 0.95 / maxRadius();
    return new Vector3(penX(t) * scale, penY(t) * scale, penZ(t));
}

// ------------------------------------------------------------------ equations
var getPrimaryEquation = () => {
    theory.primaryEquationHeight = 40;
    let r = "\\dot{\\rho}=\\frac{c_1c_2n}{10}\\left|\\sqrt{c_3";
    if (c3Exp.level > 0) r += "^{" + getC3Exp(c3Exp.level).toFixed(2) + "}";
    r += "}\\,\\vec{A}+\\sqrt{c_4";
    if (c4Exp.level > 0) r += "^{" + getC4Exp(c4Exp.level).toFixed(2) + "}";
    r += "}\\,\\vec{B}";
    if (depthMs.level > 0) r += "+\\sqrt{c_5}\\,\\vec{Z}";
    r += "\\right|";
    return r;
}

var getSecondaryEquation = () => {
    theory.secondaryEquationHeight = 50;
    return "\\vec{p}=(R-r)e^{it}+d\\,e^{-i\\frac{R-r}{r}t}\\\\" +
        "\\frac{r}{R}=\\frac{" + getP() + "}{" + getQ() + "},\\;d=" + getD(pen.level).toFixed(2) + ",\\;n=" + getQ() +
        ",\\;" + theory.latexSymbol + "=\\max\\rho";
}

var getTertiaryEquation = () => "t=" + t.toFixed(2) + ",\\;|\\dot{p}|=" + lastSpeed.toFixed(3) + ",\\;\\text{drawings}=" + figures;

var getQuaternaryEntries = () => {
    if (quaternaryEntries.length == 0) {
        quaternaryEntries.push(new QuaternaryEntry("x", null));
        quaternaryEntries.push(new QuaternaryEntry("y", null));
        quaternaryEntries.push(new QuaternaryEntry("z", null));
    }
    quaternaryEntries[0].value = penX(t).toFixed(2);
    quaternaryEntries[1].value = penY(t).toFixed(2);
    quaternaryEntries[2].value = depthMs.level > 0 ? penZ(t).toFixed(2) : null;
    return quaternaryEntries;
}

// ------------------------------------------------------------------ gear diagram overlay
var diagramSize = Math.max(70, Math.min(110, Math.round(ui.screenWidth * 0.24)));
var penColor = Color.fromHex("#ff7a59");

var ringView = ui.createFrame({
    widthRequest: diagramSize, heightRequest: diagramSize, cornerRadius: diagramSize / 2,
    padding: new Thickness(0), hasShadow: false,
    borderColor: Color.TEXT_MEDIUM, backgroundColor: Color.TRANSPARENT,
    horizontalOptions: LayoutOptions.START, verticalOptions: LayoutOptions.START
});
var gearView = ui.createFrame({
    widthRequest: 10, heightRequest: 10, cornerRadius: 5,
    padding: new Thickness(0), hasShadow: false,
    borderColor: Color.TEXT, backgroundColor: Color.TRANSPARENT,
    horizontalOptions: LayoutOptions.START, verticalOptions: LayoutOptions.START
});
var armView = ui.createBox({
    widthRequest: 10, heightRequest: 2, color: Color.TEXT_MEDIUM,
    anchorX: 0, anchorY: 0.5,
    horizontalOptions: LayoutOptions.START, verticalOptions: LayoutOptions.START
});
// round dots are Frames: Box.cornerRadius needs a CornerRadius object, Frame.cornerRadius takes a number
var penView = ui.createFrame({
    widthRequest: 6, heightRequest: 6, cornerRadius: 6 / 2, padding: new Thickness(0), hasShadow: false,
    backgroundColor: penColor, borderColor: penColor,
    horizontalOptions: LayoutOptions.START, verticalOptions: LayoutOptions.START
});

var updateGearShape = () => {
    let g = diagramSize * getR();
    gearView.widthRequest = g;
    gearView.heightRequest = g;
    gearView.cornerRadius = g / 2;
}

var updateMechanism = (elapsedTime) => {
    if (!showMechanism) return;
    let half = diagramSize / 2;
    let ms = Math.max(16, Math.min(250, elapsedTime * 1000));
    let s = 1 - getR();
    let gx = half + half * s * Math.cos(t), gy = half - half * s * Math.sin(t);
    let px = half + half * penX(t), py = half - half * penY(t);
    let g = diagramSize * getR();
    gearView.translateTo(gx - g / 2, gy - g / 2, ms, Easing.LINEAR);
    penView.translateTo(px - 3, py - 3, ms, Easing.LINEAR);
    let len = Math.sqrt((px - gx) * (px - gx) + (py - gy) * (py - gy));
    armView.widthRequest = Math.max(1, len);
    armView.translateTo(gx, gy - 1, ms, Easing.LINEAR);
    armView.rotation = Math.atan2(py - gy, px - gx) * 180 / Math.PI;
}

// ------------------------------------------------------------------ settings popup (shared pattern)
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
                        ui.createLatexLabel({ text: "Show gear diagram", column: 0, verticalTextAlignment: TextAlignment.CENTER }),
                        ui.createGrid({ column: 1, children: [mechSwitch] })
                    ]
                }),
                ui.createStackLayout({ children: smartSettingsRows() }),
                ui.createButton({ text: "Clear drawing", margin: new Thickness(0, 8, 0, 0), onClicked: () => { Sound.playClick(); restartDrawing(); } }),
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
            widthRequest: diagramSize, heightRequest: diagramSize, margin: new Thickness(0, 6, 6, 0),
            horizontalOptions: LayoutOptions.END, verticalOptions: LayoutOptions.START,
            inputTransparent: true, opacity: 0.8,
            isVisible: () => showMechanism,
            children: [ringView, gearView, armView, penView]
        })
    ]
});

//#include smart

// ------------------------------------------------------------------ publication / persistence
var getPublicationMultiplier = (tau) => tau.pow(0.2);
var getPublicationMultiplierFormula = (symbol) => "{" + symbol + "}^{0.2}";
var getTau = () => currency.value;

var prePublish = () => smartPrePublish();
var postPublish = () => { t = 0; figures = 0; smartIncome = BigNumber.ZERO; restartDrawing(); smartPostPublish(); }

var getInternalState = () => t + " " + figures + " " + bestFigures + " " + animSpeed + " " + (showMechanism ? 1 : 0) + " " + smartGetState();

var setInternalState = (s) => {
    let v = s.split(" ");
    let num = (i, def) => { let x = v.length > i ? parseFloat(v[i]) : NaN; return isNaN(x) ? def : x; };
    t = num(0, 0);
    figures = num(1, 0);
    bestFigures = num(2, 0);
    animSpeed = Math.min(4, Math.max(0.25, num(3, 1)));
    showMechanism = num(4, 1) != 0;
    if (v.length > 5) smartSetState(v[5]);
}

var resume = () => { updateGearShape(); }

init();
updateGearShape();
