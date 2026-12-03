var id = "ei_theories_attractor_zoo";
var name = "Strange Attractor Zoo";
var description =
    "Six strange attractors, none of them the Lorenz butterfly.\n\n" +
    "A point flows through each system forever without repeating and without escaping. " +
    "Your income is its speed, weighted per axis: ρ̇ ∝ √(c₃ẋ² + c₄ẏ² + c₅ż²), normalised so every attractor is fair, " +
    "times a bonus that grows with each new specimen.\n\n" +
    "Milestones unlock Aizawa, Thomas, Halvorsen, Dadras, Sprott and Chen–Lee. Use the stage arrows to visit the ones you have.\n" +
    "Tap the gear icon for speed and camera settings.";
var authors = "ei-theories";
var version = 1;

// ------------------------------------------------------------------ the zoo
// [name, latex system, derivative, start, step, substeps, min, max, mean speed, bonus]
var zoo = [
    ["Aizawa", "\\dot{x}=(z-0.7)x-3.5y\\\\\\dot{y}=3.5x+(z-0.7)y\\\\\\dot{z}=0.6+0.95z-\\tfrac{z^3}{3}-(x^2+y^2)(1+0.25z)+0.1zx^3",
        (x, y, z) => [(z - 0.7) * x - 3.5 * y, 3.5 * x + (z - 0.7) * y, 0.6 + 0.95 * z - z * z * z / 3 - (x * x + y * y) * (1 + 0.25 * z) + 0.1 * z * x * x * x],
        [-1.10, -0.19, 1.44], 0.008, 3, [-1.5, -1.5, -0.4], [1.5, 1.55, 1.9], 2.57, 1],
    ["Thomas", "\\dot{x}=\\sin y-0.208x\\\\\\dot{y}=\\sin z-0.208y\\\\\\dot{z}=\\sin x-0.208z",
        (x, y, z) => [Math.sin(y) - 0.208186 * x, Math.sin(z) - 0.208186 * y, Math.sin(x) - 0.208186 * z],
        [2.19, 2.40, 2.94], 0.05, 3, [-1.15, -1.15, -1.15], [3.85, 3.85, 3.85], 0.72, 2],
    ["Halvorsen", "\\dot{x}=-1.89x-4y-4z-y^2\\\\\\dot{y}=-1.89y-4z-4x-z^2\\\\\\dot{z}=-1.89z-4x-4y-x^2",
        (x, y, z) => [-1.89 * x - 4 * y - 4 * z - y * y, -1.89 * y - 4 * z - 4 * x - z * z, -1.89 * z - 4 * x - 4 * y - x * x],
        [0.71, -5.90, -3.75], 0.005, 2, [-12.2, -12.2, -12.2], [6.4, 6.4, 6.4], 38.4, 5],
    ["Dadras", "\\dot{x}=y-3x+2.7yz\\\\\\dot{y}=1.7y-xz+z\\\\\\dot{z}=2xy-9z",
        (x, y, z) => [y - 3 * x + 2.7 * y * z, 1.7 * y - x * z + z, 2 * x * y - 9 * z],
        [7.11, 1.39, 3.62], 0.005, 12, [-19.8, -12.3, -14.1], [19.4, 8.1, 14.1], 12.0, 12],
    ["Sprott", "\\dot{x}=y+2.07xy+xz\\\\\\dot{y}=1-1.79x^2+yz\\\\\\dot{z}=x-x^2-y^2",
        (x, y, z) => [y + 2.07 * x * y + x * z, 1 - 1.79 * x * x + y * z, x - x * x - y * y],
        [0.83, -0.19, 0.62], 0.01, 5, [-0.3, -1.15, -1.0], [1.75, 1.15, 1.0], 0.80, 30],
    ["Chen\\text{--}Lee", "\\dot{x}=5x-yz\\\\\\dot{y}=-10y+xz\\\\\\dot{z}=-0.38z+\\tfrac{xy}{3}",
        (x, y, z) => [5 * x - y * z, -10 * y + x * z, -0.38 * z + x * y / 3],
        [14.42, 7.78, 8.24], 0.004, 8, [-15, -12.3, 4], [15, 12.3, 14.3], 20.2, 75]
];
var zooName = (i) => zoo[i][0].replace("\\text{--}", "–");

// ------------------------------------------------------------------ state
var currency;
var c1, c2, c3, c4, c5;
var specimenMs, c3Exp, c4Exp, c5Exp;
var current = 0;
var sx = -1.10, sy = -0.19, sz = 1.44;
var lastD = [0, 0, 0];
var spin = 0;
var spinOn = true;
var animSpeed = 1;
var showLabel = true;
var visited = [false, false, false, false, false, false];
var quaternaryEntries = [];
var smartIncome = BigNumber.ZERO;
var milestoneExponents = [10, 18, 25, 31, 36, 40, 44, 47, 50, 53, 56];

var getC1 = (level) => Utils.getStepwisePowerSum(level, 2, 10, 0);
var getC2 = (level) => BigNumber.TWO.pow(level);
var getC3 = (level) => BigNumber.THREE.pow(level);
var getC4 = (level) => BigNumber.FIVE.pow(level);
var getC5 = (level) => BigNumber.SEVEN.pow(level);
var getExp = (ms) => 1 + 0.05 * ms.level;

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
    let mk = (idx, sym, base, getter, start) => {
        let getDesc = (level) => sym + "=" + base + "^{" + level + "}";
        let getInfo = (level) => sym + "=" + getter(level).toString(0);
        let up = theory.createUpgrade(idx, currency, new ExponentialCost(start, 1.15 * Math.log2(base)));
        up.getDescription = (_) => Utils.getMath(getDesc(up.level));
        up.getInfo = (amount) => Utils.getMathTo(getInfo(up.level), getInfo(up.level + amount));
        return up;
    };
    c3 = mk(2, "c_3", 3, getC3, 100);
    c4 = mk(3, "c_4", 5, getC4, 100);
    c5 = mk(4, "c_5", 7, getC5, 100);

    theory.createPublicationUpgrade(0, currency, 1e5);
    theory.createBuyAllUpgrade(1, currency, 1e12);
    theory.createAutoBuyerUpgrade(2, currency, 1e20);
    createSmartUpgrade(3, 1e25);

    theory.setMilestoneCost(new CustomCost((level) => BigNumber.from(milestoneExponents[Math.min(level, milestoneExponents.length - 1)] + 1000 * Math.max(0, level - milestoneExponents.length + 1))));

    {
        specimenMs = theory.createMilestoneUpgrade(0, zoo.length - 1);
        specimenMs.getDescription = (_) => "Capture the " + zooName(Math.min(specimenMs.level + 1, zoo.length - 1)) + " attractor (" + Utils.getMath("\\times" + zoo[Math.min(specimenMs.level + 1, zoo.length - 1)][9]) + ")";
        specimenMs.getInfo = specimenMs.getDescription;
        specimenMs.boughtOrRefunded = (_) => { switchTo(specimenMs.level); };
    }
    let mkExp = (idx, sym) => {
        let m = theory.createMilestoneUpgrade(idx, 2);
        m.description = Localization.getUpgradeIncCustomExpDesc(sym, "0.05");
        m.info = Localization.getUpgradeIncCustomExpInfo(sym, "0.05");
        m.boughtOrRefunded = (_) => theory.invalidatePrimaryEquation();
        return m;
    };
    c3Exp = mkExp(1, "c_3");
    c4Exp = mkExp(2, "c_4");
    c5Exp = mkExp(3, "c_5");

    let cat = theory.createAchievementCategory(0, "Specimens");
    let cat2 = theory.createAchievementCategory(1, "Progress");
    theory.createAchievement(0, cat, "First Specimen", "Watch the Aizawa attractor.", () => visited[0]);
    theory.createAchievement(1, cat, "Labyrinth", "Capture the Thomas attractor.", () => specimenMs.level >= 1);
    theory.createAchievement(2, cat, "Halfway There", "Capture three attractors.", () => specimenMs.level >= 2);
    theory.createAchievement(3, cat, "Full Zoo", "Capture all six attractors.", () => specimenMs.level >= 5);
    theory.createAchievement(4, cat, "Tourist", "Visit every specimen you own in one sitting.", () => visited.filter((v) => v).length >= 3 && visited.filter((v) => v).length >= specimenMs.level + 1);
    theory.createAchievement(5, cat2, "Butterfly Effect", "Reach 1e25 τ.", () => theory.tau > BigNumber.from(1e25));
    theory.createAchievement(6, cat2, "Strange Indeed", "Reach 1e100 τ.", () => theory.tau > BigNumber.from(1e100));
    theory.createAchievement(7, cat2, "Zookeeper", "Reach 1e150 τ.", () => theory.tau > BigNumber.from(1e150));
    theory.createSecretAchievement(8, cat, "Dizzy", "Turn off the camera spin.", "Make it stop!", () => !spinOn);
    // story chapters: each one is a haiku (5-7-5) plus a meme
    let story = (id, title, haiku, meme, cond) => theory.createStoryChapter(id, title, haiku.join("\n") + "\n\n" + meme, cond);
    story(0, "Opening Day",
        ["A point that won't rest", "never the same path twice, yet", "it never leaves home"],
        "Gotta catch 'em all:\nsix specimens, zero butterflies.",
        () => true);
    story(1, "The Labyrinth",
        ["Sine waves in a maze", "a lost point finds every door", "lost is how it wins"],
        "Ah yes, the labyrinth\nis made of labyrinth.",
        () => specimenMs.level >= 1);
    story(2, "Symmetry",
        ["Three arms, all the same", "each one pointing at the next", "who copied who? yes."],
        "Halvorsen's three arms,\npointing at each other like Spider-Men.",
        () => specimenMs.level >= 2);
    story(3, "Wings",
        ["Not a butterfly", "but it flaps its wings like one", "and flies anyway"],
        "Is this a butterfly?\nNo. And that's the point.",
        () => specimenMs.level >= 3);
    story(4, "Less Is More",
        ["Just a few small terms", "smol equation, mighty storm", "chaos travels light"],
        "Sprott went looking for the simplest chaos.\nSmol but mighty.",
        () => specimenMs.level >= 4);
    story(5, "Full Zoo",
        ["Six strange creatures home", "none repeat and none escape", "caught 'em all. Now rest."],
        "Zookeeper level: legendary.\nThe gates stay open; they never wander far.",
        () => specimenMs.level >= 5);
}

var switchTo = (i) => {
    current = Math.max(0, Math.min(i, specimenMs.level));
    let z = zoo[current];
    sx = z[3][0]; sy = z[3][1]; sz = z[3][2];
    visited[current] = true;
    theory.clearGraph();
    theory.invalidatePrimaryEquation();
    theory.invalidateSecondaryEquation();
    if (showLabel) {
        nameLabel.opacity = 0;
        nameLabel.scale = 0.6;
        nameLabel.fadeTo(1, 600, Easing.CUBIC_OUT);
        nameLabel.scaleTo(1, 900, Easing.SPRING_OUT);
    }
}

var canGoToPreviousStage = () => current > 0;
var canGoToNextStage = () => current < specimenMs.level;
var goToPreviousStage = () => switchTo(current - 1);
var goToNextStage = () => switchTo(current + 1);

// ------------------------------------------------------------------ physics
var rk4 = (f, h) => {
    let k1 = f(sx, sy, sz);
    let k2 = f(sx + h / 2 * k1[0], sy + h / 2 * k1[1], sz + h / 2 * k1[2]);
    let k3 = f(sx + h / 2 * k2[0], sy + h / 2 * k2[1], sz + h / 2 * k2[2]);
    let k4 = f(sx + h * k3[0], sy + h * k3[1], sz + h * k3[2]);
    sx += h / 6 * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
    sy += h / 6 * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
    sz += h / 6 * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
}

var tick = (elapsedTime, multiplier) => {
    let z = zoo[current];
    let steps = Math.max(1, Math.round(z[5] * animSpeed));
    for (let i = 0; i < steps; ++i) rk4(z[2], z[4]);

    // safety net (like Chaos Theory): restart on the attractor if the point ever strays far outside the known box
    let out = false;
    let pos = [sx, sy, sz];
    for (let k = 0; k < 3; ++k) {
        let c = (z[6][k] + z[7][k]) / 2, h = (z[7][k] - z[6][k]) * 2.5;
        if (!(Math.abs(pos[k] - c) <= h)) out = true;
    }
    if (out) { sx = z[3][0]; sy = z[3][1]; sz = z[3][2]; }

    let d = z[2](sx, sy, sz);
    lastD = [d[0] / z[8], d[1] / z[8], d[2] / z[8]];
    if (spinOn) spin += 0.003 * animSpeed;

    if (c1.level > 0) {
        let dt = BigNumber.from(elapsedTime * multiplier);
        let bonus = theory.publicationMultiplier;
        let v = (getC3(c3.level).pow(getExp(c3Exp)) * BigNumber.from(lastD[0] * lastD[0]) +
                 getC4(c4.level).pow(getExp(c4Exp)) * BigNumber.from(lastD[1] * lastD[1]) +
                 getC5(c5.level).pow(getExp(c5Exp)) * BigNumber.from(lastD[2] * lastD[2])).sqrt();
        let income = bonus * getC1(c1.level) * getC2(c2.level) * BigNumber.from(z[9]) * v / BigNumber.TEN;
        currency.value += dt * income;
        smartIncome = smartIncome * BigNumber.from(0.95) + income * BigNumber.from(0.05);
    }
    let wantPublish = smartTick(elapsedTime * multiplier);
    theory.invalidateTertiaryEquation();
    if (wantPublish) theory.publish();
}

var smartTargets = () => {
    let w = [getC3(c3.level).pow(getExp(c3Exp)) * BigNumber.from(0.33),
             getC4(c4.level).pow(getExp(c4Exp)) * BigNumber.from(0.33),
             getC5(c5.level).pow(getExp(c5Exp)) * BigNumber.from(0.33)];
    let total = w[0] + w[1] + w[2];
    // sqrt of a weighted sum: raising one weight by factor b multiplies the sum by 1 + (b - 1) * share
    let g = (i, b, e) => Math.sqrt(1 + (Math.pow(b, e) - 1) * (w[i] / total).toNumber());
    let g1 = c1.level == 0 ? 2 : (getC1(c1.level + 1) / getC1(c1.level)).toNumber();
    return [[c1, g1], [c2, 2], [c3, g(0, 3, getExp(c3Exp))], [c4, g(1, 5, getExp(c4Exp))], [c5, g(2, 7, getExp(c5Exp))]];
}

// ------------------------------------------------------------------ graph & equations
var get3DGraphPoint = () => {
    let z = zoo[current];
    let ext = Math.max(z[7][0] - z[6][0], z[7][1] - z[6][1], z[7][2] - z[6][2]);
    let sc = 1.9 / ext;
    let x = (sx - (z[6][0] + z[7][0]) / 2) * sc;
    let y = (sy - (z[6][1] + z[7][1]) / 2) * sc;
    let h = (sz - (z[6][2] + z[7][2]) / 2) * sc;
    let c = Math.cos(spin), s = Math.sin(spin);
    // the game's graph uses y as "up": show each attractor's z axis vertically, spinning around it
    return new Vector3(c * x - s * y, h, s * x + c * y);
}

var expStr = (ms) => ms.level > 0 ? "^{" + getExp(ms).toFixed(2) + "}" : "";
var getPrimaryEquation = () => {
    theory.primaryEquationHeight = 45;
    return "\\dot{\\rho}=\\frac{c_1c_2m_i}{10}\\sqrt{c_3" + expStr(c3Exp) + "\\hat{\\dot{x}}^2+c_4" + expStr(c4Exp) + "\\hat{\\dot{y}}^2+c_5" + expStr(c5Exp) + "\\hat{\\dot{z}}^2}";
}

var getSecondaryEquation = () => {
    theory.secondaryEquationHeight = 70;
    return zoo[current][1] + "\\\\m_i=" + zoo[current][9] + ",\\;" + theory.latexSymbol + "=\\max\\rho";
}

var getTertiaryEquation = () => "\\begin{matrix}x=" + sx.toFixed(2) + ",&y=" + sy.toFixed(2) + ",&z=" + sz.toFixed(2) + "\\end{matrix}";

var getQuaternaryEntries = () => {
    if (quaternaryEntries.length == 0) {
        quaternaryEntries.push(new QuaternaryEntry("\\hat{\\dot{x}}", null));
        quaternaryEntries.push(new QuaternaryEntry("\\hat{\\dot{y}}", null));
        quaternaryEntries.push(new QuaternaryEntry("\\hat{\\dot{z}}", null));
    }
    for (let k = 0; k < 3; ++k) quaternaryEntries[k].value = lastD[k].toFixed(2);
    return quaternaryEntries;
}

// ------------------------------------------------------------------ overlay: specimen name card + settings
var nameLabel = ui.createLatexLabel({
    text: () => "\\(\\text{" + zoo[current][0] + "}\\)", fontSize: 14,
    horizontalOptions: LayoutOptions.END, verticalOptions: LayoutOptions.START,
    horizontalTextAlignment: TextAlignment.END, margin: new Thickness(0, 6, 10, 0),
    textColor: Color.TEXT_MEDIUM, isVisible: () => showLabel
});

var createSettingsPopup = () => {
    let speedSlider = ui.createSlider({
        minimum: -2, maximum: 2, value: Math.log2(animSpeed),
        onValueChanged: () => { animSpeed = Math.pow(2, Math.round(speedSlider.value * 4) / 4); }
    });
    let spinSwitch = ui.createSwitch({ isToggled: spinOn, column: 1, row: 0, onToggled: () => { spinOn = spinSwitch.isToggled; Sound.playClick(); theory.clearGraph(); } });
    let labelSwitch = ui.createSwitch({ isToggled: showLabel, column: 1, row: 1, onToggled: () => { showLabel = labelSwitch.isToggled; Sound.playClick(); } });
    let popup = ui.createPopup({
        title: "Zoo Settings",
        content: ui.createStackLayout({
            children: [
                ui.createLatexLabel({ text: () => "Flow speed: \\(\\times" + animSpeed.toFixed(2) + "\\)", horizontalTextAlignment: TextAlignment.CENTER }),
                speedSlider,
                ui.createLatexLabel({ text: "Cosmetic only: income uses the normalised speed, not the playback rate.", fontSize: 11, horizontalTextAlignment: TextAlignment.CENTER, margin: new Thickness(0, 0, 0, 8) }),
                ui.createGrid({
                    columnDefinitions: ["1*", "auto"], rowDefinitions: ["auto", "auto"],
                    children: [
                        ui.createLatexLabel({ text: "Camera spin", column: 0, row: 0, verticalTextAlignment: TextAlignment.CENTER }), spinSwitch,
                        ui.createLatexLabel({ text: "Show specimen name", column: 0, row: 1, verticalTextAlignment: TextAlignment.CENTER }), labelSwitch
                    ]
                }),
                ui.createStackLayout({ children: smartSettingsRows() }),
                ui.createButton({ text: "Close", margin: new Thickness(0, 8, 0, 0), onClicked: () => popup.hide() })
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
    children: [settingsIcon, nameLabel]
});

//#include smart

// ------------------------------------------------------------------ publication / persistence
var getPublicationMultiplier = (tau) => tau.pow(0.2);
var getPublicationMultiplierFormula = (symbol) => "{" + symbol + "}^{0.2}";
var getTau = () => currency.value;

var prePublish = () => smartPrePublish();
var postPublish = () => { let z = zoo[current]; sx = z[3][0]; sy = z[3][1]; sz = z[3][2]; theory.clearGraph(); smartPostPublish(); }

var getInternalState = () => [sx, sy, sz, current, spin.toFixed(3), spinOn ? 1 : 0, animSpeed, showLabel ? 1 : 0, smartGetState()].join(" ");

var setInternalState = (s) => {
    let v = s.split(" ");
    let num = (i, def) => { let x = v.length > i ? parseFloat(v[i]) : NaN; return isNaN(x) ? def : x; };
    sx = num(0, 0.1); sy = num(1, 0); sz = num(2, 0);
    current = Math.max(0, Math.min(zoo.length - 1, Math.round(num(3, 0))));
    spin = num(4, 0);
    spinOn = num(5, 1) != 0;
    animSpeed = Math.min(4, Math.max(0.25, num(6, 1)));
    showLabel = num(7, 1) != 0;
    if (v.length > 8) smartSetState(v[8]);
}

var resume = () => { current = Math.min(current, specimenMs.level); visited[current] = true; }

init();
visited[0] = true;
