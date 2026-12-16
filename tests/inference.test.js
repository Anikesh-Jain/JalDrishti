/**
 * JalDrishti: Suite 20 - Probable-Cause Inference Engine Tests
 *
 * Builds 24 hours of minute-resolution "normal" readings, then ramps the last
 * 30 minutes into each scenario from the cause/pattern table and asserts the
 * top hypothesis id. Also asserts data-quality guards and the sewage cap.
 */

const { TestContext } = require('./testContext');
const { analyse, RULES } = require('../backend/src/inference/impurityEngine');

const MIN = 60 * 1000;

const BASE = { pH: 7.3, turbidity: 0.5, tds: 250, temperature: 24 };

// Deterministic micro-jitter so a healthy fixture never looks like a frozen probe feed.
function jitter(i) {
  return {
    pH: Number((BASE.pH + ((i % 3) - 1) * 0.01).toFixed(3)),
    turbidity: Number((BASE.turbidity + (i % 2) * 0.01).toFixed(3)),
    tds: BASE.tds + (i % 3),
    temperature: Number((BASE.temperature + ((i % 2) - 0.5) * 0.05).toFixed(2))
  };
}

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

// Ramp the final `rampMinutes` readings towards the scenario target values.
function scenario(target, rampMinutes = 30, total = 1440) {
  return readings(total, (i) => {
    if (i > rampMinutes) return jitter(i);
    const w = (rampMinutes - i + 1) / rampMinutes; // 1 at the newest reading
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

    // Scenario table assertions (top hypothesis id)
    const cases = [
      ['acidic_discharge', { pH: 5.9, tds: 900, turbidity: 2.0 }],
      ['alkaline_discharge', { pH: 9.1, tds: 700 }],
      ['dissolved_salts', { tds: 1600 }],
      ['sewage', { turbidity: 6.0, tds: 700, pH: 6.9, temperature: 31 }],
      ['runoff', { turbidity: 7.0, tds: 150 }],
      ['pipe_sediment', { turbidity: 6.0 }],
      ['corrosive', { pH: 5.8, tds: 120 }]
    ];

    let caseIndex = 1;
    for (const [expectedId, target] of cases) {
      const result = analyse(scenario(target));
      ctx.assert(
        result.hypotheses.length > 0 && result.hypotheses[0].id === expectedId,
        `20.${caseIndex} Scenario ${expectedId} ranks "${expectedId}" as the top probable cause`
      );
      caseIndex++;
    }

    // Algal growth: pH high, warm, TDS steady. Afternoon factor cannot be forced here,
    // so assert algal appears among hypotheses when pH is high and TDS stable.
    const algal = analyse(scenario({ pH: 9.0 }));
    ctx.assert(
      algal.hypotheses.some((h) => h.id === 'algal'),
      '20.8 pH high with steady TDS lists "algal" among probable causes'
    );

    // 20.9 Sewage confidence cap never exceeds 0.70
    const sewageRule = RULES.find((r) => r.id === 'sewage');
    const worstSewage = analyse(scenario({ turbidity: 6.0, tds: 700, pH: 6.9, temperature: 31 }));
    const sewageHypothesis = worstSewage.hypotheses.find((h) => h.id === 'sewage');
    ctx.assert(
      sewageRule.cap === 0.7 && (!sewageHypothesis || sewageHypothesis.score <= 0.7),
      '20.9 Sewage hypothesis is capped at 0.70 (indirect evidence only)'
    );

    // 20.10 Every reported hypothesis carries label, level, evidence, and a lab-test next step
    const discharge = analyse(scenario({ pH: 5.9, tds: 900, turbidity: 2.0 }));
    ctx.assert(
      discharge.hypotheses.every((h) => h.label && h.level && Array.isArray(h.evidence) && typeof h.test === 'string'),
      '20.10 Each hypothesis includes label, confidence level, evidence list, and suggested lab test'
    );

    // 20.11 Frozen readings flag probe fault
    const frozen = analyse(
      readings(30, () => ({ pH: 7.2, turbidity: 0.6, tds: 240, temperature: 23 }))
    );
    ctx.assert(
      frozen.dataQuality.ok === false,
      '20.11 Frozen (zero-variance) readings return dataQuality.ok === false'
    );

    // 20.12 pH jump over 1.5 in one reading flags probe fault and returns no cause
    const jumpRows = readings(30, () => ({ pH: 7.2, turbidity: 0.6, tds: 240, temperature: 23 }));
    jumpRows[jumpRows.length - 1] = { ...jumpRows[jumpRows.length - 1], pH: 9.2 };
    const jump = analyse(jumpRows);
    ctx.assert(
      jump.dataQuality.ok === false && jump.hypotheses.length === 0,
      '20.12 Single-reading pH jump over 1.5 returns probe fault and no hypotheses'
    );

    // 20.13 TDS threefold jump flags probe fault
    const tdsJumpRows = readings(30, () => ({ pH: 7.2, turbidity: 0.6, tds: 240, temperature: 23 }));
    tdsJumpRows[tdsJumpRows.length - 1] = { ...tdsJumpRows[tdsJumpRows.length - 1], tds: 900 };
    const tdsJump = analyse(tdsJumpRows);
    ctx.assert(
      tdsJump.dataQuality.ok === false,
      '20.13 Threefold TDS change in one reading returns dataQuality.ok === false'
    );

    // 20.14 Too few readings returns no hypotheses without crashing
    const few = analyse([{ timestamp: ts(5), pH: 7, turbidity: 0.5, tds: 250, temperature: 24 }]);
    ctx.assert(few.hypotheses.length === 0, '20.14 Fewer than five readings returns no hypotheses');
  } finally {
    await ctx.teardown();
  }

  return { suite: ctx.suiteName, passed: ctx.passed, failed: ctx.failed };
}

if (require.main === module) {
  runInferenceSuite().then((res) => {
    TestContext.disconnectDb().then(() => {
      process.exit(res.failed > 0 ? 1 : 0);
    });
  });
}

module.exports = { runInferenceSuite };
