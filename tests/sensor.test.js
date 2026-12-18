/**
 * JalDrishti: Suite 3 - Telemetry Schema, Virtual Station Reads & Hardware Endpoint Removal Tests
 */

const { TestContext, models, bcrypt, generateToken } = require('./testContext');
const simulationService = require('../backend/src/services/simulationService');

async function runSensorSuite() {
  const ctx = new TestContext('Telemetry & Hardware Removal');
  await ctx.setup();

  const suffix = `sens_${Date.now()}`;
  let activeNode, citizenUser, citizenToken;

  try {
    console.log('\n[SUITE 3: TELEMETRY VALIDATION & HARDWARE ENDPOINT REMOVAL]');

    const passHash = await bcrypt.hash('Password123!', 10);
    citizenUser = await models.User.create({
      name: 'Telemetry Citizen',
      email: `telemetry_${suffix}@example.com`,
      passwordHash: passHash,
      role: 'Citizen'
    });
    citizenToken = generateToken({ userId: citizenUser._id.toString(), role: citizenUser.role });

    activeNode = await models.SensorNode.create({
      nodeId: `NODE_ACT_${suffix}`,
      name: 'Active Virtual Station',
      stationType: 'Lake Intake',
      isVirtual: true,
      location: { latitude: 22.7196, longitude: 75.8577, address: 'Indore Lab' },
      status: 'Online'
    });

    // 3.1-3.5 Legacy hardware & device-key ingestion routes must return 404
    const legacyPostReadings = await ctx.makeRequest({
      path: '/api/sensor/readings',
      method: 'POST',
      headers: { 'x-device-key': 'legacy_key' }
    }, { nodeId: activeNode.nodeId, pH: 7.2, turbidity: 1.5, tds: 220, temperature: 24 });
    ctx.assert(legacyPostReadings.statusCode === 404, '3.1 Legacy POST /api/sensor/readings removed (HTTP 404)');

    const legacyPostSingular = await ctx.makeRequest({
      path: '/api/sensor/reading',
      method: 'POST'
    }, { nodeId: activeNode.nodeId, pH: 7.2, turbidity: 1.5, tds: 220, temperature: 24 });
    ctx.assert(legacyPostSingular.statusCode === 404, '3.2 Legacy POST /api/sensor/reading removed (HTTP 404)');

    const legacyHardwareMyDevice = await ctx.makeRequest({
      path: '/api/hardware/my-device',
      headers: { Authorization: `Bearer ${citizenToken}` }
    });
    ctx.assert(legacyHardwareMyDevice.statusCode === 404, '3.3 Legacy GET /api/hardware/my-device removed (HTTP 404)');

    const legacyBlynkWebhook = await ctx.makeRequest({
      path: '/api/hardware/blynk-webhook',
      method: 'POST'
    }, { nodeId: activeNode.nodeId, pH: 7.2 });
    ctx.assert(legacyBlynkWebhook.statusCode === 404, '3.4 Legacy POST /api/hardware/blynk-webhook removed (HTTP 404)');

    const legacyOnboardingPut = await ctx.makeRequest({
      path: '/api/auth/onboarding',
      method: 'PUT',
      headers: { Authorization: `Bearer ${citizenToken}` }
    }, { status: 'yes' });
    ctx.assert(legacyOnboardingPut.statusCode === 404, '3.5 Legacy PUT /api/auth/onboarding removed (HTTP 404)');

    // 3.6 Simulated reading persistence & pipeline evaluation succeeds after hardware removal
    const simOutcome = await simulationService.generateAndPersistReading(activeNode.toObject());
    ctx.assert(
      simOutcome && simOutcome.reading && simOutcome.reading.source === 'simulated',
      '3.6 Simulation engine persists source="simulated" reading after hardware endpoint removal'
    );

    // 3.7 Reading model enforces 4 parameters and physical boundaries
    const expectValidationError = async (payload, label) => {
      let failed = false;
      try {
        const doc = new models.Reading(payload);
        await doc.validate();
      } catch (_) {
        failed = true;
      }
      ctx.assert(failed, label);
    };

    await expectValidationError(
      { nodeId: activeNode.nodeId, turbidity: 2, tds: 200, temperature: 25 },
      '3.7 Missing pH rejected by Reading schema validation'
    );
    await expectValidationError(
      { nodeId: activeNode.nodeId, pH: 7.2, tds: 200, temperature: 25 },
      '3.8 Missing turbidity rejected by Reading schema validation'
    );
    await expectValidationError(
      { nodeId: activeNode.nodeId, pH: 7.2, turbidity: 2, temperature: 25 },
      '3.9 Missing TDS rejected by Reading schema validation'
    );
    await expectValidationError(
      { nodeId: activeNode.nodeId, pH: 7.2, turbidity: 2, tds: 200 },
      '3.10 Missing temperature rejected by Reading schema validation'
    );
    await expectValidationError(
      { nodeId: activeNode.nodeId, pH: 14.5, turbidity: 2, tds: 200, temperature: 25 },
      '3.11 Physically impossible pH (> 14) rejected by Reading schema validation'
    );
    await expectValidationError(
      { nodeId: activeNode.nodeId, pH: 7.2, turbidity: -1, tds: 200, temperature: 25 },
      '3.12 Negative turbidity rejected by Reading schema validation'
    );
    await expectValidationError(
      { nodeId: activeNode.nodeId, pH: 7.2, turbidity: 2, tds: -10, temperature: 25 },
      '3.13 Negative TDS rejected by Reading schema validation'
    );
    await expectValidationError(
      { nodeId: activeNode.nodeId, pH: 7.2, turbidity: 2, tds: 200, temperature: 95 },
      '3.14 Out-of-bounds temperature (> 80°C) rejected by Reading schema validation'
    );

    // 3.15 Reading schema strictly omits dissolvedOxygen
    ctx.assert(
      models.Reading.schema.path('dissolvedOxygen') === undefined,
      '3.15 Reading schema strictly excludes dissolvedOxygen parameter'
    );

    // 3.16 Authenticated latest and history endpoints serve virtual station data
    const latestRes = await ctx.makeRequest({
      path: `/api/sensor/readings/latest?nodeId=${activeNode.nodeId}`,
      headers: { Authorization: `Bearer ${citizenToken}` }
    });
    const historyRes = await ctx.makeRequest({
      path: `/api/sensor/readings/history?nodeId=${activeNode.nodeId}`,
      headers: { Authorization: `Bearer ${citizenToken}` }
    });
    ctx.assert(
      latestRes.statusCode === 200 &&
      latestRes.body?.data?.nodeId === activeNode.nodeId &&
      latestRes.body?.data?.parameters?.dissolvedOxygen === undefined &&
      historyRes.statusCode === 200 &&
      Array.isArray(historyRes.body?.data) &&
      historyRes.body.data.length >= 1,
      '3.16 Authenticated /readings/latest and /readings/history return 4-parameter simulated telemetry'
    );

  } finally {
    if (citizenUser) await models.User.deleteOne({ _id: citizenUser._id });
    if (activeNode) await models.SensorNode.deleteOne({ _id: activeNode._id });
    await models.Reading.deleteMany({ nodeId: { $regex: suffix } });
    await ctx.teardown();
  }

  return { suite: ctx.suiteName, passed: ctx.passed, failed: ctx.failed };
}

if (require.main === module) {
  runSensorSuite().then((res) => {
    TestContext.disconnectDb().then(() => {
      process.exit(res.failed > 0 ? 1 : 0);
    });
  });
}

module.exports = { runSensorSuite };
