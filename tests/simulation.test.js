/**
 * JalDrishti: Simulation Engine & Auto-Scheduler Verification Suite (Phase 2)
 */

const { TestContext, models, mongoose, bcrypt, generateToken } = require('./testContext');
const env = require('../backend/src/config/env');
const { VIRTUAL_STATIONS } = require('../backend/src/config/stations');
const simulationService = require('../backend/src/services/simulationService');
const simulationScheduler = require('../backend/src/services/simulationScheduler');

async function runSimulationSuite() {
  const ctx = new TestContext('Simulation Engine & Scheduler');
  await ctx.setup();

  const stationIds = VIRTUAL_STATIONS.map((s) => s.nodeId);
  let customTempThreshold = null;
  let apiAdminUser = null;
  let apiCitizenUser = null;

  try {
    console.log('\n[SUITE 20: SIMULATION ENGINE & AUTO-SCHEDULER]');

    // Clean only test artifacts for deterministic simulation assertions
    await models.DemoConfig.deleteMany({});
    await models.Reading.deleteMany({ nodeId: { $in: stationIds } });
    await models.Alert.deleteMany({ nodeId: { $in: stationIds } });
    await models.Notification.deleteMany({});
    await models.SensorNode.deleteMany({ nodeId: { $in: stationIds } });

    // Pre-insert a customized legacy-style node & custom threshold check to test non-destructive safety
    const customExistingUser = await models.User.create({
      name: 'Pre-Existing Prod Citizen',
      email: `sim_preserve_${Date.now()}@example.com`,
      passwordHash: 'preserved_prod_hash',
      role: 'Citizen',
      status: 'Active'
    });

    // 20.1 Configurable default simulation interval check (30 seconds)
    ctx.assert(
      env.SIMULATION_INTERVAL_MS === 30000,
      '20.1 Default simulation interval configured cleanly at 30000 ms (30s)'
    );

    // 20.2 Non-destructive startup initialization creates all 4 virtual stations
    const initResult = await simulationService.initializeSimulation();
    ctx.assert(
      initResult.stationCount >= 4 &&
      stationIds.every((id) => initResult.stations.some((s) => s.nodeId === id)),
      '20.2 Startup initialization prepares all 4 canonical virtual stations'
    );

    // Modify Station 1 custom name temporarily and re-run initializeSimulation to prove non-destructive preservation
    await models.SensorNode.updateOne(
      { nodeId: 'NODE-01-INDORE-WARD12' },
      { $set: { name: 'Custom Preserved Bilawali Station' } }
    );
    await simulationService.initializeSimulation();
    const preservedNode1 = await models.SensorNode.findOne({ nodeId: 'NODE-01-INDORE-WARD12' }).lean();
    const preservedUser = await models.User.findById(customExistingUser._id).lean();
    ctx.assert(
      preservedNode1.name === 'Custom Preserved Bilawali Station' &&
      preservedUser && preservedUser.passwordHash === 'preserved_prod_hash',
      '20.3 Re-running startup initialization preserves existing station customizations and users'
    );
    // Restore canonical Station 1 name
    await models.SensorNode.updateOne(
      { nodeId: 'NODE-01-INDORE-WARD12' },
      { $set: { name: VIRTUAL_STATIONS[0].name } }
    );
    await models.User.deleteOne({ _id: customExistingUser._id });

    // 20.4 Run single live simulation tick across all 4 stations
    const tick1 = await simulationService.runSimulationTick();
    ctx.assert(
      tick1.stationCount === 4 && tick1.generatedCount === 4,
      '20.4 Single simulation tick generates readings for all 4 virtual stations'
    );

    const dbReadings1 = await models.Reading.find({ nodeId: { $in: stationIds } }).lean();
    const hasExactly4ParamsAndNoDO = dbReadings1.every((r) =>
      typeof r.pH === 'number' &&
      typeof r.turbidity === 'number' &&
      typeof r.tds === 'number' &&
      typeof r.temperature === 'number' &&
      r.dissolvedOxygen === undefined &&
      r.source === 'simulated' &&
      r.scenario === 'normal'
    );
    ctx.assert(
      dbReadings1.length === 4 && hasExactly4ParamsAndNoDO,
      '20.5 Readings persisted in MongoDB with source="simulated", strictly 4 parameters, and no DO'
    );

    // 20.6 Smooth gradual variation across consecutive ticks (no abrupt jumps)
    const tick2 = await simulationService.runSimulationTick({
      timestamp: new Date(Date.now() + 30000)
    });
    const smoothDeltasOk = tick2.results.every((res2) => {
      const prev = tick1.results.find((r1) => r1.station.nodeId === res2.station.nodeId).reading;
      const curr = res2.reading;
      return (
        Math.abs(curr.pH - prev.pH) <= 0.16 &&
        Math.abs(curr.turbidity - prev.turbidity) <= 0.56 &&
        Math.abs(curr.tds - prev.tds) <= 18.5 &&
        Math.abs(curr.temperature - prev.temperature) <= 0.46
      );
    });
    ctx.assert(
      smoothDeltasOk,
      '20.6 Consecutive normal simulation ticks remain smooth without unrealistic jumps'
    );

    // Check normal baseline stays Safe without false alarms
    const normalAlertsCount = await models.Alert.countDocuments({ nodeId: { $in: stationIds }, status: 'Active' });
    ctx.assert(
      normalAlertsCount === 0,
      '20.7 Normal conditions keep all 4 stations Safe with zero active alerts'
    );

    // 20.8 Offline station should be skipped by automatic simulation tick
    await models.SensorNode.updateOne({ nodeId: 'NODE-04-SIRPUR-WETLAND' }, { $set: { status: 'Offline' } });
    const tickWithOffline = await simulationService.runSimulationTick();
    ctx.assert(
      tickWithOffline.generatedCount === 3,
      '20.8 Automatic simulation tick skips stations marked Offline'
    );
    await models.SensorNode.updateOne({ nodeId: 'NODE-04-SIRPUR-WETLAND' }, { $set: { status: 'Online' } });

    // 20.9 Scenario: Monsoon Runoff -> Turbidity HIGH breach + Alert + Notification
    await simulationService.setStationScenario('NODE-01-INDORE-WARD12', 'monsoon_runoff');
    let monsoonReading = null;
    for (let i = 0; i < 4; i++) {
      const step = await simulationService.generateAndPersistReading('NODE-01-INDORE-WARD12', {
        timestamp: new Date(Date.now() + (i + 2) * 30000)
      });
      monsoonReading = step.reading;
    }
    const monsoonAlert = await models.Alert.findOne({
      nodeId: 'NODE-01-INDORE-WARD12',
      parameter: 'turbidity',
      direction: 'HIGH',
      status: 'Active'
    }).lean();
    const monsoonNotif = monsoonAlert
      ? await models.Notification.findOne({ alertId: monsoonAlert._id }).lean()
      : null;

    ctx.assert(
      monsoonReading.turbidity > 5.0 &&
      monsoonReading.overallStatus === 'Unsafe' &&
      monsoonReading.scenario === 'monsoon_runoff' &&
      Boolean(monsoonAlert) &&
      Boolean(monsoonNotif),
      '20.9 Monsoon runoff scenario elevates turbidity smoothly, triggers Alert & Notification'
    );

    // 20.10 Scenario: Recovery to normal resolves monsoon alert gradually
    const recoveryReq = await simulationService.setStationScenario('NODE-01-INDORE-WARD12', 'recovery');
    let recoveryTransitionSeen = false;
    for (let i = 0; i < 8; i++) {
      const step = await simulationService.generateAndPersistReading('NODE-01-INDORE-WARD12', {
        timestamp: new Date(Date.now() + (i + 10) * 30000)
      });
      if (step.reading.scenario === 'recovery') {
        recoveryTransitionSeen = true;
      }
    }
    const resolvedMonsoonAlert = await models.Alert.findById(monsoonAlert._id).lean();
    ctx.assert(
      recoveryReq.activeScenario === 'normal' &&
      recoveryTransitionSeen &&
      resolvedMonsoonAlert.status === 'Resolved' &&
      Boolean(resolvedMonsoonAlert.resolvedAt),
      '20.10 Recovery scenario transitions readings smoothly back to baseline and resolves active Alert'
    );

    // 20.11 Scenario: Industrial Effluent on Station 3 triggers TDS + pH + Turbidity alerts
    await simulationService.setStationScenario('NODE-03-KHAN-RIVER-DIV', 'industrial_effluent');
    for (let i = 0; i < 4; i++) {
      await simulationService.generateAndPersistReading('NODE-03-KHAN-RIVER-DIV', {
        timestamp: new Date(Date.now() + (i + 20) * 30000)
      });
    }
    const effluentAlerts = await models.Alert.find({
      nodeId: 'NODE-03-KHAN-RIVER-DIV',
      status: 'Active'
    }).lean();
    const effluentParams = effluentAlerts.map((a) => a.parameter);
    ctx.assert(
      effluentParams.includes('tds') &&
      effluentParams.includes('pH') &&
      effluentParams.includes('turbidity'),
      '20.11 Industrial effluent triggers high TDS, alkaline pH, and high turbidity breaches'
    );
    await simulationService.setStationScenario('NODE-03-KHAN-RIVER-DIV', 'recovery');
    for (let i = 0; i < 8; i++) {
      await simulationService.generateAndPersistReading('NODE-03-KHAN-RIVER-DIV', {
        timestamp: new Date(Date.now() + (i + 30) * 30000)
      });
    }

    // 20.12 Scenario: Temperature Spike (using temperature_spike alias)
    const tempAliasRes = await simulationService.setStationScenario('NODE-02-PIPLIYAPALA', 'temperature_spike');
    let tempSpikeReading = null;
    for (let i = 0; i < 6; i++) {
      const step = await simulationService.generateAndPersistReading('NODE-02-PIPLIYAPALA', {
        timestamp: new Date(Date.now() + (i + 40) * 30000)
      });
      tempSpikeReading = step.reading;
    }
    const tempAlert = await models.Alert.findOne({
      nodeId: 'NODE-02-PIPLIYAPALA',
      parameter: 'temperature',
      direction: 'HIGH',
      status: 'Active'
    }).lean();
    ctx.assert(
      tempAliasRes.activeScenario === 'thermal_spike' &&
      tempSpikeReading.temperature > 40.0 &&
      Boolean(tempAlert),
      '20.12 Temperature spike scenario (alias supported) crosses 40°C threshold and raises alert'
    );
    await simulationService.setStationScenario('NODE-02-PIPLIYAPALA', 'normal');
    for (let i = 0; i < 6; i++) {
      await simulationService.generateAndPersistReading('NODE-02-PIPLIYAPALA', {
        timestamp: new Date(Date.now() + (i + 50) * 30000)
      });
    }

    // 20.13 Scenario: Algal Bloom (using algal_bloom alias)
    const algaeAliasRes = await simulationService.setStationScenario('NODE-04-SIRPUR-WETLAND', 'algal_bloom');
    for (let i = 0; i < 4; i++) {
      await simulationService.generateAndPersistReading('NODE-04-SIRPUR-WETLAND', {
        timestamp: new Date(Date.now() + (i + 60) * 30000)
      });
    }
    const algaeAlerts = await models.Alert.find({
      nodeId: 'NODE-04-SIRPUR-WETLAND',
      status: 'Active'
    }).lean();
    ctx.assert(
      algaeAliasRes.activeScenario === 'algae_bloom' &&
      algaeAlerts.some((a) => a.parameter === 'pH') &&
      algaeAlerts.some((a) => a.parameter === 'turbidity'),
      '20.13 Algal bloom scenario (alias supported) breaches pH and turbidity with active alerts'
    );
    await simulationService.setStationScenario('NODE-04-SIRPUR-WETLAND', 'recovery');
    for (let i = 0; i < 6; i++) {
      await simulationService.generateAndPersistReading('NODE-04-SIRPUR-WETLAND', {
        timestamp: new Date(Date.now() + (i + 70) * 30000)
      });
    }

    // 20.14 Historical backfill populates missing slots without duplicating on repeat runs
    await models.Reading.deleteMany({ nodeId: { $in: stationIds } });
    // Pre-insert a manual historical reading inside the window to ensure it is preserved and slot not duplicated
    const fixedNow = new Date();
    const preservedManualTs = new Date(fixedNow.getTime() - 3 * 60 * 60 * 1000);
    const manualDoc = await models.Reading.create({
      nodeId: 'NODE-01-INDORE-WARD12',
      pH: 7.42,
      turbidity: 1.5,
      tds: 248,
      temperature: 23.5,
      source: 'manual',
      scenario: 'normal',
      timestamp: preservedManualTs
    });

    const bf1 = await simulationService.backfillHistoricalReadings({
      hours: 6,
      stepMinutes: 60,
      now: fixedNow
    });
    const countAfterBf1 = await models.Reading.countDocuments({ nodeId: { $in: stationIds } });

    // Re-run backfill immediately with identical window -> 0 duplicates should be inserted
    const bf2 = await simulationService.backfillHistoricalReadings({
      hours: 6,
      stepMinutes: 60,
      now: fixedNow
    });
    const countAfterBf2 = await models.Reading.countDocuments({ nodeId: { $in: stationIds } });
    const manualStillExists = await models.Reading.findById(manualDoc._id).lean();

    ctx.assert(
      bf1.insertedCount > 0 &&
      bf2.insertedCount === 0 &&
      countAfterBf1 === countAfterBf2 &&
      Boolean(manualStillExists) && manualStillExists.source === 'manual',
      '20.14 Historical backfill fills empty time slots cleanly and produces 0 duplicates on re-run'
    );

    // 20.15 Retention cleanup removes ONLY old simulated readings while preserving manual/seed data
    const fortyDaysAgo = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);
    await models.Reading.insertMany([
      {
        nodeId: 'NODE-01-INDORE-WARD12',
        pH: 7.3,
        turbidity: 1.4,
        tds: 240,
        temperature: 23.0,
        source: 'simulated',
        timestamp: fortyDaysAgo
      },
      {
        nodeId: 'NODE-01-INDORE-WARD12',
        pH: 7.31,
        turbidity: 1.41,
        tds: 241,
        temperature: 23.1,
        source: 'seed',
        timestamp: fortyDaysAgo
      }
    ]);
    const retentionRes = await simulationService.enforceRetentionPolicy({ retentionDays: 30, maxPerNode: 500 });
    const remainingOldSim = await models.Reading.countDocuments({
      source: 'simulated',
      timestamp: { $lt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
    });
    const remainingOldSeed = await models.Reading.countDocuments({
      source: 'seed',
      timestamp: { $lt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
    });
    ctx.assert(
      retentionRes.deletedByAge >= 1 && remainingOldSim === 0 && remainingOldSeed === 1,
      '20.15 Retention policy prunes old source="simulated" readings while preserving seed & manual records'
    );

    // 20.16 Scheduler test-mode guard prevents accidental background startup in automated tests
    simulationScheduler.stop();
    simulationScheduler.resetStats();
    const blockedInTest = await simulationScheduler.start();
    ctx.assert(
      simulationScheduler.shouldAutoStart() === false &&
      blockedInTest.started === false &&
      blockedInTest.reason === 'disabled_in_test',
      '20.16 Scheduler automatically stays disabled during automated tests unless explicitly enabled'
    );

    // 20.17 Explicit scheduler start runs periodic ticks and stops cleanly
    const countBeforeSched = await models.Reading.countDocuments({ nodeId: { $in: stationIds } });
    const startedSched = await simulationScheduler.start({
      force: true,
      intervalMs: 120,
      backfill: false,
      retention: false,
      runInitialTick: true
    });
    await new Promise((resolve) => setTimeout(resolve, 320));
    const schedStatus = simulationScheduler.getStatus();
    const stopRes = simulationScheduler.stop();
    const countAfterSched = await models.Reading.countDocuments({ nodeId: { $in: stationIds } });

    ctx.assert(
      startedSched.started === true &&
      schedStatus.tickCount >= 2 &&
      countAfterSched >= countBeforeSched + 8 &&
      stopRes.stopped === true &&
      simulationScheduler.getStatus().isRunning === false,
      '20.17 Forced scheduler runs periodic 4-station ticks cleanly and stops without dangling timers'
    );

    // 20.18 Simulation Management REST APIs (Admin-only, RBAC, Validation, Persistence)
    const apiSuffix = Date.now();
    const passHash = await bcrypt.hash('Password123!', 10);
    apiAdminUser = await models.User.create({
      name: 'Sim API Admin',
      email: `sim_admin_${apiSuffix}@example.com`,
      passwordHash: passHash,
      role: 'Admin'
    });
    apiCitizenUser = await models.User.create({
      name: 'Sim API Citizen',
      email: `sim_citizen_${apiSuffix}@example.com`,
      passwordHash: passHash,
      role: 'Citizen'
    });
    const adminToken = generateToken({ userId: apiAdminUser._id.toString(), role: 'Admin' });
    const citizenToken = generateToken({ userId: apiCitizenUser._id.toString(), role: 'Citizen' });

    const unauthStatus = await ctx.makeRequest({ path: '/api/simulation/status' });
    const unauthStations = await ctx.makeRequest({ path: '/api/simulation/stations' });
    const unauthScenarios = await ctx.makeRequest({ path: '/api/simulation/scenarios' });
    const unauthTrigger = await ctx.makeRequest({
      path: '/api/simulation/stations/NODE-01-INDORE-WARD12/scenario',
      method: 'POST'
    }, { scenario: 'monsoon_runoff' });
    ctx.assert(
      unauthStatus.statusCode === 401 &&
      unauthStations.statusCode === 401 &&
      unauthScenarios.statusCode === 401 &&
      unauthTrigger.statusCode === 401,
      '20.18 Unauthenticated requests to /api/simulation/* rejected with HTTP 401'
    );

    const citStatus = await ctx.makeRequest({ path: '/api/simulation/status', headers: { Authorization: `Bearer ${citizenToken}` } });
    const citStations = await ctx.makeRequest({ path: '/api/simulation/stations', headers: { Authorization: `Bearer ${citizenToken}` } });
    const citScenarios = await ctx.makeRequest({ path: '/api/simulation/scenarios', headers: { Authorization: `Bearer ${citizenToken}` } });
    const citTrigger = await ctx.makeRequest({
      path: '/api/simulation/stations/NODE-01-INDORE-WARD12/scenario',
      method: 'POST',
      headers: { Authorization: `Bearer ${citizenToken}` }
    }, { scenario: 'monsoon_runoff' });
    const citTick = await ctx.makeRequest({
      path: '/api/simulation/tick',
      method: 'POST',
      headers: { Authorization: `Bearer ${citizenToken}` }
    });
    ctx.assert(
      citStatus.statusCode === 403 &&
      citStations.statusCode === 403 &&
      citScenarios.statusCode === 403 &&
      citTrigger.statusCode === 403 &&
      citTick.statusCode === 403,
      '20.19 Citizen role strictly denied access (HTTP 403) across all /api/simulation/* endpoints'
    );

    const admStatus = await ctx.makeRequest({ path: '/api/simulation/status', headers: { Authorization: `Bearer ${adminToken}` } });
    const admStatusStr = JSON.stringify(admStatus.body || {});
    ctx.assert(
      admStatus.statusCode === 200 &&
      admStatus.body?.success === true &&
      typeof admStatus.body?.data?.scheduler?.intervalMs === 'number' &&
      Array.isArray(admStatus.body?.data?.stations) &&
      admStatus.body.data.stations.length === 4 &&
      Array.isArray(admStatus.body?.data?.availableScenarios) &&
      !admStatusStr.includes('deviceKeyHash') &&
      !admStatusStr.includes('JWT_SECRET') &&
      !admStatusStr.includes('GEMINI_API_KEY'),
      '20.20 Admin GET /api/simulation/status returns scheduler, 4 stations, scenarios, and no secrets'
    );

    const admStations = await ctx.makeRequest({ path: '/api/simulation/stations', headers: { Authorization: `Bearer ${adminToken}` } });
    const allStationsSafe4Param = Array.isArray(admStations.body?.data) &&
      admStations.body.data.length === 4 &&
      admStations.body.data.every((s) =>
        s.simulationProfile &&
        typeof s.simulationProfile.activeScenario === 'string' &&
        (!s.latestReading || s.latestReading.dissolvedOxygen === undefined)
      );
    ctx.assert(
      admStations.statusCode === 200 && allStationsSafe4Param,
      '20.21 Admin GET /api/simulation/stations returns 4 virtual stations with active scenarios and 4-param readings'
    );

    const admScenarios = await ctx.makeRequest({ path: '/api/simulation/scenarios', headers: { Authorization: `Bearer ${adminToken}` } });
    const scenarioKeys = (admScenarios.body?.data || []).map((s) => s.key);
    ctx.assert(
      admScenarios.statusCode === 200 &&
      ['normal', 'monsoon_runoff', 'industrial_effluent', 'thermal_spike', 'algae_bloom', 'recovery'].every((k) => scenarioKeys.includes(k)),
      '20.22 Admin GET /api/simulation/scenarios returns all standardized environmental scenario definitions'
    );

    const badNodeFormat = await ctx.makeRequest({
      path: '/api/simulation/stations/!!invalid!!/scenario',
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` }
    }, { scenario: 'normal' });
    const unknownNode = await ctx.makeRequest({
      path: '/api/simulation/stations/NODE-UNKNOWN-999/scenario',
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` }
    }, { scenario: 'normal' });
    const badScenario = await ctx.makeRequest({
      path: '/api/simulation/stations/NODE-01-INDORE-WARD12/scenario',
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` }
    }, { scenario: 'radioactive_spill' });
    const objectScenario = await ctx.makeRequest({
      path: '/api/simulation/stations/NODE-01-INDORE-WARD12/scenario',
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` }
    }, { scenario: { $ne: '' } });
    ctx.assert(
      badNodeFormat.statusCode === 400 &&
      unknownNode.statusCode === 404 &&
      badScenario.statusCode === 400 &&
      objectScenario.statusCode === 400,
      '20.23 Simulation scenario API strictly rejects invalid nodeId format (400), unknown station (404), and invalid/object scenario (400)'
    );

    const apiTriggerMonsoon = await ctx.makeRequest({
      path: '/api/simulation/stations/NODE-01-INDORE-WARD12/scenario',
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` }
    }, { scenario: 'monsoon_runoff' });
    const dbNodeAfterTrigger = await models.SensorNode.findOne({ nodeId: 'NODE-01-INDORE-WARD12' }).lean();
    ctx.assert(
      apiTriggerMonsoon.statusCode === 200 &&
      apiTriggerMonsoon.body?.data?.activeScenario === 'monsoon_runoff' &&
      dbNodeAfterTrigger?.simulationProfile?.activeScenario === 'monsoon_runoff' &&
      apiTriggerMonsoon.body?.data?.latestReading?.source === 'simulated',
      '20.24 Admin POST /api/simulation/stations/:nodeId/scenario persists activeScenario and updates simulated reading'
    );

    const apiTriggerRecovery = await ctx.makeRequest({
      path: '/api/simulation/stations/NODE-01-INDORE-WARD12/scenario',
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` }
    }, { scenario: 'recovery' });
    ctx.assert(
      apiTriggerRecovery.statusCode === 200 &&
      apiTriggerRecovery.body?.data?.isRecoveryAction === true &&
      apiTriggerRecovery.body?.data?.activeScenario === 'normal',
      '20.25 Admin scenario API supports recovery back to normal baseline'
    );

    const apiManualTick = await ctx.makeRequest({
      path: '/api/simulation/tick',
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    ctx.assert(
      apiManualTick.statusCode === 200 &&
      apiManualTick.body?.data?.generatedCount === 4 &&
      Array.isArray(apiManualTick.body?.data?.readings) &&
      apiManualTick.body.data.readings.length === 4,
      '20.26 Admin POST /api/simulation/tick generates 4-station readings after hardware removal'
    );

    // 20.27 Scheduler refuses start when MongoDB is disconnected
    await mongoose.disconnect();
    const blockedNoDb = await simulationScheduler.start({ force: true });
    ctx.assert(
      blockedNoDb.started === false && blockedNoDb.reason === 'db_not_connected',
      '20.27 Scheduler strictly refuses to start when MongoDB is disconnected'
    );
  } finally {
    simulationScheduler.stop();
    if (mongoose.connection.readyState === 1) {
      if (apiAdminUser) await models.User.deleteOne({ _id: apiAdminUser._id });
      if (apiCitizenUser) await models.User.deleteOne({ _id: apiCitizenUser._id });
      await models.Reading.deleteMany({ nodeId: { $in: stationIds } });
      await models.Alert.deleteMany({ nodeId: { $in: stationIds } });
      await models.Notification.deleteMany({});
      await models.SensorNode.deleteMany({ nodeId: { $in: stationIds } });
    }
    if (customTempThreshold) {
      await models.Threshold.updateOne({ parameter: 'temperature' }, { $set: customTempThreshold });
    }
    await ctx.teardown();
  }

  return { suite: ctx.suiteName, passed: ctx.passed, failed: ctx.failed };
}

if (require.main === module) {
  runSimulationSuite().then((res) => {
    TestContext.disconnectDb().then(() => {
      process.exit(res.failed > 0 ? 1 : 0);
    });
  });
}

module.exports = { runSimulationSuite };
