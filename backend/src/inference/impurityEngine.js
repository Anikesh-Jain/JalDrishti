// Rule-based screening of probable contamination causes from pH, turbidity, TDS and temperature.
// It ranks likely CAUSE CATEGORIES. It cannot identify a specific chemical or organism.

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const high = (x, zero, full) => clamp01((x - zero) / (full - zero)); // 0 at `zero`, 1 at `full`
const low = (x, full, zero) => clamp01((zero - x) / (zero - full)); // 1 at `full`, 0 at `zero`
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const std = (a) => { const m = a.reduce((s, v) => s + v, 0) / a.length; return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length); };

function features(readings) {
  const cur = readings[readings.length - 1];
  const t = new Date(cur.timestamp).getTime();
  const nearest = (ms) => readings.reduce((b, r) => (Math.abs(new Date(r.timestamp) - (t - ms)) < Math.abs(new Date(b.timestamp) - (t - ms)) ? r : b));
  const ref = nearest(30 * 60000);
  const older = readings.filter((r) => t - new Date(r.timestamp) > 2 * 3600000);
  const base = older.length >= 30 ? older : readings;
  const baseTds = Math.max(1, median(base.map((r) => r.tds)));
  const baseTurb = Math.max(0.1, median(base.map((r) => r.turbidity)));
  const hourIST = (new Date(t).getUTCHours() + new Date(t).getUTCMinutes() / 60 + 5.5) % 24;
  const tdsRel = cur.tds / baseTds - 1;
  const dTdsRel = cur.tds / Math.max(1, ref.tds) - 1;
  const f = {
    pHLow: low(cur.pH, 6.0, 6.8), pHMildLow: low(cur.pH, 6.6, 7.4), pHHigh: high(cur.pH, 8.2, 8.8),
    pHNormal: 1 - Math.max(low(cur.pH, 6.5, 6.9), high(cur.pH, 8.3, 8.6)),
    turbHigh: high(cur.turbidity, 1, 5), turbMod: high(cur.turbidity, 0.8, 3),
    turbSpike: high((cur.turbidity - ref.turbidity) / baseTurb, 0.5, 3),
    tdsHigh: high(cur.tds, 450, 1000), tdsUp: high(tdsRel, 0.1, 0.5), tdsDown: high(-tdsRel, 0.05, 0.25),
    tdsStable: 1 - Math.max(high(Math.abs(tdsRel), 0.05, 0.2), 0),
    tdsLow: low(cur.tds, 100, 250), tempHigh: high(cur.temperature, 28, 34),
    afternoon: hourIST >= 11 && hourIST <= 18 ? 1 : 0, turbLow: 1 - high(cur.turbidity, 1, 2),
    sudden: Math.max(high(Math.abs(cur.pH - ref.pH), 0.2, 0.8), high(Math.abs(dTdsRel), 0.05, 0.3), high((cur.turbidity - ref.turbidity) / baseTurb, 0.5, 3))
  };
  return { cur, ref, f, baseTds };
}

function dataQuality(readings) {
  const cur = readings[readings.length - 1];
  const prev = readings[readings.length - 2];
  if (readings.length >= 20) {
    const w = readings.slice(-20);
    if (['pH', 'turbidity', 'tds', 'temperature'].every((k) => std(w.map((r) => r[k])) < 1e-9)) return { ok: false, reason: 'All readings are frozen. Possible stuck probe or data feed.' };
  }
  if (prev && Math.abs(cur.pH - prev.pH) > 1.5) return { ok: false, reason: 'pH jumped by more than 1.5 in one reading. Possible probe fault or air bubble.' };
  if (prev && prev.tds > 50 && (cur.tds < prev.tds * 0.3 || cur.tds > prev.tds * 3)) return { ok: false, reason: 'TDS changed more than threefold in one reading. Possible probe fault.' };
  return { ok: true, reason: null };
}

// [feature, weight, evidence text]; `gate` must pass, `cap` limits confidence because the evidence is indirect.
const RULES = [
  { id: 'acidic_discharge', label: 'Acidic industrial discharge or dissolved metal salts', cap: 0.9,
    gate: (f) => f.pHLow > 0.3 && f.tdsUp > 0.2,
    parts: [['pHLow', 0.4, 'pH is below the 6.5 limit'], ['tdsUp', 0.25, 'TDS is well above this station\'s normal level'], ['sudden', 0.2, 'the change was fast'], ['turbHigh', 0.15, 'turbidity is raised']],
    test: 'Lab test for heavy metals, sulphate and chloride; inspect upstream industrial outlets.' },
  { id: 'alkaline_discharge', label: 'Alkaline discharge (lime, cement, detergent or soda ash)', cap: 0.85,
    gate: (f) => f.pHHigh > 0.3 && f.tdsUp > 0.15,
    parts: [['pHHigh', 0.4, 'pH is above the 8.5 limit'], ['tdsUp', 0.3, 'TDS is above this station\'s normal level'], ['sudden', 0.2, 'the change was fast'], ['turbMod', 0.1, 'turbidity is slightly raised']],
    test: 'Check alkalinity, hardness and surfactants; look for construction or laundry outlets.' },
  { id: 'dissolved_salts', label: 'High dissolved salts (hard water, minerals or saline ingress)', cap: 0.85,
    gate: (f) => f.tdsHigh > 0.3,
    parts: [['tdsHigh', 0.45, 'TDS is above the 500 mg/L limit'], ['tdsUp', 0.15, 'TDS is above this station\'s normal level'], ['turbLow', 0.2, 'the water is still clear'], ['pHNormal', 0.2, 'pH is normal']],
    test: 'Measure conductivity, chloride, hardness and sodium to tell minerals from salt.' },
  { id: 'sewage', label: 'Sewage or organic contamination (indirect evidence)', cap: 0.7,
    gate: (f) => f.turbHigh > 0.3 && f.tdsUp > 0.2,
    parts: [['turbHigh', 0.25, 'turbidity is high'], ['tdsUp', 0.25, 'TDS is above normal'], ['pHMildLow', 0.2, 'pH is slightly acidic'], ['tempHigh', 0.15, 'water is warm'], ['sudden', 0.15, 'the change was fast']],
    test: 'Test for E. coli or coliforms, ammonia and BOD. These four sensors cannot confirm sewage.' },
  { id: 'runoff', label: 'Rain runoff or suspended silt', cap: 0.9,
    gate: (f) => f.turbHigh > 0.3 && f.tdsDown > 0.2,
    parts: [['turbHigh', 0.45, 'turbidity is high'], ['tdsDown', 0.25, 'TDS fell (dilution by rain)'], ['turbSpike', 0.2, 'turbidity rose quickly'], ['pHNormal', 0.1, 'pH is normal']],
    test: 'Check rainfall and inlet condition; let settle and retest.' },
  { id: 'pipe_sediment', label: 'Pipeline sediment or rust disturbed (flushing, supply restart)', cap: 0.75,
    gate: (f) => f.turbSpike > 0.3 && f.tdsUp < 0.15 && f.tdsDown < 0.15,
    parts: [['turbSpike', 0.35, 'turbidity jumped suddenly'], ['turbHigh', 0.25, 'turbidity is high'], ['tdsStable', 0.2, 'TDS did not change'], ['pHNormal', 0.2, 'pH is normal']],
    test: 'Check for recent valve work or supply restart; flush the line and recheck.' },
  { id: 'algal', label: 'Algal growth (daytime photosynthesis raises pH)', cap: 0.7,
    gate: (f) => f.pHHigh > 0.3 && f.tdsUp < 0.3,
    parts: [['pHHigh', 0.35, 'pH is high'], ['tempHigh', 0.2, 'water is warm'], ['afternoon', 0.15, 'it is afternoon, when pH peaks'], ['turbMod', 0.2, 'turbidity is slightly raised'], ['tdsStable', 0.1, 'TDS is steady']],
    test: 'Check chlorophyll-a and look for green colour; compare pH at dawn.' },
  { id: 'corrosive', label: 'Soft, acidic (corrosive) water that can leach metals from pipes', cap: 0.85,
    gate: (f) => f.pHLow > 0.3 && f.tdsUp < 0.1,
    parts: [['pHLow', 0.5, 'pH is below the 6.5 limit'], ['tdsLow', 0.35, 'TDS is low, so little buffering'], ['turbLow', 0.15, 'the water is clear']],
    test: 'Test for lead, copper and iron at the tap; check alkalinity.' }
];

const LEVELS = [[0.8, 'Strong indication'], [0.65, 'Likely'], [0.5, 'Possible']];

function analyse(readings) {
  if (!Array.isArray(readings) || readings.length < 5) return { dataQuality: { ok: true }, hypotheses: [], summary: 'Not enough readings yet.' };
  const quality = dataQuality(readings);
  if (!quality.ok) return { dataQuality: quality, hypotheses: [], summary: quality.reason };
  const { cur, f } = features(readings);
  const hypotheses = RULES.filter((r) => r.gate(f)).map((r) => {
    const total = r.parts.reduce((s, p) => s + p[1], 0);
    const raw = r.parts.reduce((s, [k, w]) => s + w * f[k], 0) / total;
    const score = Math.min(r.cap, raw);
    const level = (LEVELS.find(([min]) => score >= min) || [])[1];
    return { id: r.id, label: r.label, score: Number(score.toFixed(2)), level, test: r.test,
      evidence: r.parts.filter(([k]) => f[k] >= 0.5).map((p) => p[2]) };
  }).filter((h) => h.level).sort((a, b) => b.score - a.score).slice(0, 3);

  const warm = cur.temperature > 30 ? ' Warm water also speeds up microbial growth.' : '';
  return { dataQuality: quality, hypotheses,
    summary: hypotheses.length ? `Most likely: ${hypotheses[0].label}.${warm}` : 'No contamination pattern detected.' };
}

module.exports = { analyse, RULES, features, dataQuality };
