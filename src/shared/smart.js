// Adaptive Auto-Buyer.
// The host theory must define:
//   smartTargets(): array of [upgrade, gain] where gain is the income multiplier one more level gives (number > 1)
//   smartIncome:    BigNumber, current income per second (updated in tick)
// It plays the "active" strategy for you:
//   1. Payback buying: buy an upgrade only if cost / (income * (gain - 1)) < horizon.
//      The horizon is k * (time since publication), so purchases naturally stop ("coasting")
//      when a publication is near.
//   2. Marginal-value publishing: publish once the instantaneous growth rate of log10(next multiplier)
//      falls below its average since the last publication.
//   3. Learning: k and the publish strictness are chosen by two epsilon-greedy bandits. Each publication is one episode, scored by
//      log10(tau) gained per hour relative to a running baseline.
var smartUpgrade = null;
var smartOn = true;
var smartPublish = true;
var smartArms = [0.05, 0.15, 0.4, 1, 2.5];
var smartValue = [0, 0, 0, 0, 0];
var smartCount = [0, 0, 0, 0, 0];
var smartArm = 2;
var smartEpisodes = 0;
var smartEpTime = 0;
var smartBaseline = 0;
var smartSampleT = 0;
var smartSampleLm = 0;
var smartInstRate = 1e9;
var smartLastRate = 0;
var smartBoughtThisEp = 0;
var smartRng = 12345;
// second bandit: how strict the publish rule is. Publish when the instantaneous rate falls below
// slack * average rate (smaller = wait longer, which suits theories where publishing resets a slow-growing variable)
var smartSlackArms = [0.25, 0.5, 1];
var smartSlackValue = [0, 0, 0];
var smartSlackCount = [0, 0, 0];
var smartSlackArm = 1;
var smartPubSlack = 0.5;

var smartRandom = () => { smartRng = (smartRng * 1103515245 + 12345) % 2147483648; return smartRng / 2147483648; }

var createSmartUpgrade = (id, cost) => {
    smartUpgrade = theory.createPermanentUpgrade(id, currency, new ConstantCost(cost));
    smartUpgrade.maxLevel = 1;
    smartUpgrade.description = "Adaptive Auto-Buyer";
    smartUpgrade.info = "Learns when to buy and when to publish (toggle in the settings icon)";
    smartUpgrade.boughtOrRefunded = (_) => smartResetEpisode();
}

var smartActive = () => smartUpgrade != null && smartUpgrade.level > 0 && smartOn;
var smartLog10 = (x) => x > BigNumber.ZERO ? x.log10().toNumber() : 0;

var smartResetEpisode = () => {
    smartEpTime = 0;
    smartSampleT = 0;
    smartSampleLm = smartLog10(theory.getPublicationMultiplier(currency.value));
    smartInstRate = 1e9;
    smartBoughtThisEp = 0;
}

var smartChoose = (values, counts) => {
    for (let i = 0; i < values.length; ++i)
        if (counts[i] == 0) return i;
    if (smartRandom() < Math.max(0.05, 0.6 / Math.sqrt(1 + smartEpisodes))) return Math.floor(smartRandom() * values.length) % values.length;
    let best = 0;
    for (let i = 1; i < values.length; ++i)
        if (values[i] > values[best]) best = i;
    return best;
}

// call from prePublish: scores the episode that is ending (manual or automatic publication)
var smartPrePublish = () => {
    if (smartUpgrade == null || smartUpgrade.level == 0) return;
    let hours = Math.max(smartEpTime, 60) / 3600;
    let gain = smartLog10(theory.tau) - smartLog10(theory.tauPublished);
    let rate = Math.max(0, gain) / hours;
    smartLastRate = rate;
    if (smartOn && smartEpisodes > 0 && smartBaseline > 0) {
        let rel = rate / smartBaseline;
        smartCount[smartArm] += 1;
        let a = Math.max(0.25, 1 / smartCount[smartArm]);
        smartValue[smartArm] += a * (rel - smartValue[smartArm]);
        smartSlackCount[smartSlackArm] += 1;
        let b = Math.max(0.25, 1 / smartSlackCount[smartSlackArm]);
        smartSlackValue[smartSlackArm] += b * (rel - smartSlackValue[smartSlackArm]);
    }
    smartBaseline = smartBaseline == 0 ? rate : 0.7 * smartBaseline + 0.3 * rate;
    smartEpisodes += 1;
}

var smartPostPublish = () => {
    smartArm = smartChoose(smartValue, smartCount);
    smartSlackArm = smartChoose(smartSlackValue, smartSlackCount);
    smartPubSlack = smartSlackArms[smartSlackArm];
    smartResetEpisode();
}

var smartTick = (elapsedTime) => {
    smartEpTime += elapsedTime;
    let owned = smartUpgrade != null && smartUpgrade.level > 0;
    let targets = smartTargets();
    for (let i = 0; i < targets.length; ++i)
        targets[i][0].isAutoBuyable = !(owned && smartOn);
    if (!(owned && smartOn)) return false;

    // 1. payback buying
    let horizon = smartArms[smartArm] * Math.max(120, smartEpTime);
    for (let n = 0; n < 50; ++n) {
        let bestU = null;
        let bestPay = horizon;
        targets = smartTargets();
        for (let i = 0; i < targets.length; ++i) {
            let u = targets[i][0];
            let g = targets[i][1];
            if (!u.isAvailable || u.level >= u.maxLevel) continue;
            let cost = u.cost.getCost(u.level);
            if (cost > currency.value) continue;
            if (cost == BigNumber.ZERO) { bestU = u; break; }
            if (!(g > 1) || smartIncome <= BigNumber.ZERO) continue;
            let pay = (cost / (smartIncome * BigNumber.from(g - 1))).toNumber();
            if (pay < bestPay) { bestPay = pay; bestU = u; }
        }
        if (bestU == null) break;
        bestU.buy(1);
        smartBoughtThisEp += 1;
    }

    // 2. marginal-value publishing
    if (!smartPublish || !theory.isPublicationAvailable) return false;
    // growth is measured on rho itself: tau is max(rho), so it stalls whenever the buyer spends,
    // and a stalled tau would look like "growth has stopped" and trigger an early publish
    let lm = smartLog10(theory.getPublicationMultiplier(currency.value));
    let lm0 = smartLog10(theory.publicationMultiplier);
    if (smartLog10(theory.nextPublicationMultiplier) - lm0 <= Math.log10(1.5)) return false;
    let window = Math.max(20, smartEpTime / 25);
    if (smartEpTime - smartSampleT >= window) {
        smartInstRate = (lm - smartSampleLm) / (smartEpTime - smartSampleT);
        smartSampleT = smartEpTime;
        smartSampleLm = lm;
    }
    let avgRate = (lm - lm0) / Math.max(1, smartEpTime);
    return lm >= smartLog10(theory.nextPublicationMultiplier) - 1e-9 && smartEpTime > 120 && smartInstRate < smartPubSlack * avgRate;
}

var smartGetState = () => [smartOn ? 1 : 0, smartPublish ? 1 : 0, smartArm, smartEpisodes, smartEpTime.toFixed(1), smartBaseline,
    smartValue.join(","), smartCount.join(","), smartRng, smartSlackArm, smartSlackValue.join(","), smartSlackCount.join(",")].join(";");

var smartSetState = (s) => {
    let v = s.split(";");
    if (v.length < 9) return;
    let num = (x, def) => { let r = parseFloat(x); return isNaN(r) ? def : r; };
    smartOn = num(v[0], 1) != 0;
    smartPublish = num(v[1], 1) != 0;
    smartArm = Math.min(smartArms.length - 1, Math.max(0, Math.round(num(v[2], 2))));
    smartEpisodes = num(v[3], 0);
    smartEpTime = num(v[4], 0);
    smartBaseline = num(v[5], 0);
    let sv = v[6].split(","), sc = v[7].split(",");
    for (let i = 0; i < smartArms.length; ++i) { smartValue[i] = num(sv[i], 0); smartCount[i] = num(sc[i], 0); }
    smartRng = num(v[8], 12345);
    if (v.length >= 12) {
        smartSlackArm = Math.min(smartSlackArms.length - 1, Math.max(0, Math.round(num(v[9], 1))));
        let qv = v[10].split(","), qc = v[11].split(",");
        for (let i = 0; i < smartSlackArms.length; ++i) { smartSlackValue[i] = num(qv[i], 0); smartSlackCount[i] = num(qc[i], 0); }
    }
    smartPubSlack = smartSlackArms[smartSlackArm];
}

var smartSettingsRows = () => {
    if (smartUpgrade == null || smartUpgrade.level == 0)
        return [ui.createLatexLabel({ text: "Buy the Adaptive Auto-Buyer permanent upgrade to unlock learning.", fontSize: 11, horizontalTextAlignment: TextAlignment.CENTER, margin: new Thickness(0, 8, 0, 0) })];
    let onSwitch = ui.createSwitch({ isToggled: smartOn, column: 1, onToggled: () => { smartOn = onSwitch.isToggled; Sound.playClick(); } });
    let pubSwitch = ui.createSwitch({ isToggled: smartPublish, column: 1, row: 1, onToggled: () => { smartPublish = pubSwitch.isToggled; Sound.playClick(); } });
    return [
        ui.createGrid({
            margin: new Thickness(0, 8, 0, 0),
            columnDefinitions: ["1*", "auto"], rowDefinitions: ["auto", "auto"],
            children: [
                ui.createLatexLabel({ text: "Adaptive Auto-Buyer", column: 0, row: 0, verticalTextAlignment: TextAlignment.CENTER }), onSwitch,
                ui.createLatexLabel({ text: "Auto-publish (marginal-value rule)", column: 0, row: 1, verticalTextAlignment: TextAlignment.CENTER }), pubSwitch
            ]
        }),
        ui.createLatexLabel({
            fontSize: 11, horizontalTextAlignment: TextAlignment.CENTER,
            text: () => "Payback horizon \\(k=" + smartArms[smartArm] + "\\times\\) time since publish. " +
                "Episodes: " + smartEpisodes + ", last run: " + smartLastRate.toFixed(2) + " \\(\\log_{10}\\tau\\)/h.\\\\" +
                "Learned value per k: " + smartArms.map((k, i) => k + "\\(\\to\\)" + (smartCount[i] > 0 ? smartValue[i].toFixed(2) : "?")).join(", ") + "\\\\" +
                "Publish strictness " + smartPubSlack + ": " + smartSlackArms.map((k, i) => k + "\\(\\to\\)" + (smartSlackCount[i] > 0 ? smartSlackValue[i].toFixed(2) : "?")).join(", ")
        })
    ];
}
