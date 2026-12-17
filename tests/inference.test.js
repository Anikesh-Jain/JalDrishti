/**
 * JalDrishti: Suite 20 - Probable-Cause Inference Engine Tests
 *
 * Builds 24 hours of normal readings (pH 7.35, turbidity 0.6, TDS 250, temp 22),
 * then ramps the last 30 minutes to each scenario and asserts the top cause id.
 */

const { TestContext } = require('./testContext');
const { analyse, RULES } = require('../backend/src/inference/impurityEngine');

const MIN = 60 * 1000;
// Stable baseline with tiny deterministic jitter so variance > 0
const BASE = { pH: 7.35, turbidity: 0.6, tds: 250, temperature: 22 };

function ts(minutesAgo) {
  return new Date(Date.now() - minutesAgo * MIN);
}

function readings(count, valueFn) {
  const rows = [];
  for (let i = count; i >= 1; i--) {
    rows.push({ timestamp: ts(i), ...valueFn(i) });
  }
  return rows;
}

// Add micro-jitter so the variance guard never flags healthy data as frozen
function jitter(i) {
  return {
    pH: Number((BASE.pH + ((i % 3) - 1) * 0.01).toFixed(3)),
    turbidity: Number((BASE.turbidity + (i % 2) * 0.01).toFixed(3)),
    tds: BASE.tds + (i % 3),
    temperature: Number((BASE.temperature + ((i % 2) - 0.5) * 0.05).toFixed(2))
  };
}

// Ramp the last `rampMinutes` towards target
function scenario(target, rampMinutes = 30, total = 1440) {
  return readings(total, (i) => {
    if (i > rampMinutes) return jitter(i);
    const w = (rampMinutes - i + 1) / rampMinutes;
    const mix = (a, b) => a + (b - a) * w;
    const from = jitter(i);
    return {
      pH: Number(mix(from.pH, target.pH ?? from.pH).toFixed(2)),
      turbidity: Number(mix(from.turbidity, target.turbidity ?? from.turbidity).toFixed(2)),
      tds: Math.round(mix(from.tds, target.tds ?? from.tds)),
      temperature: Number(mix(from.temperature, target.temperature ?? from.temperature).toFixed(1))
    };
  });
}

async function runInferenceSuite() {
  const ctx = new TestContext('Probable-Cause Inference');
  await ctx.setup();

  try {
    console.log('\n[SUITE 20: PROBABLE-CAUSE INFERENCE ENGINE]');

    // 20.1 Normal data yields no hypotheses
    const normal = analyse(readings(1440, (i) => jitter(i)));
    ctx.assert(
      normal.dataQuality.ok === true && normal.hypotheses.length === 0,
      '20.1 Normal 24-hour data returns zero probable-cause hypotheses'
    );

    // Scenario table (spec-specified)
    const cases = [
      ['acidic_discharge', { pH: 5.9, tds: 800, turbidity: 1.5 }],
      ['dissolved_salts',  { tds: 900 }],
      ['alkaline_discharge', { pH: 9.1, tds: 700 }],
      ['runoff',           { turbidity: 8, tds: 200 }],
      ['pipe_sediment',    { turbidity: 4 }],
      ['corrosive',        { pH: 6.0, tds: 80 }]
    ];

    let caseIndex = 2;
    for (const [expectedId, target] of cases) {
      const result = analyse(scenario(target));
      ctx.assert(
        result.hypotheses.length > 0 && result.hypotheses[0].id === expectedId,
        `20.${caseIndex} Scenario "${expectedId}" ranks first (got: ${result.hypotheses[0]?.id ?? 'none'})`
      );
      caseIndex++;
    }

    // 20.8 Sewage score cap <= 0.70
    const sewageRule = RULES.find((r) => r.id === 'sewage');
    ctx.assert(
      sewageRule.cap === 0.7,
      '20.8 Sewage hypothesis cap is set to 0.70 (indirect evidence only)'
    );

    // 20.9 Frozen readings → dataQuality.ok === false
    const frozen = analyse(
      Array.from({ length: 30 }, (_, i) => ({
        timestamp: ts(30 - i),
        pH: 7.2, turbidity: 0.6, tds: 240, temperature: 23
      }))
    );
    ctx.assert(
      frozen.dataQuality.ok === false,
      '20.9 20 identical readings trigger dataQuality.ok === false (frozen probe)'
    );

    // 20.10 pH jump over 1.5 → dataQuality.ok === false
    const jumpRows = Array.from({ length: 10 }, (_, i) => ({
      timestamp: ts(10 - i),
      pH: 7.2, turbidity: 0.6, tds: 240, temperature: 23
    }));
    jumpRows.push({ timestamp: ts(0), pH: 9.0, turbidity: 0.6, tds: 240, temperature: 23 });
    const jump = analyse(jumpRows);
    ctx.assert(
      jump.dataQuality.ok === false && jump.hypotheses.length === 0,
      '20.10 Single-reading pH jump > 1.5 returns probe fault and no hypotheses'
    );

    // 20.11 Fewer than 5 readings → no hypotheses, no crash
    const few = analyse([{ timestamp: ts(5), pH: 7, turbidity: 0.5, tds: 250, temperature: 22 }]);
    ctx.assert(few.hypotheses.length === 0, '20.11 Fewer than 5 readings returns no hypotheses');

    // 20.12 Every result carries required shape
    const discharge = analyse(scenario({ pH: 5.9, tds: 800, turbidity: 1.5 }));
    ctx.assert(
      discharge.hypotheses.every((h) => h.label && h.level && Array.isArray(h.evidence) && typeof h.test === 'string'),
      '20.12 Each hypothesis includes label, confidence level, evidence list, and suggested lab test'
    );

  } finally {
    await ctx.teardown();
  }

  return { suite: ctx.suiteName, passed: ctx.passed, failed: ctx.failed };
}

if (require.main === module) {
  runInferenceSuite().then((res) => {
    TestContext.disconnectDb().then(() => process.exit(res.failed > 0 ? 1 : 0));
  });
}

module.exports = { runInferenceSuite };
