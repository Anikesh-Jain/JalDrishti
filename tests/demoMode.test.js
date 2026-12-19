/**
 * JalDrishti: Isolated Demo Showcase Mode Verification Suite (Suite 20)
 */

const { TestContext, models, bcrypt, generateToken } = require('./testContext');
const { VIRTUAL_STATIONS } = require('../backend/src/config/stations');
const demoService = require('../backend/src/services/demoService');
const simulationService = require('../backend/src/services/simulationService');
const simulationScheduler = require('../backend/src/services/simulationScheduler');
const smsGateway = require('../backend/src/services/sms/smsGateway');

async function runDemoModeSuite() {
  const ctx = new TestContext('Isolated Demo Showcase Mode');
  await ctx.setup();

  let sentinelUser = null;
  let sentinelReading = null;
  let sentinelAlert = null;
  let sentinelNotif = null;
  let adminUser = null;
  let citizenUser = null;
  let adminToken = '';
  let citizenToken = '';

  try {
    console.log('\n[SUITE 20: ISOLATED DEMO SHOWCASE MODE]');

    await simulationService.initializeSimulation();

    // Seed sentinel production-like records to prove ZERO overwrite / deletion
    const salt = await bcrypt.genSalt(10);
    const pwHash = await bcrypt.hash('SentinelPass#2026', salt);

    sentinelUser = await models.User.create({
      name: 'Prod Preserve Sentinel',
      email: `prod_sentinel_${Date.now()}@example.com`,
      passwordHash: pwHash,
      role: 'Citizen',
      status: 'Active'
    });

    adminUser = await models.User.create({
      name: 'Demo Admin Tester',
      email: `demo_admin_${Date.now()}@example.com`,
      passwordHash: pwHash,
      role: 'Admin',
      status: 'Active'
    });

    citizenUser = await models.User.create({
      name: 'Demo Citizen Tester',
      email: `demo_citizen_${Date.now()}@example.com`,
      passwordHash: pwHash,
      role: 'Citizen',
      status: 'Active'
    });

    adminToken = generateToken({ userId: adminUser._id.toString(), role: 'Admin' });
    citizenToken = generateToken({ userId: citizenUser._id.toString(), role: 'Citizen' });

    sentinelReading = await models.Reading.create({
      nodeId: 'NODE-01-INDORE-WARD12',
      pH: 7.41,
      turbidity: 1.55,
      tds: 248,
      temperature: 23.6,
      overallStatus: 'Safe',
      source: 'manual',
      timestamp: new Date(Date.now() - 10 * 60 * 1000)
    });

    sentinelAlert = await models.Alert.create({
      nodeId: 'NODE-02-PIPLIYAPALA',
      readingId: sentinelReading._id,
      parameter: 'tds',
      value: 248,
      thresholdLimit: 500,
      thresholdMin: 0,
      thresholdMax: 500,
      direction: 'HIGH',
      severity: 'Info',
      status: 'Resolved',
      resolvedAt: new Date()
    });

    sentinelNotif = await models.Notification.create({
      alertId: sentinelAlert._id,
      recipient: '+919999900000',
      channel: 'SMS',
      message: 'Sentinel preserved production notification',
      deliveryStatus: 'Sent',
      provider: 'mock'
    });

    // 20.1 Unauthenticated and Citizen RBAC checks across demo-backed endpoints
    const unauthChecks = await Promise.all([
      ctx.makeRequest({ path: '/api/simulation/demo/reset', method: 'POST' }),
      ctx.makeRequest({ path: '/api/simulation/demo' }),
      ctx.makeRequest({ path: '/api/sensor/nodes?includeLatest=true' }),
      ctx.makeRequest({ path: '/api/sensor/readings/latest' }),
      ctx.makeRequest({ path: '/api/alerts/active' }),
      ctx.makeRequest({ path: '/api/notifications' }),
      ctx.makeRequest({ path: '/api/reports/readings' })
    ]);
    const citizenReset = await ctx.makeRequest({
      path: '/api/simulation/demo/reset',
      method: 'POST',
      headers: { Authorization: `Bearer ${citizenToken}` }
    });
    const citizenToggle = await ctx.makeRequest(
      {
        path: '/api/simulation/demo/toggle',
        method: 'POST',
        headers: { Authorization: `Bearer ${citizenToken}` }
      },
      { enabled: true }
    );
    const citizenNotifs = await ctx.makeRequest({
      path: '/api/notifications',
      headers: { Authorization: `Bearer ${citizenToken}` }
    });

    ctx.assert(
      unauthChecks.every((r) => r.statusCode === 401) &&
      citizenReset.statusCode === 403 &&
      citizenToggle.statusCode === 403 &&
      citizenNotifs.statusCode === 403,
      '20.1 Demo data and Demo/Notification management routes strictly reject unauthenticated (401) and Citizen admin-route requests (403)'
    );

    // 20.2 Reset & enable isolated Demo Showcase via Admin API
    const resetRes = await ctx.makeRequest({
      path: '/api/simulation/demo/reset',
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const demoSummary = resetRes.data?.data?.demoShowcase;
    ctx.assert(
      resetRes.statusCode === 200 &&
      demoSummary?.enabled === true &&
      demoSummary?.stationSummary?.greenStations === 3 &&
      demoSummary?.stationSummary?.redStations === 1,
      '20.2 Admin demo reset activates showcase with exactly 3 green stations and 1 red station'
    );

    const redStationEntry = demoSummary?.stationSummary?.stations?.find(
      (s) => s.nodeId === 'NODE-03-KHAN-RIVER-DIV'
    );
    ctx.assert(
      redStationEntry && redStationEntry.colorState === 'red' && redStationEntry.overallStatus === 'Unsafe',
      '20.3 NODE-03-KHAN-RIVER-DIV is the active Red Unsafe breach station'
    );

    // 20.4 Check /api/sensor/nodes?includeLatest=true consistency + strictly 4 parameters
    const nodesRes = await ctx.makeRequest({
      path: '/api/sensor/nodes?includeLatest=true',
      headers: { Authorization: `Bearer ${citizenToken}` }
    });
    const nodes = nodesRes.data?.data || [];
    const n3Node = nodes.find((n) => n.nodeId === 'NODE-03-KHAN-RIVER-DIV');
    const greenNodes = nodes.filter((n) => n.nodeId !== 'NODE-03-KHAN-RIVER-DIV');
    const strictly4Params = nodes.every((n) =>
      n.latestReading &&
      typeof n.latestReading.pH === 'number' &&
      typeof n.latestReading.turbidity === 'number' &&
      typeof n.latestReading.tds === 'number' &&
      typeof n.latestReading.temperature === 'number' &&
      n.latestReading.dissolvedOxygen === undefined
    );

    ctx.assert(
      nodesRes.statusCode === 200 &&
      nodesRes.data?.demoMode === true &&
      nodes.length >= 4 &&
      n3Node?.latestReading?.overallStatus === 'Unsafe' &&
      greenNodes.length === 3 &&
      greenNodes.every((n) => n.latestReading?.overallStatus === 'Safe') &&
      strictly4Params,
      '20.4 Citizen /api/sensor/nodes reflects isolated 3 green + 1 red state and strictly 4 parameters'
    );

    // 20.5 Consistency across latest, history (30d), active alerts, notifications, reports & CSV export
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const [latestN3Res, histN3Res, activeAlertsRes, notifRes, repReadingsCsvRes, repAlertsRes] = await Promise.all([
      ctx.makeRequest({
        path: '/api/sensor/readings/latest?nodeId=NODE-03-KHAN-RIVER-DIV',
        headers: { Authorization: `Bearer ${citizenToken}` }
      }),
      ctx.makeRequest({
        path: `/api/sensor/readings/history?nodeId=NODE-03-KHAN-RIVER-DIV&from=${encodeURIComponent(thirtyDaysAgo)}&limit=500`,
        headers: { Authorization: `Bearer ${citizenToken}` }
      }),
      ctx.makeRequest({
        path: '/api/alerts/active',
        headers: { Authorization: `Bearer ${citizenToken}` }
      }),
      ctx.makeRequest({
        path: '/api/notifications?limit=20',
        headers: { Authorization: `Bearer ${adminToken}` }
      }),
      ctx.makeRequest({
        path: '/api/reports/readings?nodeId=NODE-03-KHAN-RIVER-DIV&limit=50&format=csv',
        headers: { Authorization: `Bearer ${citizenToken}` }
      }),
      ctx.makeRequest({
        path: '/api/reports/alerts?status=Active&limit=50',
        headers: { Authorization: `Bearer ${citizenToken}` }
      })
    ]);

    const activeAlerts = activeAlertsRes.data?.data || [];
    const notifications = notifRes.data?.notifications || [];
    const csvText = typeof repReadingsCsvRes.rawBody === 'string' ? repReadingsCsvRes.rawBody : '';
    const csvHasN3 = csvText.includes('NODE-03-KHAN-RIVER-DIV') && csvText.includes('Unsafe') && !csvText.includes('Dissolved Oxygen');

    ctx.assert(
      latestN3Res.data?.data?.overallStatus === 'Unsafe' &&
      (histN3Res.data?.data || []).length >= 100 &&
      activeAlerts.length > 0 &&
      activeAlerts.every((a) => a.nodeId === 'NODE-03-KHAN-RIVER-DIV') &&
      notifications.some((n) => n.alertId?.nodeId === 'NODE-03-KHAN-RIVER-DIV') &&
      csvHasN3 &&
      (repAlertsRes.data?.data || []).every((a) => a.nodeId === 'NODE-03-KHAN-RIVER-DIV'),
      '20.5 Dashboard, Latest, 30D Trends, Active Alerts, Notifications, Reports & CSV all align cleanly'
    );

    // 20.6 Stability across live periodic scheduler ticks + ZERO writes to production collections + zero real SMS sent
    let externalSmsInvokeCount = 0;
    smsGateway.setAdapter({
      sendSms: async () => {
        externalSmsInvokeCount += 1;
        return { success: true, messageId: 'unexpected', provider: 'test' };
      }
    });

    const [prodReadCountBefore, prodAlertCountBefore, prodNotifCountBefore] = await Promise.all([
      models.Reading.countDocuments({}),
      models.Alert.countDocuments({}),
      models.Notification.countDocuments({})
    ]);

    simulationScheduler.stop();
    await simulationScheduler.start({
      force: true,
      intervalMs: 120,
      backfill: false,
      retention: false,
      runInitialTick: true
    });
    await new Promise((r) => setTimeout(r, 320));
    await simulationScheduler.stopGracefully();
    smsGateway.resetAdapter();

    const [prodReadCountAfter, prodAlertCountAfter, prodNotifCountAfter, summaryAfterTicks, demoNotifs] = await Promise.all([
      models.Reading.countDocuments({}),
      models.Alert.countDocuments({}),
      models.Notification.countDocuments({}),
      demoService.getDemoSummary(),
      models.DemoNotification.find({}).lean()
    ]);

    ctx.assert(
      summaryAfterTicks.stationSummary.greenStations === 3 &&
      summaryAfterTicks.stationSummary.redStations === 1 &&
      prodReadCountAfter === prodReadCountBefore &&
      prodAlertCountAfter === prodAlertCountBefore &&
      prodNotifCountAfter === prodNotifCountBefore &&
      externalSmsInvokeCount === 0 &&
      demoNotifs.length > 0 &&
      demoNotifs.every((n) => n.provider === 'demo-simulator' && String(n.gatewayResponseId || '').startsWith('demo_msg_')),
      '20.6 Periodic scheduler ticks keep 3 green + 1 red stable, write zero records to production collections, and log simulated notifications without calling external SMS gateway'
    );

    // 20.7 Interactive scenario recovery + instant 1-click Reset restoration
    await ctx.makeRequest({
      path: `/api/alerts/${activeAlerts[0]._id}/ack`,
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const reResetRes = await ctx.makeRequest({
      path: '/api/simulation/demo/reset',
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const reActiveAlerts = await ctx.makeRequest({
      path: '/api/alerts/active',
      headers: { Authorization: `Bearer ${citizenToken}` }
    });
    ctx.assert(
      reResetRes.statusCode === 200 &&
      (reActiveAlerts.data?.data || []).length > 0 &&
      (reActiveAlerts.data?.data || []).every((a) => a.nodeId === 'NODE-03-KHAN-RIVER-DIV' && a.status === 'Active'),
      '20.7 Reset cleanly restores initial 3-green / 1-red state and active breach alerts'
    );

    // 20.8 Verify sentinel production records remained completely untouched!
    const [chkUser, chkRead, chkAlert, chkNotif] = await Promise.all([
      models.User.findById(sentinelUser._id).lean(),
      models.Reading.findById(sentinelReading._id).lean(),
      models.Alert.findById(sentinelAlert._id).lean(),
      models.Notification.findById(sentinelNotif._id).lean()
    ]);

    ctx.assert(
      Boolean(chkUser && chkUser.email === sentinelUser.email) &&
      Boolean(chkRead && chkRead.pH === 7.41 && chkRead.tds === 248) &&
      Boolean(chkAlert && chkAlert.status === 'Resolved') &&
      Boolean(chkNotif && chkNotif.message === 'Sentinel preserved production notification'),
      '20.8 Production User, Reading, Alert, and Notification records completely untouched by Demo Mode'
    );

    // 20.9 Toggle Demo Mode OFF and verify ALL endpoints return untouched production collections cleanly
    const toggleOffRes = await ctx.makeRequest(
      {
        path: '/api/simulation/demo/toggle',
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` }
      },
      { enabled: false }
    );
    const [prodNodesRes, prodAlertsRes, prodNotifsRes, prodReportRes] = await Promise.all([
      ctx.makeRequest({
        path: '/api/sensor/nodes?includeLatest=true',
        headers: { Authorization: `Bearer ${citizenToken}` }
      }),
      ctx.makeRequest({
        path: '/api/alerts',
        headers: { Authorization: `Bearer ${citizenToken}` }
      }),
      ctx.makeRequest({
        path: '/api/notifications',
        headers: { Authorization: `Bearer ${adminToken}` }
      }),
      ctx.makeRequest({
        path: '/api/reports/readings?nodeId=NODE-01-INDORE-WARD12',
        headers: { Authorization: `Bearer ${citizenToken}` }
      })
    ]);

    ctx.assert(
      toggleOffRes.statusCode === 200 &&
      toggleOffRes.data?.data?.enabled === false &&
      prodNodesRes.data?.demoMode === false &&
      prodAlertsRes.data?.demoMode === false &&
      prodNotifsRes.data?.demoMode === false &&
      prodReportRes.data?.demoMode === false &&
      (prodNotifsRes.data?.notifications || []).some((n) => n.message === 'Sentinel preserved production notification') &&
      (prodReportRes.data?.data || []).some((r) => r.pH === 7.41 && r.tds === 248),
      '20.9 Disabling Demo Mode cleanly restores normal production view across nodes, alerts, notifications, and reports'
    );
  } finally {
    // Cleanup demo & sentinel test records cleanly
    await Promise.all([
      models.DemoReading.deleteMany({}),
      models.DemoAlert.deleteMany({}),
      models.DemoNotification.deleteMany({}),
      models.DemoConfig.deleteMany({}),
      sentinelNotif ? models.Notification.deleteOne({ _id: sentinelNotif._id }) : Promise.resolve(),
      sentinelAlert ? models.Alert.deleteOne({ _id: sentinelAlert._id }) : Promise.resolve(),
      sentinelReading ? models.Reading.deleteOne({ _id: sentinelReading._id }) : Promise.resolve(),
      sentinelUser ? models.User.deleteOne({ _id: sentinelUser._id }) : Promise.resolve(),
      adminUser ? models.User.deleteOne({ _id: adminUser._id }) : Promise.resolve(),
      citizenUser ? models.User.deleteOne({ _id: citizenUser._id }) : Promise.resolve()
    ]);
    demoService.invalidateDemoCache();
    await ctx.teardown();
  }

  return { suite: ctx.suiteName, passed: ctx.passed, failed: ctx.failed };
}

module.exports = { runDemoModeSuite };
