/**
 * JalDrishti: Suite 21 - Simulator, Public Overview & History Aggregation Tests
 */

const { TestContext, models, bcrypt, generateToken, mongoose } = require('./testContext');
const waterModel = require('../backend/src/simulator/waterModel');
const { confirm } = require('../backend/src/simulator/confirm');
const { tick } = require('../backend/src/simulator/simulatorService');

const PROFILE_NODE_IDS = Object.keys(waterModel.PROFILES);

async function runSimulatorSuite() {
  const ctx = new TestContext('Simulator & Public Overview');
  await ctx.setup();

  const suffix = `sim_${Date.now()}`;
  let adminUser, adminToken, citizenUser, citizenToken, simNode;

  try {
    console.log('\n[SUITE 21: SIMULATOR, PUBLIC OVERVIEW & HISTORY AGGREGATION]');

    const adminHash = await bcrypt.hash('Password123!', 10);
    adminUser = await models.User.create({
      name: 'Sim Admin',
      email: `admin_${suffix}@example.com`,
      passwordHash: adminHash,
      role: 'Admin'
    });
    adminToken = generateToken({ userId: adminUser._id.toString(), role: adminUser.role });

    const citizenHash = await bcrypt.hash('Password123!', 10);
    citizenUser = await models.User.create({
      name: 'Sim Citizen',
      email: `citizen_${suffix}@example.com`,
      passwordHash: citizenHash,
      role: 'Citizen'
    });
    citizenToken = generateToken({ userId: citizenUser._id.toString(), role: citizenUser.role });

    // 21.1 Pure water model step produces finite in-range values for every profile
    let allFinite = true;
    for (const nodeId of PROFILE_NODE_IDS) {
      let state = waterModel.initialState();
      const out = waterModel.step(nodeId, state, new Date(), () => 0.5);
      state = out.state;
      const v = out.values;
      const ok =
        Number.isFinite(v.pH) && v.pH >= 0 && v.pH <= 14 &&
        Number.isFinite(v.turbidity) && v.turbidity >= 0 &&
        Number.isFinite(v.tds) && v.tds >= 0 &&
        Number.isFinite(v.temperature);
      if (!ok) allFinite = false;
    }
    ctx.assert(allFinite, '21.1 Simulator water model emits finite in-range values for all four station profiles');

    // 21.2 Unknown node profile throws (no silent fabrication)
    let threw = false;
    try {
      waterModel.step('NODE-99-UNKNOWN', waterModel.initialState(), new Date(), () => 0.5);
    } catch {
      threw = true;
    }
    ctx.assert(threw, '21.2 Simulator refuses to generate readings for a node without a profile');

    // 21.3 Confirmation filter requires agreement across readings
    const evals = [
      { parameters: { pH: { evaluated: true, breach: true } } },
      { parameters: { pH: { evaluated: true, breach: true } } },
      { parameters: { pH: { evaluated: true, breach: true } } }
    ];
    const confirmed = confirm(evals, 3);
    ctx.assert(confirmed.parameters.pH.evaluated === true, '21.3 Alert confirmation keeps a breach agreed on by the last three readings');
    const partial = confirm(evals.slice(0, 2), 3);
    ctx.assert(partial.parameters.pH.evaluated === false, '21.3b Alert confirmation suppresses a breach without three agreeing readings');

    // 21.4 Simulator tick persists simulated readings and state
    const simNode = await models.SensorNode.findOneAndUpdate(
      { nodeId: 'NODE-01-INDORE-WARD12' },
      {
        $set: {
          nodeId: 'NODE-01-INDORE-WARD12',
          name: 'Station 1: Ward 12 supply point (test)',
          location: { latitude: 22.6841, longitude: 75.8672, address: 'Test' },
          status: 'Online'
        }
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    await models.Reading.deleteMany({ nodeId: 'NODE-01-INDORE-WARD12' });
    await models.SimState.deleteOne({ nodeId: 'NODE-01-INDORE-WARD12' });

    await tick();

    const simReadings = await models.Reading.find({ nodeId: 'NODE-01-INDORE-WARD12', source: 'simulator' })
      .sort({ timestamp: -1 })
      .limit(5);
    ctx.assert(simReadings.length > 0, '21.4 Simulator tick persists readings sourced as "simulator"');
    ctx.assert(
      simReadings.every((r) => r.source === 'simulator' && ['Safe', 'Caution', 'Unsafe'].includes(r.overallStatus)),
      '21.4b Persisted simulator readings carry a valid backend-computed status'
    );
    const simStateDoc = await models.SimState.findOne({ nodeId: 'NODE-01-INDORE-WARD12' });
    ctx.assert(Boolean(simStateDoc), '21.4c Simulator persists per-node simulation state for continuity');

    // 21.5 Public overview endpoint returns stations without authentication
    const overviewRes = await ctx.makeRequest({ path: '/api/public/overview' });
    ctx.assert(overviewRes.statusCode === 200 && Array.isArray(overviewRes.body?.stations), '21.5 Public overview returns HTTP 200 with a stations array');
    const overviewStation = (overviewRes.body.stations || []).find((s) => s.nodeId === 'NODE-01-INDORE-WARD12');
    ctx.assert(
      Boolean(overviewStation) &&
      overviewStation.latest &&
      typeof overviewStation.latest.pH === 'number' &&
      overviewStation.parameters &&
      overviewStation.insight &&
      Object.prototype.hasOwnProperty.call(overviewStation.insight, 'hypotheses'),
      '21.5b Overview station exposes latest reading, parameter statuses, and water insight without secrets'
    );

    // 21.6 History API aggregates 24h windows into at most 300 buckets
    const historyRes = await ctx.makeRequest({
      path: `/api/sensor/readings/history?range=24h&nodeId=NODE-01-INDORE-WARD12`,
      headers: { Authorization: `Bearer ${citizenToken}` }
    });
    ctx.assert(
      historyRes.statusCode === 200 &&
      historyRes.body.aggregated === true &&
      Array.isArray(historyRes.body.data) &&
      historyRes.body.data.length <= 300,
      '21.6 History API aggregates a 24-hour window into at most 300 averaged buckets'
    );

    // 21.7 Simulator admin control requires authentication, admin role, and a valid payload
    const unauthRes = await ctx.makeRequest({
      path: '/api/simulator/event',
      method: 'POST'
    }, { nodeId: 'NODE-01-INDORE-WARD12', type: 'rain' });
    ctx.assert(unauthRes.statusCode === 401, '21.7 Simulator event endpoint rejects unauthenticated requests with HTTP 401');

    const citizenRes = await ctx.makeRequest({
      path: '/api/simulator/event',
      method: 'POST',
      headers: { Authorization: `Bearer ${citizenToken}` }
    }, { nodeId: 'NODE-01-INDORE-WARD12', type: 'rain' });
    ctx.assert(citizenRes.statusCode === 403, '21.7b Simulator event endpoint rejects citizens with HTTP 403');

    const badBodyRes = await ctx.makeRequest({
      path: '/api/simulator/event',
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` }
    }, { nodeId: 'NODE-01-INDORE-WARD12', type: 'tsunami' });
    ctx.assert(badBodyRes.statusCode === 400, '21.7c Simulator event endpoint rejects unsupported event types with HTTP 400');

    const unknownNodeRes = await ctx.makeRequest({
      path: '/api/simulator/event',
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` }
    }, { nodeId: 'NODE-99-UNKNOWN', type: 'rain' });
    ctx.assert(unknownNodeRes.statusCode === 404, '21.7d Simulator event endpoint returns HTTP 404 for a station that is not running');

    const rainRes = await ctx.makeRequest({
      path: '/api/simulator/event',
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` }
    }, { nodeId: 'NODE-01-INDORE-WARD12', type: 'rain' });
    ctx.assert(rainRes.statusCode === 202, '21.7e Admin rain event accepted with HTTP 202 for a running station');
  } finally {
    if (adminUser) await models.User.deleteOne({ _id: adminUser._id });
    if (citizenUser) await models.User.deleteOne({ _id: citizenUser._id });
    if (simNode) await models.SensorNode.deleteOne({ _id: simNode._id });
    const simAlerts = await models.Alert.find({ nodeId: 'NODE-01-INDORE-WARD12' }).select('_id');
    const simAlertIds = simAlerts.map((a) => a._id);
    if (simAlertIds.length) {
      await models.Notification.deleteMany({ alertId: { $in: simAlertIds } });
    }
    await models.Alert.deleteMany({ nodeId: 'NODE-01-INDORE-WARD12' });
    await models.Reading.deleteMany({ nodeId: 'NODE-01-INDORE-WARD12' });
    await models.SimState.deleteOne({ nodeId: 'NODE-01-INDORE-WARD12' });
    await ctx.teardown();
  }

  return { suite: ctx.suiteName, passed: ctx.passed, failed: ctx.failed };
}

if (require.main === module) {
  runSimulatorSuite().then((res) => {
    TestContext.disconnectDb().then(() => {
      process.exit(res.failed > 0 ? 1 : 0);
    });
  });
}

module.exports = { runSimulatorSuite };
