const { SensorNode, Reading, Threshold } = require('../models');
const { DEFAULT_THRESHOLDS, VIRTUAL_STATIONS } = require('../config/stations');
const env = require('../config/env');
const { isConnected } = require('../config/db');
const thresholdService = require('./thresholdService');
const { processEvaluatedReading } = require('./telemetryPipelineService');

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

const SCENARIO_DEFINITIONS = {
  normal: {
    key: 'normal',
    label: 'Normal Conditions',
    description: 'Seasonal Indore surface water baselines with smooth diurnal variation.'
  },
  monsoon_runoff: {
    key: 'monsoon_runoff',
    label: 'Monsoon Runoff',
    description: 'Heavy stormwater silt runoff raising turbidity and mildly lowering pH.'
  },
  industrial_effluent: {
    key: 'industrial_effluent',
    label: 'Industrial Effluent',
    description: 'Chemical discharge elevating TDS, turbidity, alkaline pH, and temperature.'
  },
  thermal_spike: {
    key: 'thermal_spike',
    label: 'Temperature Spike',
    description: 'Thermal discharge / extreme surface heating driving water temperature above safe limits.'
  },
  algae_bloom: {
    key: 'algae_bloom',
    label: 'Algal Bloom',
    description: 'Eutrophication raising pH and biogenic turbidity in warm slow-moving water.'
  },
  maintenance: {
    key: 'maintenance',
    label: 'Sensor Maintenance',
    description: 'Calibration hold maintaining steady baseline telemetry during diagnostic inspection.'
  },
  recovery: {
    key: 'recovery',
    label: 'Recovery to Normal',
    description: 'Smooth stepped dilution and stabilization back toward normal station baseline.'
  }
};

const SCENARIO_ALIASES = {
  normal: 'normal',
  normal_conditions: 'normal',
  baseline: 'normal',
  monsoon: 'monsoon_runoff',
  monsoon_runoff: 'monsoon_runoff',
  industrial: 'industrial_effluent',
  effluent: 'industrial_effluent',
  industrial_effluent: 'industrial_effluent',
  thermal: 'thermal_spike',
  thermal_spike: 'thermal_spike',
  temperature_spike: 'thermal_spike',
  heatwave: 'thermal_spike',
  algae: 'algae_bloom',
  algae_bloom: 'algae_bloom',
  algal_bloom: 'algae_bloom',
  maintenance: 'maintenance',
  recovery: 'recovery',
  recover: 'recovery',
  recovery_to_normal: 'recovery'
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function roundTo(value, decimals) {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

/**
 * Symmetric bounded pseudo-Gaussian noise around 0 within [-amplitude, +amplitude]
 */
function centeredNoise(amplitude) {
  const triangular = ((Math.random() + Math.random()) / 2) * 2 - 1;
  return triangular * amplitude;
}

function normalizeScenarioInput(input) {
  if (!input || typeof input !== 'string') return null;
  const key = input.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return SCENARIO_ALIASES[key] || null;
}

function getDefaultProfileForNode(nodeId) {
  const match = VIRTUAL_STATIONS.find((s) => s.nodeId === nodeId);
  if (match && match.simulationProfile) {
    return { ...match.simulationProfile };
  }
  return {
    basePh: 7.3,
    baseTurbidity: 1.8,
    baseTds: 250,
    baseTemperature: 24.0,
    activeScenario: 'normal'
  };
}

function getVolatilityMultiplier(stationType) {
  if (stationType === 'River Canal') return 1.2;
  if (stationType === 'Wetland Reservoir') return 0.95;
  return 0.85;
}

function computeTargetState(station, scenario, timestamp) {
  const defaults = getDefaultProfileForNode(station.nodeId);
  const profile = station.simulationProfile || {};

  const basePh = typeof profile.basePh === 'number' ? profile.basePh : defaults.basePh;
  const baseTurbidity = typeof profile.baseTurbidity === 'number' ? profile.baseTurbidity : defaults.baseTurbidity;
  const baseTds = typeof profile.baseTds === 'number' ? profile.baseTds : defaults.baseTds;
  const baseTemperature = typeof profile.baseTemperature === 'number' ? profile.baseTemperature : defaults.baseTemperature;

  // Smooth diurnal cycle synced to local IST hour
  const istDate = new Date(timestamp.getTime() + IST_OFFSET_MS);
  const hourDecimal = istDate.getUTCHours() + istDate.getUTCMinutes() / 60;
  const tempPhase = Math.sin(((hourDecimal - 8.5) / 24) * 2 * Math.PI);
  const phPhase = Math.sin(((hourDecimal - 7.5) / 24) * 2 * Math.PI);

  let targetPh = basePh + phPhase * 0.08;
  let targetTurbidity = baseTurbidity + Math.abs(tempPhase) * 0.12;
  let targetTds = baseTds + phPhase * 6;
  let targetTemperature = baseTemperature + tempPhase * 1.4;

  switch (scenario) {
    case 'monsoon_runoff':
      targetPh = Math.max(5.85, basePh - 1.15);
      targetTurbidity = Math.max(12.5, baseTurbidity * 4.5);
      targetTds = Math.max(180, baseTds * 0.88 + 45);
      targetTemperature = Math.max(16.0, baseTemperature - 2.4);
      break;
    case 'industrial_effluent':
      targetPh = Math.max(9.15, basePh + 1.85);
      targetTurbidity = Math.max(8.2, baseTurbidity + 5.2);
      targetTds = Math.max(720, baseTds + 360);
      targetTemperature = Math.min(37.5, baseTemperature + 4.2);
      break;
    case 'thermal_spike':
      targetPh = clamp(basePh + 0.25, 6.6, 8.4);
      targetTurbidity = baseTurbidity + 0.65;
      targetTds = baseTds + 45;
      targetTemperature = Math.max(42.5, baseTemperature + 17.5);
      break;
    case 'algae_bloom':
      targetPh = Math.max(8.95, basePh + 1.55);
      targetTurbidity = Math.max(8.4, baseTurbidity + 5.8);
      targetTds = baseTds + 95;
      targetTemperature = Math.min(35.5, baseTemperature + 5.8);
      break;
    case 'maintenance':
    case 'normal':
    default:
      break;
  }

  return {
    basePh,
    baseTurbidity,
    baseTds,
    baseTemperature,
    targetPh: clamp(targetPh, 0, 14),
    targetTurbidity: Math.max(0, targetTurbidity),
    targetTds: Math.max(0, targetTds),
    targetTemperature: clamp(targetTemperature, -10, 80)
  };
}

function stepParameterValue(prevValue, targetValue, alpha, maxDelta, noiseAmp, minBound, maxBound) {
  if (typeof prevValue !== 'number' || !Number.isFinite(prevValue)) {
    return clamp(targetValue + centeredNoise(noiseAmp), minBound, maxBound);
  }
  const desiredDelta = alpha * (targetValue - prevValue) + centeredNoise(noiseAmp);
  const clampedDelta = clamp(desiredDelta, -maxDelta, maxDelta);
  return clamp(prevValue + clampedDelta, minBound, maxBound);
}

/**
 * Compute smooth, realistic next values for all four standardized parameters.
 */
function computeNextReadingValues(station, prevReading = null, options = {}) {
  const timestamp = options.timestamp instanceof Date ? options.timestamp : new Date();
  const activeScenario = options.scenarioOverride || station.simulationProfile?.activeScenario || 'normal';
  const volatility = getVolatilityMultiplier(station.stationType);

  const targets = computeTargetState(station, activeScenario, timestamp);

  const wasInEvent = Boolean(
    prevReading &&
    typeof prevReading.scenario === 'string' &&
    prevReading.scenario !== 'normal'
  );

  const isTransitioning = activeScenario !== 'normal' || wasInEvent;
  const alpha = isTransitioning ? 0.45 : 0.25;

  const maxStep = isTransitioning
    ? { pH: 0.65, turbidity: 3.5, tds: 110, temperature: 4.0 }
    : { pH: 0.15, turbidity: 0.55, tds: 18, temperature: 0.45 };

  const noise = activeScenario === 'maintenance'
    ? { pH: 0.01, turbidity: 0.03, tds: 1.5, temperature: 0.05 }
    : activeScenario === 'normal'
      ? { pH: 0.04 * volatility, turbidity: 0.12 * volatility, tds: 6.5 * volatility, temperature: 0.16 * volatility }
      : { pH: 0.07 * volatility, turbidity: 0.35 * volatility, tds: 14 * volatility, temperature: 0.25 * volatility };

  const nextPh = roundTo(
    stepParameterValue(prevReading?.pH, targets.targetPh, alpha, maxStep.pH, noise.pH, 0.0, 14.0),
    2
  );
  const nextTurbidity = roundTo(
    stepParameterValue(prevReading?.turbidity, targets.targetTurbidity, alpha, maxStep.turbidity, noise.turbidity, 0.0, 1000.0),
    2
  );
  const nextTds = roundTo(
    stepParameterValue(prevReading?.tds, targets.targetTds, alpha, maxStep.tds, noise.tds, 0.0, 10000.0),
    1
  );
  const nextTemperature = roundTo(
    stepParameterValue(prevReading?.temperature, targets.targetTemperature, alpha, maxStep.temperature, noise.temperature, -10.0, 80.0),
    2
  );

  // Label transition back to baseline as 'recovery' until values settle near normal baseline
  let readingScenario = activeScenario;
  if (activeScenario === 'normal' && wasInEvent) {
    const stillRecovering =
      Math.abs(nextPh - targets.targetPh) > 0.25 ||
      Math.abs(nextTurbidity - targets.targetTurbidity) > 0.8 ||
      Math.abs(nextTds - targets.targetTds) > 35 ||
      Math.abs(nextTemperature - targets.targetTemperature) > 1.5;
    readingScenario = stillRecovering ? 'recovery' : 'normal';
  }

  return {
    pH: nextPh,
    turbidity: nextTurbidity,
    tds: nextTds,
    temperature: nextTemperature,
    scenario: readingScenario
  };
}

/**
 * Non-destructive startup initialization:
 * - Ensures all 4 baseline thresholds exist ($setOnInsert only)
 * - Ensures all 4 canonical virtual stations exist ($setOnInsert only)
 * - Populates missing simulationProfile subfields on upgraded legacy stations without overwriting custom values
 */
async function initializeSimulation() {
  for (const t of DEFAULT_THRESHOLDS) {
    await Threshold.updateOne(
      { parameter: t.parameter },
      { $setOnInsert: t },
      { upsert: true }
    );
  }

  for (const station of VIRTUAL_STATIONS) {
    await SensorNode.updateOne(
      { nodeId: station.nodeId },
      { $setOnInsert: station },
      { upsert: true }
    );

    // Upgrade pre-Phase-1 station docs lacking simulationProfile without touching custom metadata
    await SensorNode.updateOne(
      { nodeId: station.nodeId, 'simulationProfile.basePh': { $exists: false } },
      {
        $set: {
          stationType: station.stationType,
          isVirtual: station.isVirtual,
          simulationProfile: station.simulationProfile
        }
      }
    );
  }

  const stations = await SensorNode.find({ isVirtual: { $ne: false } }).lean();
  return {
    stationCount: stations.length,
    stations
  };
}

/**
 * Generate and store a single simulated reading for one virtual station and
 * run threshold -> alert -> notification processing.
 */
async function generateAndPersistReading(stationOrNodeId, options = {}) {
  const station = typeof stationOrNodeId === 'string'
    ? await SensorNode.findOne({ nodeId: stationOrNodeId.trim().toUpperCase() }).lean()
    : stationOrNodeId;

  if (!station) {
    throw new Error(`Virtual station '${stationOrNodeId}' not found`);
  }

  if (station.status !== 'Online' && !options.force) {
    return { skipped: true, reason: `Station status is ${station.status}`, station };
  }

  const timestamp = options.timestamp instanceof Date ? options.timestamp : new Date();
  const [prevReading, thresholds] = await Promise.all([
    options.prevReading !== undefined
      ? Promise.resolve(options.prevReading)
      : Reading.findOne({ nodeId: station.nodeId })
          .sort({ timestamp: -1 })
          .select('pH turbidity tds temperature scenario timestamp')
          .lean(),
    Array.isArray(options.thresholds)
      ? Promise.resolve(options.thresholds)
      : thresholdService.getActiveThresholds()
  ]);

  const generated = computeNextReadingValues(station, prevReading, {
    timestamp,
    scenarioOverride: options.scenarioOverride
  });

  const precomputedEvaluation = thresholdService.evaluateReading(
    {
      nodeId: station.nodeId,
      pH: generated.pH,
      turbidity: generated.turbidity,
      tds: generated.tds,
      temperature: generated.temperature,
      timestamp
    },
    thresholds
  );

  const reading = await Reading.create({
    nodeId: station.nodeId,
    pH: generated.pH,
    turbidity: generated.turbidity,
    tds: generated.tds,
    temperature: generated.temperature,
    overallStatus: precomputedEvaluation.overallStatus || 'Safe',
    source: 'simulated',
    scenario: generated.scenario,
    timestamp
  });

  const nodeUpdatePromise = options.updateNodeTimestamps !== false
    ? (() => {
        const updateFields = { 'simulationProfile.lastSimulatedAt': timestamp };
        if (!station.lastSeen || new Date(station.lastSeen).getTime() <= timestamp.getTime()) {
          updateFields.lastSeen = timestamp;
        }
        return SensorNode.updateOne({ _id: station._id }, { $set: updateFields });
      })()
    : Promise.resolve();

  const [, pipeline] = await Promise.all([
    nodeUpdatePromise,
    processEvaluatedReading(reading, {
      evaluateAlerts: options.evaluateAlerts !== false,
      sendNotifications: options.sendNotifications !== false,
      logPrefix: '[SimulationService]',
      precomputedEvaluation,
      thresholds
    })
  ]);

  return {
    skipped: false,
    station,
    reading,
    evaluation: pipeline.evaluation,
    alertsSummary: pipeline.alertsSummary,
    notificationsSummary: pipeline.notificationsSummary
  };
}

/**
 * Execute one simulation cycle across all Online virtual stations.
 */
async function runSimulationTick(options = {}) {
  const [stations, thresholds] = await Promise.all([
    SensorNode.find({
      isVirtual: { $ne: false },
      status: 'Online'
    }).lean(),
    Array.isArray(options.thresholds)
      ? Promise.resolve(options.thresholds)
      : thresholdService.getActiveThresholds()
  ]);

  if (stations.length === 0) {
    return { stationCount: 0, generatedCount: 0, results: [] };
  }

  // Batch-load each station's latest previous reading in a single aggregation
  const nodeIds = stations.map((s) => s.nodeId);
  const prevDocs = await Reading.aggregate([
    { $match: { nodeId: { $in: nodeIds } } },
    { $sort: { timestamp: -1 } },
    { $group: { _id: '$nodeId', doc: { $first: '$$ROOT' } } }
  ]);
  const prevByNode = new Map(prevDocs.map((entry) => [entry._id, entry.doc]));
  const tickTimestamp = options.timestamp || new Date();

  const results = await Promise.all(
    stations.map(async (station) => {
      if (!isConnected() || (typeof options.shouldContinue === 'function' && !options.shouldContinue())) {
        return { skipped: true, reason: 'stopped_or_disconnected', station };
      }
      try {
        return await generateAndPersistReading(station, {
          timestamp: tickTimestamp,
          prevReading: prevByNode.get(station.nodeId) || null,
          thresholds,
          evaluateAlerts: options.evaluateAlerts !== false,
          sendNotifications: options.sendNotifications !== false
        });
      } catch (err) {
        if (!isConnected()) {
          return { skipped: true, reason: 'db_disconnected', station };
        }
        console.error(`[SimulationService] Tick failed for ${station.nodeId}:`, err.message);
        return { skipped: false, error: err.message, station };
      }
    })
  );

  return {
    stationCount: stations.length,
    generatedCount: results.filter((r) => !r.skipped && !r.error).length,
    results
  };
}

/**
 * Change a station's active environmental scenario or trigger recovery to normal.
 */
async function setStationScenario(nodeId, scenarioInput, options = {}) {
  if (!nodeId || typeof nodeId !== 'string') {
    throw new Error('Valid nodeId is required');
  }
  const normalizedNodeId = nodeId.trim().toUpperCase();
  const normalizedScenario = normalizeScenarioInput(scenarioInput);

  if (!normalizedScenario) {
    throw new Error(`Unsupported simulation scenario '${scenarioInput}'`);
  }

  const station = await SensorNode.findOne({ nodeId: normalizedNodeId });
  if (!station) {
    throw new Error(`Virtual station '${normalizedNodeId}' not found`);
  }

  const isRecoveryAction = normalizedScenario === 'recovery';
  const storedScenario = isRecoveryAction ? 'normal' : normalizedScenario;
  const now = new Date();

  if (!station.simulationProfile) {
    station.simulationProfile = getDefaultProfileForNode(normalizedNodeId);
  }
  station.simulationProfile.activeScenario = storedScenario;
  station.simulationProfile.scenarioStartedAt = now;
  await station.save();

  let tickResult = null;
  if (options.triggerTick) {
    tickResult = await generateAndPersistReading(station.toObject(), {
      force: true,
      timestamp: options.timestamp || now
    });
  }

  return {
    nodeId: station.nodeId,
    requestedScenario: normalizedScenario,
    activeScenario: storedScenario,
    isRecoveryAction,
    station: station.toObject(),
    tickResult
  };
}

/**
 * Backfill historical baseline readings for each Online virtual station without
 * duplicating existing timestamps or re-triggering live SMS notifications.
 */
async function backfillHistoricalReadings(options = {}) {
  const hours = options.hours !== undefined ? options.hours : env.SIMULATION_BACKFILL_HOURS;
  const stepMinutes = options.stepMinutes !== undefined ? options.stepMinutes : env.SIMULATION_BACKFILL_STEP_MINUTES;

  if (!Number.isFinite(hours) || hours <= 0 || !Number.isFinite(stepMinutes) || stepMinutes < 1) {
    return { insertedCount: 0, skippedSlots: 0, stationCount: 0 };
  }

  const now = options.now instanceof Date ? options.now : new Date();
  const stepMs = stepMinutes * 60 * 1000;
  const windowStart = new Date(now.getTime() - hours * 60 * 60 * 1000);
  const toleranceMs = stepMs * 0.6;

  const [stations, thresholds] = await Promise.all([
    SensorNode.find({
      isVirtual: { $ne: false },
      status: 'Online'
    }).lean(),
    thresholdService.getActiveThresholds()
  ]);

  let totalInserted = 0;
  let totalSkipped = 0;

  for (const station of stations) {
    const existing = await Reading.find({
      nodeId: station.nodeId,
      timestamp: { $gte: new Date(windowStart.getTime() - toleranceMs), $lte: now }
    })
      .sort({ timestamp: 1 })
      .select('pH turbidity tds temperature scenario timestamp')
      .lean();

    let prevReading = null;
    let latestInsertedAt = null;
    const docsToInsert = [];

    for (let ts = windowStart.getTime(); ts <= now.getTime() - stepMs; ts += stepMs) {
      const matchExisting = existing.find(
        (r) => Math.abs(new Date(r.timestamp).getTime() - ts) <= toleranceMs
      );

      if (matchExisting) {
        totalSkipped += 1;
        prevReading = matchExisting;
        continue;
      }

      const slotDate = new Date(ts);
      const generated = computeNextReadingValues(station, prevReading, {
        timestamp: slotDate,
        scenarioOverride: 'normal'
      });

      const evaluation = thresholdService.evaluateReading(
        {
          nodeId: station.nodeId,
          pH: generated.pH,
          turbidity: generated.turbidity,
          tds: generated.tds,
          temperature: generated.temperature,
          timestamp: slotDate
        },
        thresholds
      );

      const doc = {
        nodeId: station.nodeId,
        pH: generated.pH,
        turbidity: generated.turbidity,
        tds: generated.tds,
        temperature: generated.temperature,
        overallStatus: evaluation.overallStatus || 'Safe',
        source: 'simulated',
        scenario: generated.scenario,
        timestamp: slotDate
      };

      docsToInsert.push(doc);
      prevReading = doc;
      latestInsertedAt = slotDate;
    }

    if (docsToInsert.length > 0) {
      await Reading.insertMany(docsToInsert, { ordered: false });
      totalInserted += docsToInsert.length;
    }

    if (latestInsertedAt && (!station.lastSeen || new Date(station.lastSeen).getTime() < latestInsertedAt.getTime())) {
      await SensorNode.updateOne(
        { _id: station._id },
        {
          $set: {
            lastSeen: latestInsertedAt,
            'simulationProfile.lastSimulatedAt': latestInsertedAt
          }
        }
      );
    }
  }

  return {
    stationCount: stations.length,
    insertedCount: totalInserted,
    skippedSlots: totalSkipped
  };
}

/**
 * Non-destructive retention management:
 * Prunes ONLY old `source: 'simulated'` readings exceeding retentionDays or maxPerNode.
 * Never removes 'manual', 'seed', alerts, users, or thresholds.
 */
async function enforceRetentionPolicy(options = {}) {
  const retentionDays = options.retentionDays !== undefined ? options.retentionDays : env.SIMULATION_RETENTION_DAYS;
  const maxPerNode = options.maxPerNode !== undefined ? options.maxPerNode : env.SIMULATION_MAX_READINGS_PER_NODE;
  const now = options.now instanceof Date ? options.now : new Date();

  let deletedByAge = 0;
  if (Number.isFinite(retentionDays) && retentionDays > 0) {
    const cutoff = new Date(now.getTime() - retentionDays * 24 * 60 * 60 * 1000);
    const ageRes = await Reading.deleteMany({
      source: 'simulated',
      timestamp: { $lt: cutoff }
    });
    deletedByAge = ageRes.deletedCount || 0;
  }

  let deletedByCap = 0;
  if (Number.isFinite(maxPerNode) && maxPerNode > 0) {
    const nodeIds = await Reading.distinct('nodeId', { source: 'simulated' });
    for (const nodeId of nodeIds) {
      const count = await Reading.countDocuments({ nodeId, source: 'simulated' });
      if (count > maxPerNode) {
        const overflow = count - maxPerNode;
        const oldestOverflow = await Reading.find({ nodeId, source: 'simulated' })
          .sort({ timestamp: 1, _id: 1 })
          .limit(overflow)
          .select('_id')
          .lean();

        if (oldestOverflow.length > 0) {
          const ids = oldestOverflow.map((doc) => doc._id);
          const capRes = await Reading.deleteMany({ _id: { $in: ids } });
          deletedByCap += capRes.deletedCount || 0;
        }
      }
    }
  }

  return {
    deletedByAge,
    deletedByCap,
    totalDeleted: deletedByAge + deletedByCap
  };
}

module.exports = {
  SCENARIO_DEFINITIONS,
  normalizeScenarioInput,
  computeNextReadingValues,
  initializeSimulation,
  generateAndPersistReading,
  runSimulationTick,
  setStationScenario,
  backfillHistoricalReadings,
  enforceRetentionPolicy
};
