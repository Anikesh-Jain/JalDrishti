const {
  SensorNode,
  DemoConfig,
  DemoReading,
  DemoAlert,
  DemoNotification
} = require('../models');
const { DEFAULT_THRESHOLDS, VIRTUAL_STATIONS } = require('../config/stations');
const env = require('../config/env');
const { isConnected } = require('../config/db');
const thresholdService = require('./thresholdService');
const simulationService = require('./simulationService');
const alertService = require('./alertService');
const notificationService = require('./notificationService');
const { processEvaluatedReading } = require('./telemetryPipelineService');

const SHOWCASE_KEY = 'showcase';
const RED_STATION_ID = 'NODE-03-KHAN-RIVER-DIV';
const DEFAULT_DEMO_SCENARIOS = {
  'NODE-01-INDORE-WARD12': 'normal',
  'NODE-02-PIPLIYAPALA': 'normal',
  'NODE-03-KHAN-RIVER-DIV': 'industrial_effluent',
  'NODE-04-SIRPUR-WETLAND': 'normal'
};
const MAX_DEMO_READINGS_PER_NODE = 600;
const DEMO_CONFIG_CACHE_TTL_MS = 2000;

let demoConfigCache = {
  doc: null,
  expiresAt: 0
};
let activeSeedPromise = null;

function invalidateDemoCache() {
  demoConfigCache = { doc: null, expiresAt: 0 };
}

function roundTo(value, decimals) {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function mapToPlainObject(mapOrObj, fallback = {}) {
  if (!mapOrObj) return { ...fallback };
  if (mapOrObj instanceof Map) {
    return Object.fromEntries(mapOrObj.entries());
  }
  return { ...fallback, ...mapOrObj };
}

async function getDemoConfig(forceRefresh = false) {
  if (!isConnected()) return null;
  const now = Date.now();
  if (!forceRefresh && demoConfigCache.doc && now < demoConfigCache.expiresAt) {
    return demoConfigCache.doc;
  }

  const rawDoc = await DemoConfig.findOne({ key: SHOWCASE_KEY }).lean();
  const doc = rawDoc
    ? {
        ...rawDoc,
        stationScenarios: mapToPlainObject(rawDoc.stationScenarios, DEFAULT_DEMO_SCENARIOS),
        stationTimestamps: mapToPlainObject(rawDoc.stationTimestamps, {})
      }
    : null;
  demoConfigCache = {
    doc,
    expiresAt: now + DEMO_CONFIG_CACHE_TTL_MS
  };
  return doc;
}

async function isDemoModeActive(forceRefresh = false) {
  if (!isConnected()) return false;
  const cfg = await getDemoConfig(forceRefresh);
  return Boolean(cfg && cfg.enabled);
}

/**
 * Determine if the current HTTP request should read from Isolated Demo Mode.
 * Allows explicit ?demo=true|false or x-demo-mode header overrides cleanly.
 */
async function isDemoModeRequest(req) {
  if (!isConnected()) return false;

  const queryFlag = req?.query?.demo;
  const headerFlag = req?.headers?.['x-demo-mode'];
  const rawOverride = queryFlag !== undefined ? queryFlag : headerFlag;

  if (rawOverride === 'false' || rawOverride === false) {
    return false;
  }
  if (rawOverride === 'true' || rawOverride === true) {
    return true;
  }

  return await isDemoModeActive();
}

function resolveEffectiveThresholds(thresholds) {
  const list = Array.isArray(thresholds) && thresholds.length > 0 ? thresholds : DEFAULT_THRESHOLDS;
  const map = new Map();
  for (const t of list) {
    if (t && t.parameter && t.enabled !== false && typeof t.minimum === 'number' && typeof t.maximum === 'number') {
      map.set(t.parameter, t);
    }
  }
  return { list, map };
}

function clampWithinSafeMargin(value, param, thresholdMap, decimals) {
  const t = thresholdMap.get(param);
  if (!t || t.maximum <= t.minimum) {
    return roundTo(value, decimals);
  }
  const span = t.maximum - t.minimum;
  const margin =
    param === 'pH'
      ? Math.min(0.25, span * 0.15)
      : param === 'turbidity'
        ? Math.min(0.65, span * 0.15)
        : param === 'tds'
          ? Math.min(45, span * 0.15)
          : Math.min(2.0, span * 0.15);

  const safeMin = t.minimum + margin;
  const safeMax = Math.max(safeMin, t.maximum - margin);
  return roundTo(clamp(value, safeMin, safeMax), decimals);
}

function enforceShowcaseValues(station, generated, scenario, thresholds) {
  const { list, map } = resolveEffectiveThresholds(thresholds);
  const next = { ...generated };

  // Keep normal/green stations strictly inside safe margins of configured thresholds
  if (scenario === 'normal' || scenario === 'maintenance') {
    next.pH = clampWithinSafeMargin(next.pH, 'pH', map, 2);
    next.turbidity = clampWithinSafeMargin(next.turbidity, 'turbidity', map, 2);
    next.tds = clampWithinSafeMargin(next.tds, 'tds', map, 1);
    next.temperature = clampWithinSafeMargin(next.temperature, 'temperature', map, 2);
    next.scenario = scenario;
    return next;
  }

  // Ensure breach scenarios reliably cross active thresholds without drifting back to Safe
  if (scenario === 'industrial_effluent') {
    const turbT = map.get('turbidity');
    if (turbT) {
      const floorTurb = turbT.maximum + 2.6;
      const ceilTurb = turbT.maximum + 4.4;
      next.turbidity = roundTo(clamp(next.turbidity, floorTurb, ceilTurb), 2);
    }

    const phT = map.get('pH');
    if (phT && phT.maximum <= 13.0) {
      const floorPh = Math.min(13.5, phT.maximum + 0.45);
      const ceilPh = Math.min(13.8, phT.maximum + 0.9);
      next.pH = roundTo(clamp(next.pH, floorPh, ceilPh), 2);
    }

    const tdsT = map.get('tds');
    if (tdsT) {
      const floorTds = tdsT.maximum + 210;
      const ceilTds = tdsT.maximum + 340;
      next.tds = roundTo(clamp(next.tds, floorTds, ceilTds), 1);
    }

    // Keep temperature realistic warm effluent within configured bounds unless custom bounds force otherwise
    next.temperature = clampWithinSafeMargin(clamp(next.temperature, 28.5, 33.5), 'temperature', map, 2);
  }

  // Guarantee at least one active configured threshold is crossed if non-normal scenario
  const preEval = thresholdService.evaluateReading(
    {
      nodeId: station.nodeId,
      pH: next.pH,
      turbidity: next.turbidity,
      tds: next.tds,
      temperature: next.temperature
    },
    list
  );

  if (!preEval.hasBreach && map.size > 0) {
    const priorityOrder = ['turbidity', 'pH', 'tds', 'temperature'];
    const targetParam = priorityOrder.find((p) => map.has(p));
    if (targetParam) {
      const t = map.get(targetParam);
      if (targetParam === 'pH') {
        next.pH = t.maximum <= 13.2 ? roundTo(t.maximum + 0.55, 2) : roundTo(Math.max(0.5, t.minimum - 0.55), 2);
      } else if (targetParam === 'turbidity') {
        next.turbidity = roundTo(t.maximum + 3.0, 2);
      } else if (targetParam === 'tds') {
        next.tds = roundTo(t.maximum + 220, 1);
      } else if (targetParam === 'temperature') {
        next.temperature = roundTo(t.maximum + 2.5, 2);
      }
    }
  }

  return next;
}

/**
 * Compute historical + recent timeline timestamps ending smoothly at `now`
 * so 24H, 7D, 30D trends and reports all line up across the 4 virtual stations.
 */
function buildShowcaseTimestamps(nowMs) {
  const slots = [];
  const DAY_MS = 24 * 60 * 60 * 1000;
  const HOUR_MS = 60 * 60 * 1000;
  const MIN_MS = 60 * 1000;

  // -30d to -7d: every 12 hours
  for (let ms = nowMs - 30 * DAY_MS; ms < nowMs - 7 * DAY_MS; ms += 12 * HOUR_MS) {
    slots.push(ms);
  }
  // -7d to -24h: every 4 hours
  for (let ms = nowMs - 7 * DAY_MS; ms < nowMs - 24 * HOUR_MS; ms += 4 * HOUR_MS) {
    slots.push(ms);
  }
  // -24h to -2h: every 30 minutes
  for (let ms = nowMs - 24 * HOUR_MS; ms < nowMs - 2 * HOUR_MS; ms += 30 * MIN_MS) {
    slots.push(ms);
  }
  // -2h to now: every 10 minutes ending exactly at nowMs
  for (let ms = nowMs - 2 * HOUR_MS; ms <= nowMs; ms += 10 * MIN_MS) {
    slots.push(ms);
  }
  if (slots[slots.length - 1] !== nowMs) {
    slots.push(nowMs);
  }

  return slots;
}

function getHistoricalSlotScenario(nodeId, offsetBeforeNowMs) {
  const HOUR_MS = 60 * 60 * 1000;
  const MIN_MS = 60 * 1000;
  const DAY_MS = 24 * HOUR_MS;

  // Live breach at NODE-03 over the last 90 minutes -> stays Red now
  if (nodeId === RED_STATION_ID && offsetBeforeNowMs <= 90 * MIN_MS) {
    return 'industrial_effluent';
  }

  // Historical resolved incident examples (safely back to normal before present)
  if (nodeId === 'NODE-01-INDORE-WARD12' && offsetBeforeNowMs >= 16.5 * HOUR_MS && offsetBeforeNowMs <= 18.5 * HOUR_MS) {
    return 'monsoon_runoff';
  }
  if (nodeId === 'NODE-02-PIPLIYAPALA' && offsetBeforeNowMs >= 13.5 * DAY_MS && offsetBeforeNowMs <= 14.5 * DAY_MS) {
    return 'monsoon_runoff';
  }
  if (nodeId === 'NODE-04-SIRPUR-WETLAND' && offsetBeforeNowMs >= 5.5 * DAY_MS && offsetBeforeNowMs <= 6.2 * DAY_MS) {
    return 'thermal_spike';
  }

  return 'normal';
}

/**
 * Seed or reset the isolated Demo Showcase collections ONLY.
 * Guarantees production `Reading`, `Alert`, `Notification`, `SensorNode`, `User` data are never touched.
 */
async function seedDemoScenario(options = {}) {
  if (!isConnected()) {
    throw new Error('Cannot seed demo showcase while database is disconnected');
  }

  if (activeSeedPromise) {
    return await activeSeedPromise;
  }

  const runPromise = (async () => {
    const forceReset = Boolean(options.forceReset);
    const now = options.now instanceof Date ? options.now : new Date();
    const nowMs = now.getTime();

    const existingConfig = await DemoConfig.findOne({ key: SHOWCASE_KEY }).lean();
    const existingCount = forceReset ? 0 : await DemoReading.estimatedDocumentCount();

    if (!forceReset && existingConfig && existingCount > 0) {
      return {
        seeded: false,
        reason: 'already_initialized',
        enabled: existingConfig.enabled,
        existingCount
      };
    }

    // Ensure canonical virtual stations exist ($setOnInsert only, non-destructive)
    await simulationService.initializeSimulation();

    const [stations, thresholds] = await Promise.all([
      SensorNode.find({ isVirtual: { $ne: false } }).sort({ nodeId: 1 }).lean(),
      thresholdService.getActiveThresholds(true)
    ]);

    const effectiveStations = stations.length > 0 ? stations : VIRTUAL_STATIONS;

    // Clear ONLY isolated demo collections
    await Promise.all([
      DemoReading.deleteMany({}),
      DemoAlert.deleteMany({}),
      DemoNotification.deleteMany({})
    ]);

    const slots = buildShowcaseTimestamps(nowMs);
    const stationTimestamps = {};
    let totalReadings = 0;
    let totalAlertsCreated = 0;
    let totalNotificationsCreated = 0;

    for (const station of effectiveStations) {
      let prevReading = null;
      const docsToInsert = [];

      for (const tsMs of slots) {
        const slotDate = new Date(tsMs);
        const offsetBeforeNow = nowMs - tsMs;
        const slotScenario = getHistoricalSlotScenario(station.nodeId, offsetBeforeNow);

        const rawGenerated = simulationService.computeNextReadingValues(station, prevReading, {
          timestamp: slotDate,
          scenarioOverride: slotScenario
        });

        // Apply strict demo safety/breach constraints relative to configured thresholds
        const constrained = enforceShowcaseValues(station, rawGenerated, slotScenario, thresholds);
        const evaluation = thresholdService.evaluateReading(
          {
            nodeId: station.nodeId,
            pH: constrained.pH,
            turbidity: constrained.turbidity,
            tds: constrained.tds,
            temperature: constrained.temperature,
            timestamp: slotDate
          },
          thresholds
        );

        const doc = {
          nodeId: station.nodeId,
          pH: constrained.pH,
          turbidity: constrained.turbidity,
          tds: constrained.tds,
          temperature: constrained.temperature,
          overallStatus: evaluation.overallStatus || 'Safe',
          source: 'simulated',
          scenario: constrained.scenario || slotScenario,
          timestamp: slotDate,
          _slotScenario: slotScenario,
          _evaluation: evaluation
        };

        docsToInsert.push(doc);
        prevReading = doc;
      }

      const cleanDocs = docsToInsert.map(({ _slotScenario, _evaluation, ...persisted }) => persisted);
      const inserted = await DemoReading.insertMany(cleanDocs, { ordered: true });
      totalReadings += inserted.length;
      stationTimestamps[station.nodeId] = now;

      // Process transition readings chronologically to generate authentic matching DemoAlerts & DemoNotifications
      for (let i = 0; i < inserted.length; i += 1) {
        const readingDoc = inserted[i];
        const evaluation = docsToInsert[i]._evaluation;
        const prevEval = i > 0 ? docsToInsert[i - 1]._evaluation : null;
        const isLast = i === inserted.length - 1;
        const shouldEvaluateLifecycle =
          evaluation.hasBreach ||
          (prevEval && prevEval.hasBreach) ||
          isLast;

        if (!shouldEvaluateLifecycle) continue;

        const alertsSummary = await alertService.processReadingAlerts(readingDoc, evaluation, {
          AlertModel: DemoAlert
        });

        if (alertsSummary.created && alertsSummary.created.length > 0) {
          totalAlertsCreated += alertsSummary.created.length;
          const notifs = await notificationService.handleNewAlerts(alertsSummary.created, readingDoc, {
            NotificationModel: DemoNotification,
            simulateDelivery: true,
            timestamp: readingDoc.timestamp
          });
          totalNotificationsCreated += notifs.length;
        }
      }
    }

    const enabledValue = options.enabled !== undefined
      ? Boolean(options.enabled)
      : (existingConfig ? existingConfig.enabled : env.DEMO_MODE_DEFAULT);

    await DemoConfig.findOneAndUpdate(
      { key: SHOWCASE_KEY },
      {
        $set: {
          key: SHOWCASE_KEY,
          enabled: enabledValue,
          showcaseNodeId: RED_STATION_ID,
          stationScenarios: { ...DEFAULT_DEMO_SCENARIOS },
          stationTimestamps,
          tickCount: 0,
          totalReadingsGenerated: totalReadings,
          lastTickAt: now,
          lastResetAt: now,
          initializedAt: existingConfig?.initializedAt || now
        }
      },
      { upsert: true, new: true }
    );

    invalidateDemoCache();

    return {
      seeded: true,
      enabled: enabledValue,
      stationCount: effectiveStations.length,
      readingsInserted: totalReadings,
      alertsCreated: totalAlertsCreated,
      notificationsCreated: totalNotificationsCreated,
      showcaseNodeId: RED_STATION_ID
    };
  })();

  activeSeedPromise = runPromise;
  try {
    return await runPromise;
  } finally {
    activeSeedPromise = null;
  }
}

/**
 * Non-destructive startup initialization for Demo Mode.
 * Runs after MongoDB connects when scheduler starts (disabled in test env unless enabled).
 */
async function initializeDemoMode(options = {}) {
  if (!isConnected()) return { skipped: true, reason: 'db_not_connected' };

  await DemoConfig.updateOne(
    { key: SHOWCASE_KEY },
    {
      $setOnInsert: {
        key: SHOWCASE_KEY,
        enabled: options.enabled !== undefined ? Boolean(options.enabled) : env.DEMO_MODE_DEFAULT,
        showcaseNodeId: RED_STATION_ID,
        stationScenarios: { ...DEFAULT_DEMO_SCENARIOS },
        stationTimestamps: {},
        tickCount: 0,
        totalReadingsGenerated: 0,
        initializedAt: new Date()
      }
    },
    { upsert: true }
  );

  invalidateDemoCache();
  const cfg = await getDemoConfig(true);
  if (!cfg || !cfg.enabled) {
    return { initialized: true, enabled: false, seeded: false };
  }

  return await seedDemoScenario({ forceReset: false });
}

/**
 * Execute one 30-second simulated tick exclusively inside Isolated Demo collections.
 * Preserves 3 Green stations in Safe bounds and keeps NODE-03-KHAN-RIVER-DIV steadily Red
 * while active scenario is breach (or recovers if Admin explicitly switches it).
 */
async function runDemoTick(options = {}) {
  if (!isConnected()) {
    return { skipped: true, reason: 'db_not_connected' };
  }

  const cfg = await getDemoConfig(true);
  if (!cfg || (!cfg.enabled && !options.force)) {
    return { skipped: true, reason: 'demo_mode_disabled' };
  }

  const count = await DemoReading.estimatedDocumentCount();
  if (count === 0) {
    await seedDemoScenario({ forceReset: false });
  }

  const refreshedCfg = await getDemoConfig(true);
  const scenarioMap = mapToPlainObject(refreshedCfg?.stationScenarios, DEFAULT_DEMO_SCENARIOS);
  const stationTimestamps = mapToPlainObject(refreshedCfg?.stationTimestamps, {});

  const [stations, thresholds] = await Promise.all([
    SensorNode.find({ isVirtual: { $ne: false }, status: 'Online' }).sort({ nodeId: 1 }).lean(),
    thresholdService.getActiveThresholds()
  ]);

  if (stations.length === 0) {
    return { stationCount: 0, generatedCount: 0, results: [] };
  }

  const nodeIds = stations.map((s) => s.nodeId);
  const prevDocs = await DemoReading.aggregate([
    { $match: { nodeId: { $in: nodeIds } } },
    { $sort: { timestamp: -1 } },
    { $group: { _id: '$nodeId', doc: { $first: '$$ROOT' } } }
  ]);
  const prevByNode = new Map(prevDocs.map((entry) => [entry._id, entry.doc]));
  const tickTimestamp = options.timestamp instanceof Date ? options.timestamp : new Date();

  const results = await Promise.all(
    stations.map(async (station) => {
      try {
        const activeScenario = scenarioMap[station.nodeId] || DEFAULT_DEMO_SCENARIOS[station.nodeId] || 'normal';
        const prevReading = prevByNode.get(station.nodeId) || null;
        const stationForSim = {
          ...station,
          simulationProfile: {
            ...(station.simulationProfile || {}),
            activeScenario
          }
        };

        const rawGenerated = simulationService.computeNextReadingValues(stationForSim, prevReading, {
          timestamp: tickTimestamp,
          scenarioOverride: activeScenario
        });

        const constrained = enforceShowcaseValues(stationForSim, rawGenerated, activeScenario, thresholds);

        const precomputedEvaluation = thresholdService.evaluateReading(
          {
            nodeId: station.nodeId,
            pH: constrained.pH,
            turbidity: constrained.turbidity,
            tds: constrained.tds,
            temperature: constrained.temperature,
            timestamp: tickTimestamp
          },
          thresholds
        );

        const reading = await DemoReading.create({
          nodeId: station.nodeId,
          pH: constrained.pH,
          turbidity: constrained.turbidity,
          tds: constrained.tds,
          temperature: constrained.temperature,
          overallStatus: precomputedEvaluation.overallStatus || 'Safe',
          source: 'simulated',
          scenario: constrained.scenario,
          timestamp: tickTimestamp
        });

        stationTimestamps[station.nodeId] = tickTimestamp;

        const pipeline = await processEvaluatedReading(reading, {
          evaluateAlerts: options.evaluateAlerts !== false,
          sendNotifications: options.sendNotifications !== false,
          logPrefix: '[DemoService]',
          precomputedEvaluation,
          thresholds,
          ReadingModel: DemoReading,
          AlertModel: DemoAlert,
          NotificationModel: DemoNotification,
          simulateNotificationDelivery: true
        });

        return {
          skipped: false,
          station: stationForSim,
          reading,
          evaluation: pipeline.evaluation,
          alertsSummary: pipeline.alertsSummary,
          notificationsSummary: pipeline.notificationsSummary
        };
      } catch (err) {
        return { skipped: false, error: err.message, station };
      }
    })
  );

  const generatedCount = results.filter((r) => !r.skipped && !r.error).length;

  await DemoConfig.updateOne(
    { key: SHOWCASE_KEY },
    {
      $set: {
        lastTickAt: tickTimestamp,
        stationTimestamps
      },
      $inc: {
        tickCount: 1,
        totalReadingsGenerated: generatedCount
      }
    }
  );

  invalidateDemoCache();
  // Run retention check periodically (every 10th tick) to avoid 5 extra DB queries per 30s tick
  if (((refreshedCfg?.tickCount || 0) + 1) % 10 === 0) {
    await enforceDemoRetention();
  }

  return {
    stationCount: stations.length,
    generatedCount,
    results,
    isDemoMode: true
  };
}

/**
 * Retention management strictly for demo_readings so demo DB stays compact over time.
 */
async function enforceDemoRetention(maxPerNode = MAX_DEMO_READINGS_PER_NODE) {
  if (!isConnected()) return 0;
  let totalDeleted = 0;

  const nodeIds = await DemoReading.distinct('nodeId');
  for (const nodeId of nodeIds) {
    const count = await DemoReading.countDocuments({ nodeId });
    if (count > maxPerNode) {
      const overflow = count - maxPerNode;
      const oldest = await DemoReading.find({ nodeId })
        .sort({ timestamp: 1, _id: 1 })
        .limit(overflow)
        .select('_id')
        .lean();

      if (oldest.length > 0) {
        const res = await DemoReading.deleteMany({ _id: { $in: oldest.map((d) => d._id) } });
        totalDeleted += res.deletedCount || 0;
      }
    }
  }

  return totalDeleted;
}

/**
 * Change a single virtual station's scenario strictly inside Isolated Demo Mode.
 */
async function setDemoStationScenario(nodeId, scenarioInput, options = {}) {
  const normalizedNodeId = nodeId.trim().toUpperCase();
  const normalizedScenario = simulationService.normalizeScenarioInput(scenarioInput);
  if (!normalizedScenario) {
    throw new Error(`Unsupported simulation scenario '${scenarioInput}'`);
  }

  const station = await SensorNode.findOne({ nodeId: normalizedNodeId }).lean();
  if (!station) {
    throw new Error(`Virtual station '${normalizedNodeId}' not found`);
  }

  const isRecoveryAction = normalizedScenario === 'recovery';
  const storedScenario = isRecoveryAction ? 'normal' : normalizedScenario;
  const now = new Date();

  const cfg = await getDemoConfig(true);
  const nextScenarios = mapToPlainObject(cfg?.stationScenarios, DEFAULT_DEMO_SCENARIOS);
  nextScenarios[normalizedNodeId] = storedScenario;

  const stationTimestamps = mapToPlainObject(cfg?.stationTimestamps, {});
  stationTimestamps[normalizedNodeId] = now;

  await DemoConfig.findOneAndUpdate(
    { key: SHOWCASE_KEY },
    {
      $set: {
        stationScenarios: nextScenarios,
        stationTimestamps
      }
    },
    { upsert: true }
  );
  invalidateDemoCache();

  let latestReading = null;
  if (options.triggerTick !== false && station.status === 'Online') {
    const [prevReading, thresholds] = await Promise.all([
      DemoReading.findOne({ nodeId: normalizedNodeId }).sort({ timestamp: -1 }).lean(),
      thresholdService.getActiveThresholds()
    ]);

    const stationForSim = {
      ...station,
      simulationProfile: {
        ...(station.simulationProfile || {}),
        activeScenario: storedScenario
      }
    };

    const rawGenerated = simulationService.computeNextReadingValues(stationForSim, prevReading, {
      timestamp: options.timestamp || now,
      scenarioOverride: storedScenario
    });
    const constrained = enforceShowcaseValues(stationForSim, rawGenerated, storedScenario, thresholds);
    const preEval = thresholdService.evaluateReading(
      {
        nodeId: normalizedNodeId,
        pH: constrained.pH,
        turbidity: constrained.turbidity,
        tds: constrained.tds,
        temperature: constrained.temperature,
        timestamp: options.timestamp || now
      },
      thresholds
    );

    latestReading = await DemoReading.create({
      nodeId: normalizedNodeId,
      pH: constrained.pH,
      turbidity: constrained.turbidity,
      tds: constrained.tds,
      temperature: constrained.temperature,
      overallStatus: preEval.overallStatus || 'Safe',
      source: 'simulated',
      scenario: constrained.scenario,
      timestamp: options.timestamp || now
    });

    await processEvaluatedReading(latestReading, {
      evaluateAlerts: true,
      sendNotifications: true,
      logPrefix: '[DemoService]',
      precomputedEvaluation: preEval,
      thresholds,
      ReadingModel: DemoReading,
      AlertModel: DemoAlert,
      NotificationModel: DemoNotification,
      simulateNotificationDelivery: true
    });
  }

  return {
    nodeId: normalizedNodeId,
    requestedScenario: normalizedScenario,
    activeScenario: storedScenario,
    isRecoveryAction,
    station: {
      ...station,
      lastSeen: now,
      simulationProfile: {
        ...(station.simulationProfile || {}),
        activeScenario: storedScenario,
        scenarioStartedAt: now,
        lastSimulatedAt: now
      }
    },
    tickResult: latestReading ? { reading: latestReading } : null
  };
}

/**
 * Enable or disable Isolated Demo Showcase Mode without modifying production data.
 */
async function toggleDemoMode(enabled) {
  if (!isConnected()) {
    throw new Error('Database not connected');
  }

  const nextEnabled = Boolean(enabled);
  const existingCount = await DemoReading.estimatedDocumentCount();

  if (nextEnabled && existingCount === 0) {
    await seedDemoScenario({ forceReset: false, enabled: true });
  } else {
    await DemoConfig.findOneAndUpdate(
      { key: SHOWCASE_KEY },
      {
        $set: { enabled: nextEnabled },
        $setOnInsert: {
          key: SHOWCASE_KEY,
          showcaseNodeId: RED_STATION_ID,
          stationScenarios: { ...DEFAULT_DEMO_SCENARIOS },
          initializedAt: new Date()
        }
      },
      { upsert: true }
    );
    invalidateDemoCache();
  }

  return await getDemoSummary();
}

/**
 * Return structured summary of Demo Showcase state & 3-green / 1-red breakdown.
 */
async function getDemoSummary() {
  if (!isConnected()) {
    return {
      enabled: false,
      showcaseNodeId: RED_STATION_ID,
      stationSummary: { safeCount: 0, alertCount: 0, totalStations: 0 }
    };
  }

  const [cfg, stations, readingsCount, activeAlerts, alertsCount, notificationsCount] = await Promise.all([
    getDemoConfig(true),
    SensorNode.find({ isVirtual: { $ne: false } }).sort({ nodeId: 1 }).lean(),
    DemoReading.countDocuments({}),
    DemoAlert.find({ status: 'Active' }).select('nodeId parameter value severity').lean(),
    DemoAlert.countDocuments({}),
    DemoNotification.countDocuments({})
  ]);

  const nodeIds = stations.map((s) => s.nodeId);
  const latestAgg = nodeIds.length > 0
    ? await DemoReading.aggregate([
        { $match: { nodeId: { $in: nodeIds } } },
        { $sort: { timestamp: -1 } },
        { $group: { _id: '$nodeId', doc: { $first: '$$ROOT' } } }
      ])
    : [];
  const latestMap = new Map(latestAgg.map((e) => [e._id, e.doc]));
  const scenarios = mapToPlainObject(cfg?.stationScenarios, DEFAULT_DEMO_SCENARIOS);
  const alertNodeIds = new Set(activeAlerts.map((a) => a.nodeId));

  let greenCount = 0;
  let redCount = 0;
  const stationStates = stations.map((s) => {
    const latest = latestMap.get(s.nodeId);
    const isRed = alertNodeIds.has(s.nodeId) || latest?.overallStatus === 'Unsafe';
    if (isRed) redCount += 1;
    else greenCount += 1;

    return {
      nodeId: s.nodeId,
      name: s.name,
      activeScenario: scenarios[s.nodeId] || 'normal',
      overallStatus: latest?.overallStatus || 'Safe',
      colorState: isRed ? 'red' : 'green',
      hasActiveAlert: alertNodeIds.has(s.nodeId)
    };
  });

  return {
    enabled: Boolean(cfg?.enabled),
    isolated: true,
    showcaseNodeId: cfg?.showcaseNodeId || RED_STATION_ID,
    lastResetAt: cfg?.lastResetAt || null,
    lastTickAt: cfg?.lastTickAt || null,
    tickCount: cfg?.tickCount || 0,
    readingsCount,
    activeAlertsCount: activeAlerts.length,
    totalAlertsCount: alertsCount,
    notificationsCount,
    stationSummary: {
      totalStations: stations.length,
      greenStations: greenCount,
      redStations: redCount,
      stations: stationStates
    }
  };
}

/**
 * Fetch stations overlaid cleanly with Isolated Demo Mode scenarios and latest readings.
 */
async function fetchDemoStationsWithLatestReadings() {
  const [stations, cfg] = await Promise.all([
    SensorNode.find({ isVirtual: { $ne: false } }).sort({ nodeId: 1 }).lean(),
    getDemoConfig()
  ]);

  if (stations.length === 0) return [];

  const nodeIds = stations.map((s) => s.nodeId);
  const latestAgg = await DemoReading.aggregate([
    { $match: { nodeId: { $in: nodeIds } } },
    { $sort: { timestamp: -1 } },
    { $group: { _id: '$nodeId', doc: { $first: '$$ROOT' } } }
  ]);
  const readingMap = new Map(latestAgg.map((e) => [e._id, e.doc]));
  const scenarioMap = mapToPlainObject(cfg?.stationScenarios, DEFAULT_DEMO_SCENARIOS);
  const timestampMap = mapToPlainObject(cfg?.stationTimestamps, {});

  return stations.map((st) => {
    const activeScenario = scenarioMap[st.nodeId] || DEFAULT_DEMO_SCENARIOS[st.nodeId] || 'normal';
    const lastTs = timestampMap[st.nodeId] || cfg?.lastTickAt || st.lastSeen;
    const latest = readingMap.get(st.nodeId) || null;
    return {
      ...st,
      lastSeen: latest?.timestamp || lastTs,
      simulationProfile: {
        ...(st.simulationProfile || {}),
        activeScenario,
        lastSimulatedAt: latest?.timestamp || lastTs
      },
      latestReading: latest
    };
  });
}

module.exports = {
  SHOWCASE_KEY,
  RED_STATION_ID,
  DEFAULT_DEMO_SCENARIOS,
  invalidateDemoCache,
  getDemoConfig,
  isDemoModeActive,
  isDemoModeRequest,
  seedDemoScenario,
  initializeDemoMode,
  runDemoTick,
  enforceDemoRetention,
  setDemoStationScenario,
  toggleDemoMode,
  getDemoSummary,
  fetchDemoStationsWithLatestReadings
};
