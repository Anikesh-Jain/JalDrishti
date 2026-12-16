// Pure simulation model: no database, no clock reads. Levels are design choices, not measured data.
const DAY = 86400000;

const PROFILES = {
  'NODE-01-INDORE-WARD12':  { ph: 7.35, turbidity: 0.6, tds: 250, temp: 0,    discharge: false },
  'NODE-02-PIPLIYAPALA':    { ph: 7.20, turbidity: 0.7, tds: 310, temp: 0.4,  discharge: false },
  'NODE-03-KHAN-RIVER-DIV': { ph: 7.80, turbidity: 1.8, tds: 520, temp: 0.8,  discharge: true },
  'NODE-04-SIRPUR-WETLAND': { ph: 7.45, turbidity: 0.6, tds: 230, temp: -0.4, discharge: false }
};

function gaussian(rng) {
  return Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
}

// AR(1): wanders, but is always pulled back towards zero
function ar1(prev, tauMin, sigma, dtMin, rng) {
  const phi = Math.exp(-dtMin / tauMin);
  return phi * prev + sigma * Math.sqrt(1 - phi * phi) * gaussian(rng);
}

// Event strength 0..1: linear rise for 60 min, then exponential decay
function envelope(nowMs, startMs) {
  const m = (nowMs - startMs) / 60000;
  if (m < 0) return 0;
  return m < 60 ? m / 60 : Math.exp(-(m - 60) / 360);
}

const initialState = () => ({ ph: 0, turbidity: 0, tds: 0, temp: 0, events: [] });

function step(nodeId, state, date, rng = Math.random, dtMin = 1) {
  const p = PROFILES[nodeId];
  if (!p) throw new Error(`No simulator profile for ${nodeId}`);
  const now = date.getTime();

  const events = (state.events || []).filter((e) => now - e.start < DAY);
  const chance = (perDay) => rng() < (perDay * dtMin) / 1440;
  const monsoon = [5, 6, 7, 8].includes(date.getUTCMonth()); // June to September
  if (chance(monsoon ? 0.5 : 0.05)) events.push({ type: 'rain', start: now });
  if (p.discharge && chance(0.25)) events.push({ type: 'discharge', start: now });
  const level = (type) =>
    Math.min(1, events.filter((e) => e.type === type).reduce((s, e) => s + envelope(now, e.start), 0));
  const rain = level('rain');
  const discharge = level('discharge');

  const z = {
    ph: ar1(state.ph, 120, 0.06, dtMin, rng),
    turbidity: ar1(state.turbidity, 45, 0.15, dtMin, rng),
    tds: ar1(state.tds, 180, 8, dtMin, rng),
    temp: ar1(state.temp, 120, 0.2, dtMin, rng),
    events
  };

  const istHour = (date.getUTCHours() + date.getUTCMinutes() / 60 + 5.5) % 24;
  const daily = Math.sin((2 * Math.PI * (istHour - 9)) / 24); // peaks 15:00 IST
  const dayOfYear = Math.floor((now - Date.UTC(date.getUTCFullYear(), 0, 0)) / DAY);
  const season = 25 + 5 * Math.cos((2 * Math.PI * (dayOfYear - 135)) / 365);
  const fix = (v, d) => Number(v.toFixed(d));
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  return {
    state: z,
    values: {
      pH: fix(clamp(p.ph + 0.08 * daily + z.ph - 0.9 * discharge, 0, 14), 2),
      turbidity: fix(p.turbidity * Math.exp(z.turbidity) + 6 * rain + 3 * discharge, 2),
      tds: Math.round(Math.max(0, p.tds * (1 - 0.15 * rain) + z.tds + 300 * discharge)),
      temperature: fix(season + p.temp + 1.5 * daily + z.temp, 1)
    }
  };
}

module.exports = { PROFILES, initialState, step, envelope };
