var id = "ei_theories_double_pendulum";
var name = "Double Pendulum";
var description =
    "Hang a pendulum from a pendulum and let go.\n\n" +
    "The motion is chaotic: two releases a hair apart soon look nothing alike. Income comes from how fast the arms swing, " +
    "ρ̇ ∝ √(c₃ω₁² + c₄ω₂²), and from flips, every time the outer arm goes over the top.\n\n" +
    "Milestones raise the release angle for more energy and more flips. Tap the pendulum to re-release it.\n" +
    "Tap the gear icon for speed settings.";
var authors = "ei-theories";
var version = 1;

// ------------------------------------------------------------------ state
var currency;
var c1, c2, c3, c4;
var angleMs, c3Exp, c4Exp, flipExp;
var th1 = 0, th2 = 0, w1 = 0, w2 = 0;
var energy0 = 0;
var flips = 0;
var totalFlips = 0;
var lastFlipIndex = 0;
var releases = 0;
var animSpeed = 1;
var showMechanism = true;
var quaternaryEntries = [];
var smartIncome = BigNumber.ZERO;
var milestoneExponents = [10, 18, 25, 31, 36, 40, 44, 47, 50, 53, 56];
var G = 9.81;
var releaseAngles = [90, 120, 150, 170, 179];
var releaseBonus = [1, 2, 5, 12, 30];

var getC1 = (level) => Utils.getStepwisePowerSum(level, 2, 10, 0);
var getC2 = (level) => BigNumber.TWO.pow(level);
var getC3 = (level) => BigNumber.THREE.pow(level);
var getC4 = (level) => BigNumber.FIVE.pow(level);
var getExp = (ms) => 1 + 0.05 * ms.level;
var getFlipExp = () => 0.2 + 0.05 * flipExp.level;

// ------------------------------------------------------------------ physics (m1 = m2 = 1, L1 = L2 = 1)
var accel = (a1, a2, v1, v2) => {
    let d = a1 - a2, den = 3 - Math.cos(2 * d);
    let dw1 = (-3 * G * Math.sin(a1) - G * Math.sin(a1 - 2 * a2) - 2 * Math.sin(d) * (v2 * v2 + v1 * v1 * Math.cos(d))) / den;
    let dw2 = (2 * Math.sin(d) * (2 * v1 * v1 + 2 * G * Math.cos(a1) + v2 * v2 * Math.cos(d))) / den;
    return [dw1, dw2];
}
var potential = (a1, a2) => -2 * G * Math.cos(a1) - G * Math.cos(a2);
var kinetic = (a1, a2, v1, v2) => v1 * v1 + 0.5 * v2 * v2 + v1 * v2 * Math.cos(a1 - a2);

var step = (h) => {
    let k1 = accel(th1, th2, w1, w2);
    let a = [w1, w2];
    let k2a = [w1 + h / 2 * k1[0], w2 + h / 2 * k1[1]];
    let k2 = accel(th1 + h / 2 * a[0], th2 + h / 2 * a[1], k2a[0], k2a[1]);
    let k3a = [w1 + h / 2 * k2[0], w2 + h / 2 * k2[1]];
    let k3 = accel(th1 + h / 2 * k2a[0], th2 + h / 2 * k2a[1], k3a[0], k3a[1]);
    let k4a = [w1 + h * k3[0], w2 + h * k3[1]];
    let k4 = accel(th1 + h * k3a[0], th2 + h * k3a[1], k4a[0], k4a[1]);
    th1 += h / 6 * (a[0] + 2 * k2a[0] + 2 * k3a[0] + k4a[0]);
    th2 += h / 6 * (a[1] + 2 * k2a[1] + 2 * k3a[1] + k4a[1]);
    w1 += h / 6 * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
    w2 += h / 6 * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
}

var release = () => {
    let a = releaseAngles[angleMs.level] * Math.PI / 180;
    // a tiny random nudge so every release takes a different chaotic path
    th1 = a + (Math.random() - 0.5) * 0.02;
    th2 = a + (Math.random() - 0.5) * 0.02;
    w1 = 0; w2 = 0;
    energy0 = potential(th1, th2);
    lastFlipIndex = Math.floor((th2 + Math.PI) / (2 * Math.PI));
    releases += 1;
    theory.clearGraph();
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
        let getDesc = (level) => "c_3=3^{" + level + "}";
        let getInfo = (level) => "c_3=" + getC3(level).toString(0);
        c3 = theory.createUpgrade(2, currency, new ExponentialCost(100, 1.15 * Math.log2(3)));
        c3.getDescription = (_) => Utils.getMath(getDesc(c3.level));
        c3.getInfo = (amount) => Utils.getMathTo(getInfo(c3.level), getInfo(c3.level + amount));
    }
    {
        let getDesc = (level) => "c_4=5^{" + level + "}";
        let getInfo = (level) => "c_4=" + getC4(level).toString(0);
        c4 = theory.createUpgrade(3, currency, new ExponentialCost(1000, 1.15 * Math.log2(5)));
        c4.getDescription = (_) => Utils.getMath(getDesc(c4.level));
        c4.getInfo = (amount) => Utils.getMathTo(getInfo(c4.level), getInfo(c4.level + amount));
    }

    theory.createPublicationUpgrade(0, currency, 1e5);
    theory.createBuyAllUpgrade(1, currency, 1e12);
    theory.createAutoBuyerUpgrade(2, currency, 1e20);
    createSmartUpgrade(3, 1e25);

    theory.setMilestoneCost(new CustomCost((level) => BigNumber.from(milestoneExponents[Math.min(level, milestoneExponents.length - 1)] + 1000 * Math.max(0, level - milestoneExponents.length + 1))));

    {
        angleMs = theory.createMilestoneUpgrade(0, releaseAngles.length - 1);
        angleMs.getDescription = (_) => "Release from " + releaseAngles[Math.min(angleMs.level + 1, releaseAngles.length - 1)] + "° (" + Utils.getMath("\\times" + releaseBonus[Math.min(angleMs.level + 1, releaseAngles.length - 1)]) + ")";
        angleMs.getInfo = angleMs.getDescription;
        angleMs.boughtOrRefunded = (_) => { theory.invalidatePrimaryEquation(); theory.invalidateSecondaryEquation(); release(); };
    }
    {
        c3Exp = theory.createMilestoneUpgrade(1, 3);
        c3Exp.description = Localization.getUpgradeIncCustomExpDesc("c_3", "0.05");
        c3Exp.info = Localization.getUpgradeIncCustomExpInfo("c_3", "0.05");
        c3Exp.boughtOrRefunded = (_) => theory.invalidatePrimaryEquation();
    }
    {
        c4Exp = theory.createMilestoneUpgrade(2, 2);
        c4Exp.description = Localization.getUpgradeIncCustomExpDesc("c_4", "0.05");
        c4Exp.info = Localization.getUpgradeIncCustomExpInfo("c_4", "0.05");
        c4Exp.boughtOrRefunded = (_) => theory.invalidatePrimaryEquation();
    }
    {
        flipExp = theory.createMilestoneUpgrade(3, 2);
        flipExp.description = Localization.getUpgradeIncCustomExpDesc("(1+F)", "0.05");
        flipExp.info = Localization.getUpgradeIncCustomExpInfo("(1+F)", "0.05");
        flipExp.boughtOrRefunded = (_) => theory.invalidatePrimaryEquation();
    }

    let cat = theory.createAchievementCategory(0, "Swings");
    let cat2 = theory.createAchievementCategory(1, "Progress");
    theory.createAchievement(0, cat, "Over the Top", "Make the outer arm flip.", () => totalFlips >= 1);
    theory.createAchievement(1, cat, "Gymnast", "100 flips in a single publication.", () => flips >= 100);
    theory.createAchievement(2, cat, "Cirque du Chaos", "10,000 flips in total.", () => totalFlips >= 10000);
    theory.createAchievement(3, cat, "Balanced on a Pin", "Release from 179°.", () => angleMs.level >= 4);
    theory.createAchievement(4, cat, "Again!", "Re-release the pendulum by tapping it 10 times.", () => releases >= 11);
    theory.createAchievement(5, cat2, "Swing Low", "Reach 1e25 τ.", () => theory.tau > BigNumber.from(1e25));
    theory.createAchievement(6, cat2, "Swing High", "Reach 1e100 τ.", () => theory.tau > BigNumber.from(1e100));
    theory.createAchievement(7, cat2, "Perpetual Motion", "Reach 1e150 τ.", () => theory.tau > BigNumber.from(1e150));
    theory.createSecretAchievement(8, cat, "Slow-Mo Replay", "Watch at the slowest speed.", "Bullet time.", () => animSpeed <= 0.25);
    // story chapters: each one is a haiku (5-7-5) plus a meme
    let story = (id, title, haiku, meme, cond) => theory.createStoryChapter(id, title, haiku.join("\n") + "\n\n" + meme, cond);
    story(0, "Let Go",
        ["Hold it high, let go", "a hair's breadth changes the world", "let's see where it goes"],
        "Expectation: a nice swing.\nReality: interpretive dance.",
        () => true);
    story(1, "Over the Top",
        ["Up and over, whee", "the outer arm does a flip", "do a barrel roll"],
        "It's not falling.\nIt's falling with style.",
        () => totalFlips >= 1);
    story(2, "Higher",
        ["Lift it a bit more", "more height, more energy, more", "swings go to the moon"],
        "Pendulum stonks:\nup, then down, then up again.",
        () => angleMs.level >= 1);
    story(3, "Gymnast",
        ["A hundred flips now", "chaos was always the plan", "it's a feature. Flip."],
        "It's not a bug,\nit's a double pendulum.",
        () => flips >= 100);
    story(4, "Balanced on a Pin",
        ["Almost upside down", "one degree from standing still", "then, all of the swings"],
        "Nobody:\nThe pendulum at 179°: *pauses dramatically*",
        () => angleMs.level >= 4);
    story(5, "Perpetual",
        ["Energy kept whole", "no friction here to stop us", "keep calm and swing on"],
        "Perpetual motion machines are impossible.\nThis one is just very determined.",
        () => theory.tau > BigNumber.from(1e100));
}

// ------------------------------------------------------------------ tick
var tick = (elapsedTime, multiplier) => {
    let n = Math.max(1, Math.round(10 * animSpeed));
    for (let i = 0; i < n; ++i) step(0.005);

    // energy correction: rescale speeds so RK4 drift never pumps or drains the system
    let V = potential(th1, th2), T = kinetic(th1, th2, w1, w2);
    if (T > 1e-9 && energy0 - V > 0) { let f = Math.sqrt((energy0 - V) / T); w1 *= f; w2 *= f; }
    if (!(isFinite(th1) && isFinite(th2) && isFinite(w1) && isFinite(w2))) release();

    let fi = Math.floor((th2 + Math.PI) / (2 * Math.PI));
    if (fi != lastFlipIndex) { flips += 1; totalFlips += 1; lastFlipIndex = fi; }

    if (c1.level > 0) {
        let dt = BigNumber.from(elapsedTime * multiplier);
        let bonus = theory.publicationMultiplier;
        let ref = Math.sqrt(2 * G);
        let v = (getC3(c3.level).pow(getExp(c3Exp)) * BigNumber.from(w1 * w1 / (ref * ref)) +
                 getC4(c4.level).pow(getExp(c4Exp)) * BigNumber.from(w2 * w2 / (ref * ref))).sqrt();
        let income = bonus * getC1(c1.level) * getC2(c2.level) * BigNumber.from(releaseBonus[angleMs.level] * Math.pow(1 + flips, getFlipExp())) * v / BigNumber.TEN;
        currency.value += dt * income;
        smartIncome = smartIncome * BigNumber.from(0.95) + income * BigNumber.from(0.05);
    }
    let wantPublish = smartTick(elapsedTime * multiplier);
    updateMechanism(elapsedTime);
    theory.invalidateTertiaryEquation();
    if (wantPublish) theory.publish();
}

var smartTargets = () => {
    let a = getC3(c3.level).pow(getExp(c3Exp)) * BigNumber.from(2), b = getC4(c4.level).pow(getExp(c4Exp));
    let total = a + b;
    let g = (share, base, e) => Math.sqrt(1 + (Math.pow(base, e) - 1) * share);
    let g1 = c1.level == 0 ? 2 : (getC1(c1.level + 1) / getC1(c1.level)).toNumber();
    return [[c1, g1], [c2, 2], [c3, g((a / total).toNumber(), 3, getExp(c3Exp))], [c4, g((b / total).toNumber(), 5, getExp(c4Exp))]];
}

// ------------------------------------------------------------------ graph & equations
var get3DGraphPoint = () => {
    let x = Math.sin(th1) + Math.sin(th2), y = -Math.cos(th1) - Math.cos(th2);
    return new Vector3(0.48 * x, 0.48 * y, 0.5 * Math.tanh(w2 / 12));
}

var getPrimaryEquation = () => {
    theory.primaryEquationHeight = 45;
    let e = (ms) => ms.level > 0 ? "^{" + getExp(ms).toFixed(2) + "}" : "";
    return "\\dot{\\rho}=\\frac{c_1c_2m_\\theta}{10}(1+F)^{" + getFlipExp().toFixed(2) + "}\\sqrt{c_3" + e(c3Exp) + "\\hat{\\omega}_1^2+c_4" + e(c4Exp) + "\\hat{\\omega}_2^2}";
}

var getSecondaryEquation = () => {
    theory.secondaryEquationHeight = 45;
    return "\\ddot{\\theta}_{1,2}=f(\\theta_1,\\theta_2,\\omega_1,\\omega_2),\\;E=\\text{const}\\\\" +
        "\\theta_0=" + releaseAngles[angleMs.level] + "^{\\circ},\\;m_\\theta=" + releaseBonus[angleMs.level] + ",\\;" + theory.latexSymbol + "=\\max\\rho";
}

var getTertiaryEquation = () => "F=" + flips + ",\\;\\omega_1=" + w1.toFixed(2) + ",\\;\\omega_2=" + w2.toFixed(2);

var getQuaternaryEntries = () => {
    if (quaternaryEntries.length == 0) {
        quaternaryEntries.push(new QuaternaryEntry("\\theta_1", null));
        quaternaryEntries.push(new QuaternaryEntry("\\theta_2", null));
        quaternaryEntries.push(new QuaternaryEntry("F", null));
    }
    let deg = (a) => (((a * 180 / Math.PI) % 360 + 540) % 360 - 180).toFixed(0) + "^{\\circ}";
    quaternaryEntries[0].value = deg(th1);
    quaternaryEntries[1].value = deg(th2);
    quaternaryEntries[2].value = flips.toString();
    return quaternaryEntries;
}

// ------------------------------------------------------------------ pendulum overlay (tap to re-release)
var S = Math.max(90, Math.min(130, Math.round(ui.screenWidth * 0.3)));
var L = S * 0.22;
var px0 = S / 2, py0 = S / 2;
var bobColor = Color.fromHex("#ffb74d");
var bob2Color = Color.fromHex("#e57373");
var mkArm = () => ui.createBox({ widthRequest: 2, heightRequest: L, color: Color.TEXT_MEDIUM, anchorX: 0.5, anchorY: 0, horizontalOptions: LayoutOptions.START, verticalOptions: LayoutOptions.START });
// round bobs are Frames: Box.cornerRadius needs a CornerRadius object, Frame.cornerRadius takes a number
var mkBob = (c, d) => ui.createFrame({ widthRequest: d, heightRequest: d, cornerRadius: d / 2, padding: new Thickness(0), hasShadow: false, backgroundColor: c, borderColor: c, horizontalOptions: LayoutOptions.START, verticalOptions: LayoutOptions.START });
var arm1 = mkArm(), arm2 = mkArm();
var pivot = mkBob(Color.TEXT, 4);
var bob1 = mkBob(bobColor, 9), bob2 = mkBob(bob2Color, 9);

var updateMechanism = (elapsedTime) => {
    if (!showMechanism) return;
    let ms = Math.max(16, Math.min(250, elapsedTime * 1000));
    let x1 = px0 + L * Math.sin(th1), y1 = py0 + L * Math.cos(th1);
    let x2 = x1 + L * Math.sin(th2), y2 = y1 + L * Math.cos(th2);
    arm1.translationX = px0 - 1; arm1.translationY = py0;
    arm1.rotateTo(-th1 * 180 / Math.PI, ms, Easing.LINEAR);
    arm2.translateTo(x1 - 1, y1, ms, Easing.LINEAR);
    arm2.rotateTo(-th2 * 180 / Math.PI, ms, Easing.LINEAR);
    bob1.translateTo(x1 - 4.5, y1 - 4.5, ms, Easing.LINEAR);
    bob2.translateTo(x2 - 4.5, y2 - 4.5, ms, Easing.LINEAR);
}
pivot.translationX = px0 - 2;
pivot.translationY = py0 - 2;

var createSettingsPopup = () => {
    let speedSlider = ui.createSlider({
        minimum: -2, maximum: 2, value: Math.log2(animSpeed),
        onValueChanged: () => { animSpeed = Math.pow(2, Math.round(speedSlider.value * 4) / 4); }
    });
    let mechSwitch = ui.createSwitch({ isToggled: showMechanism, horizontalOptions: LayoutOptions.END, onToggled: () => { showMechanism = mechSwitch.isToggled; Sound.playClick(); } });
    let popup = ui.createPopup({
        title: "Pendulum Settings",
        content: ui.createStackLayout({
            children: [
                ui.createLatexLabel({ text: () => "Simulation speed: \\(\\times" + animSpeed.toFixed(2) + "\\)", horizontalTextAlignment: TextAlignment.CENTER }),
                speedSlider,
                ui.createLatexLabel({ text: "Slower speeds mean fewer flips per real second.", fontSize: 11, horizontalTextAlignment: TextAlignment.CENTER, margin: new Thickness(0, 0, 0, 8) }),
                ui.createGrid({
                    columnDefinitions: ["1*", "auto"],
                    children: [
                        ui.createLatexLabel({ text: "Show pendulum", column: 0, verticalTextAlignment: TextAlignment.CENTER }),
                        ui.createGrid({ column: 1, children: [mechSwitch] })
                    ]
                }),
                ui.createStackLayout({ children: smartSettingsRows() }),
                ui.createButton({ text: "Re-release", margin: new Thickness(0, 8, 0, 0), onClicked: () => { Sound.playClick(); release(); } }),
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

var pendulumFrame = ui.createGrid({
    widthRequest: S, heightRequest: S, margin: new Thickness(0, 4, 4, 0),
    horizontalOptions: LayoutOptions.END, verticalOptions: LayoutOptions.START,
    opacity: 0.85, isVisible: () => showMechanism,
    children: [arm1, arm2, pivot, bob1, bob2],
    onTouched: (e) => { if (e.type.isReleased()) { Sound.playClick(); release(); } }
});

var getEquationOverlay = () => ui.createGrid({
    inputTransparent: true, cascadeInputTransparent: false,
    children: [settingsIcon, pendulumFrame]
});

//#include smart

// ------------------------------------------------------------------ publication / persistence
var getPublicationMultiplier = (tau) => tau.pow(0.2);
var getPublicationMultiplierFormula = (symbol) => "{" + symbol + "}^{0.2}";
var getTau = () => currency.value;

var prePublish = () => smartPrePublish();
var postPublish = () => { flips = 0; release(); smartPostPublish(); }

var getInternalState = () => [th1, th2, w1, w2, energy0, flips, totalFlips, releases, animSpeed, showMechanism ? 1 : 0, smartGetState()].join(" ");

var setInternalState = (s) => {
    let v = s.split(" ");
    let num = (i, def) => { let x = v.length > i ? parseFloat(v[i]) : NaN; return isNaN(x) ? def : x; };
    th1 = num(0, th1); th2 = num(1, th2); w1 = num(2, 0); w2 = num(3, 0);
    energy0 = num(4, potential(th1, th2));
    flips = num(5, 0); totalFlips = num(6, 0); releases = num(7, 1);
    animSpeed = Math.min(4, Math.max(0.25, num(8, 1)));
    showMechanism = num(9, 1) != 0;
    lastFlipIndex = Math.floor((th2 + Math.PI) / (2 * Math.PI));
    if (v.length > 10) smartSetState(v[10]);
}

init();
release();
releases = 0;
