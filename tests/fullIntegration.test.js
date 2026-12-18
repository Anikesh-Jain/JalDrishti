/**
 * JalDrishti: Suite 16 - Full Software Integration Workflow
 *
 * End-to-end software-only verification executing the full pipeline from
 * virtual station scenarios through threshold evaluation, alert lifecycle,
 * notifications, reporting, AI image screening, and Admin simulation APIs.
 */

const { TestContext, models, bcrypt, generateToken, createValidJpegBuffer } = require('./testContext');
const notificationConfigService = require('../backend/src/services/notificationConfigService');
const simulationService = require('../backend/src/services/simulationService');
const imageScreeningService = require('../backend/src/services/imageScreening/imageScreeningService');
const MockVisionProvider = require('../backend/src/services/imageScreening/providers/mockVisionProvider');

async function runFullIntegrationSuite() {
  const ctx = new TestContext('Full Software Integration');
  await ctx.setup();

  const suffix = `e2e_${Date.now()}`;
  const testNodeId = `NODE_E2E_${suffix}`.toUpperCase();
  let adminUser, citizenA, citizenB;
  let adminToken, citizenAToken, citizenBToken;
  let sensorNode;
  let originalPhThreshold, originalNotifConfig;

  const cleanupReadingIds = [];
  const cleanupAlertIds = [];
  const cleanupNotifIds = [];
  const cleanupImageIds = [];

  try {
    console.log('\n[SUITE 16: FULL SOFTWARE INTEGRATION WORKFLOW]');

    originalPhThreshold = await models.Threshold.findOne({ parameter: 'pH' });
    originalNotifConfig = notificationConfigService.getConfig();

    // 1. Create test Admin
    const passHash = await bcrypt.hash('Password123!', 10);
    adminUser = await models.User.create({
      name: 'Integration Admin',
      email: `admin_${suffix}@example.com`,
      passwordHash: passHash,
      role: 'Admin'
    });
    ctx.assert(adminUser && adminUser.role === 'Admin', '16.1 Test Admin created');

    // 2. Create test Citizen A & B
    citizenA = await models.User.create({
      name: 'Integration Citizen A',
      email: `citizenA_${suffix}@example.com`,
      passwordHash: passHash,
      role: 'Citizen',
      phone: '+919876543210'
    });
    citizenB = await models.User.create({
      name: 'Integration Citizen B',
      email: `citizenB_${suffix}@example.com`,
      passwordHash: passHash,
      role: 'Citizen',
      phone: '+919876543211'
    });
    ctx.assert(citizenA && citizenB, '16.2 Test Citizens A & B created');

    // 3. Authenticate users and acquire JWTs
    adminToken = generateToken({ userId: adminUser._id.toString(), role: adminUser.role });
    citizenAToken = generateToken({ userId: citizenA._id.toString(), role: citizenA.role });
    citizenBToken = generateToken({ userId: citizenB._id.toString(), role: citizenB.role });
    ctx.assert(adminToken && citizenAToken && citizenBToken, '16.3 Signed JWTs acquired for all users');

    // 4. Configure threshold and notifications
    notificationConfigService.updateConfig({
      enabled: true,
      recipient: '+919876543210'
    });
    const threshRes = await ctx.makeRequest({
      path: '/api/thresholds/pH',
      method: 'PUT',
      headers: { Authorization: `Bearer ${adminToken}` }
    }, { minimum: 6.5, maximum: 8.5, enabled: true });
    ctx.assert(threshRes.statusCode === 200, '16.4 Admin configured pH threshold [6.5, 8.5]');

    // 5. Create virtual monitoring station
    sensorNode = await models.SensorNode.create({
      nodeId: testNodeId,
      name: 'E2E Integrated Virtual Station',
      stationType: 'River Canal',
      isVirtual: true,
      location: { latitude: 22.7196, longitude: 75.8577, address: 'E2E River Bank' },
      simulationProfile: {
        basePh: 7.3,
        baseTurbidity: 1.8,
        baseTds: 240,
        baseTemperature: 24.0,
        activeScenario: 'normal'
      },
      status: 'Online'
    });
    ctx.assert(sensorNode && sensorNode.status === 'Online' && sensorNode.isVirtual === true, '16.5 Virtual station provisioned and online');

    // 6. Generate baseline SAFE reading through simulation engine
    const safeOut = await simulationService.generateAndPersistReading(sensorNode.toObject());
    ctx.assert(safeOut && safeOut.reading && safeOut.reading.source === 'simulated', '16.6 Simulated safe reading generated');
    if (safeOut?.reading?._id) cleanupReadingIds.push(safeOut.reading._id);

    // 7. Verify Reading persistence
    const safeDb = await models.Reading.findById(safeOut.reading._id);
    ctx.assert(safeDb !== null, '16.7 Safe reading persisted in MongoDB');

    // 8. Verify Safe classification
    ctx.assert(safeDb && safeDb.overallStatus === 'Safe', '16.8 Reading classified as Safe');

    // 9. Verify zero alerts created
    const safeAlertsCount = await models.Alert.countDocuments({ nodeId: testNodeId });
    ctx.assert(safeAlertsCount === 0, '16.9 Zero alerts generated on safe reading');

    // 10. Trigger industrial_effluent scenario via Admin Simulation API until pH breaches
    const scenRes = await ctx.makeRequest({
      path: `/api/simulation/stations/${testNodeId}/scenario`,
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` }
    }, { scenario: 'industrial_effluent', triggerTick: false });
    ctx.assert(scenRes.statusCode === 200 && scenRes.body?.data?.activeScenario === 'industrial_effluent', '16.10 Admin triggered industrial_effluent scenario via API');

    let breachOut = null;
    for (let i = 0; i < 4; i++) {
      breachOut = await simulationService.generateAndPersistReading(testNodeId, {
        timestamp: new Date(Date.now() + (i + 1) * 30000)
      });
      if (breachOut?.reading?._id) cleanupReadingIds.push(breachOut.reading._id);
    }

    // 11. Verify Breach reading persistence & Unsafe classification
    const breachDb = await models.Reading.findById(breachOut.reading._id);
    ctx.assert(breachDb !== null && breachDb.pH > 8.5, '16.11 Scenario breach reading persisted in MongoDB');
    ctx.assert(breachDb && breachDb.overallStatus === 'Unsafe', '16.12 Reading classified as Unsafe');

    // 13. Verify Alert creation
    const breachAlert = await models.Alert.findOne({ nodeId: testNodeId, parameter: 'pH', status: 'Active' });
    ctx.assert(breachAlert && breachAlert.direction === 'HIGH', '16.13 Active pH HIGH Alert created in MongoDB');
    const allAlertsFirstWave = await models.Alert.find({ nodeId: testNodeId });
    allAlertsFirstWave.forEach((a) => cleanupAlertIds.push(a._id));

    // 14-15. Verify Notification creation and SMS adapter dispatch
    const breachNotif = await models.Notification.findOne({ alertId: breachAlert?._id });
    ctx.assert(breachNotif && breachNotif.deliveryStatus === 'Sent', '16.14 Notification audit record created');
    if (breachNotif) cleanupNotifIds.push(breachNotif._id);
    ctx.assert(breachNotif && breachNotif.message.includes('HIGH pH'), '16.15 Plain-language alert message dispatched via SMS adapter');

    // 16-18. Run another tick under effluent scenario -> deduplicates existing active alert
    const repeatOut = await simulationService.generateAndPersistReading(testNodeId, {
      timestamp: new Date(Date.now() + 6 * 30000)
    });
    if (repeatOut?.reading?._id) cleanupReadingIds.push(repeatOut.reading._id);
    ctx.assert(repeatOut && repeatOut.reading, '16.16 Repeated breach simulation reading persisted');

    const activePhAlertsCount = await models.Alert.countDocuments({ nodeId: testNodeId, parameter: 'pH', status: 'Active' });
    ctx.assert(activePhAlertsCount === 1, '16.17 Alert deduplicated: active pH alert count remains 1');

    const updatedAlert = await models.Alert.findById(breachAlert._id);
    ctx.assert(updatedAlert && updatedAlert.breachCount >= 2, '16.18 Active alert breachCount incremented');

    // 19-21. Trigger recovery via Admin API and step until safe -> resolves alerts without recovery SMS
    const recRes = await ctx.makeRequest({
      path: `/api/simulation/stations/${testNodeId}/scenario`,
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` }
    }, { scenario: 'recovery', triggerTick: false });
    ctx.assert(recRes.statusCode === 200 && recRes.body?.data?.activeScenario === 'normal', '16.19 Admin triggered recovery to normal scenario via API');

    let recoveryReading = null;
    for (let i = 0; i < 8; i++) {
      const recStep = await simulationService.generateAndPersistReading(testNodeId, {
        timestamp: new Date(Date.now() + (i + 10) * 30000)
      });
      if (recStep?.reading?._id) cleanupReadingIds.push(recStep.reading._id);
      recoveryReading = recStep.reading;
    }

    const resolvedDbAlert = await models.Alert.findById(breachAlert._id);
    ctx.assert(resolvedDbAlert && resolvedDbAlert.status === 'Resolved' && resolvedDbAlert.resolvedAt !== null, '16.20 Alert status transitioned to Resolved with resolvedAt timestamp');

    const totalNotifsForAlert = await models.Notification.countDocuments({ alertId: breachAlert._id });
    ctx.assert(totalNotifsForAlert === 1, '16.21 Zero recovery SMS dispatched upon safe recovery');

    // 22-23. Re-breach via algae_bloom creates brand NEW alert ID
    await ctx.makeRequest({
      path: `/api/simulation/stations/${testNodeId}/scenario`,
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` }
    }, { scenario: 'algae_bloom', triggerTick: false });

    let rebreachReading = null;
    for (let i = 0; i < 5; i++) {
      const rbStep = await simulationService.generateAndPersistReading(testNodeId, {
        timestamp: new Date(Date.now() + (i + 25) * 30000)
      });
      if (rbStep?.reading?._id) cleanupReadingIds.push(rbStep.reading._id);
      rebreachReading = rbStep.reading;
    }
    ctx.assert(rebreachReading && rebreachReading.pH > 8.5, '16.22 Re-breach reading generated via scenario');

    const newActiveAlert = await models.Alert.findOne({ nodeId: testNodeId, parameter: 'pH', status: 'Active' });
    ctx.assert(newActiveAlert && newActiveAlert._id.toString() !== breachAlert._id.toString(), '16.23 Re-breach created brand NEW alert with distinct ID');
    const allAlertsSecondWave = await models.Alert.find({ nodeId: testNodeId });
    allAlertsSecondWave.forEach((a) => cleanupAlertIds.push(a._id));

    // 24. Query latest reading
    const latestRes = await ctx.makeRequest({
      path: `/api/sensor/readings/latest?nodeId=${testNodeId}`,
      headers: { Authorization: `Bearer ${citizenAToken}` }
    });
    const latestVal = latestRes.body?.data?.pH ?? latestRes.body?.data?.reading?.pH;
    ctx.assert(latestRes.statusCode === 200 && latestVal === rebreachReading.pH, '16.24 GET /api/sensor/readings/latest returns latest simulated reading');

    // 25. Query historical readings
    const histRes = await ctx.makeRequest({
      path: `/api/sensor/readings/history?nodeId=${testNodeId}`,
      headers: { Authorization: `Bearer ${citizenAToken}` }
    });
    const histReadings = histRes.body?.data?.readings || histRes.body?.data || [];
    ctx.assert(histRes.statusCode === 200 && histReadings.length >= 6, '16.25 GET /api/sensor/readings/history returns chronological readings');

    // 26. Query alerts
    const alertsRes = await ctx.makeRequest({
      path: `/api/alerts?nodeId=${testNodeId}`,
      headers: { Authorization: `Bearer ${citizenAToken}` }
    });
    const alertsList = Array.isArray(alertsRes.body?.data) ? alertsRes.body.data : (alertsRes.body?.alerts || []);
    ctx.assert(alertsRes.statusCode === 200 && alertsList.length >= 2, '16.26 GET /api/alerts returns active and resolved alerts');

    // 27. Generate reports JSON
    const repRes = await ctx.makeRequest({
      path: `/api/reports/readings?nodeId=${testNodeId}`,
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    ctx.assert(repRes.statusCode === 200, '16.27 Reports reading JSON generated');

    // 28. Verify CSV export
    const repCsvRes = await ctx.makeRequest({
      path: `/api/reports/readings?nodeId=${testNodeId}&format=csv`,
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    ctx.assert(repCsvRes.statusCode === 200 && repCsvRes.headers['content-type']?.includes('text/csv'), '16.28 Reports reading CSV export verified');

    // 29. Query sensor node & map data
    const mapRes = await ctx.makeRequest({
      path: '/api/sensor/nodes',
      headers: { Authorization: `Bearer ${citizenAToken}` }
    });
    const mapNodes = Array.isArray(mapRes.body?.data) ? mapRes.body.data : (mapRes.body?.data?.nodes || []);
    const foundNodeInMap = mapNodes.some((n) => n.nodeId === testNodeId);
    ctx.assert(mapRes.statusCode === 200 && foundNodeInMap, '16.29 Map sensor node query returned sanitized active virtual station');

    // 30-33. Run image screening through TEST provider with user isolation
    imageScreeningService.setAdapter(new MockVisionProvider());
    const boundary = '----WebKitFormBoundaryPHASE25INTEG';
    const validJpeg = createValidJpegBuffer();
    const multipart = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="clear_water_integ.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`),
      validJpeg,
      Buffer.from(`\r\n--${boundary}--\r\n`)
    ]);

    const imgScreenRes = await ctx.makeRequest({
      path: '/api/image-checks/screen',
      method: 'POST',
      headers: {
        Authorization: `Bearer ${citizenAToken}`,
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Content-Length': multipart.length
      }
    }, multipart);
    ctx.assert(imgScreenRes.statusCode === 201 && imgScreenRes.body?.data?.result === 'Safe', '16.30 AI image screening executed successfully through provider');
    if (imgScreenRes.body?.data?.id) cleanupImageIds.push(imgScreenRes.body.data.id);

    const imgDb = await models.ImageCheck.findById(imgScreenRes.body?.data?.id);
    ctx.assert(imgDb && imgDb.userId.toString() === citizenA._id.toString(), '16.31 ImageCheck record persisted in MongoDB');

    const citizenBImages = await ctx.makeRequest({
      path: '/api/image-checks',
      headers: { Authorization: `Bearer ${citizenBToken}` }
    });
    const citizenBItems = citizenBImages.body?.data?.items || citizenBImages.body?.data?.records || [];
    const foundAInB = citizenBItems.some((r) => (r.id || r._id) === imgDb._id.toString());
    ctx.assert(!foundAInB, '16.32 Strict user isolation: Citizen B cannot view Citizen A screening');

    const adminImages = await ctx.makeRequest({
      path: '/api/image-checks?all=true',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const adminItems = adminImages.body?.data?.items || adminImages.body?.data?.records || [];
    const foundInAdmin = adminItems.some((r) => (r.id || r._id) === imgDb._id.toString());
    ctx.assert(foundInAdmin, '16.33 Admin granted aggregated access to screening history (?all=true)');

    // 34. Simulation Status API overview verification
    const simStatusRes = await ctx.makeRequest({
      path: '/api/simulation/status',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    ctx.assert(
      simStatusRes.statusCode === 200 &&
      simStatusRes.body?.data?.stations?.some((s) => s.nodeId === testNodeId),
      '16.34 End-to-end software-only pipeline & simulation status verified across all 34 stages'
    );

  } finally {
    imageScreeningService.resetAdapter();
    if (originalPhThreshold) {
      await models.Threshold.updateOne(
        { parameter: 'pH' },
        { $set: { minimum: originalPhThreshold.minimum, maximum: originalPhThreshold.maximum, enabled: originalPhThreshold.enabled } }
      );
    }
    if (originalNotifConfig) {
      notificationConfigService.updateConfig(originalNotifConfig);
    }
    await models.User.deleteMany({ email: { $regex: suffix } });
    if (sensorNode) await models.SensorNode.deleteOne({ _id: sensorNode._id });
    await models.Reading.deleteMany({ nodeId: testNodeId });
    await models.Alert.deleteMany({ nodeId: testNodeId });
    await models.Notification.deleteMany({ _id: { $in: cleanupNotifIds } });
    await models.Notification.deleteMany({ alertId: { $in: cleanupAlertIds } });
    await models.ImageCheck.deleteMany({ _id: { $in: cleanupImageIds } });
    await ctx.teardown();
  }

  return { suite: ctx.suiteName, passed: ctx.passed, failed: ctx.failed };
}

if (require.main === module) {
  runFullIntegrationSuite().then((res) => {
    TestContext.disconnectDb().then(() => {
      process.exit(res.failed > 0 ? 1 : 0);
    });
  });
}

module.exports = { runFullIntegrationSuite };
