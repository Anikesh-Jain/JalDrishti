const { SensorNode, Reading, DemoReading } = require('../models');
const simulationService = require('../services/simulationService');
const simulationScheduler = require('../services/simulationScheduler');
const demoService = require('../services/demoService');

function formatSanitizedReading(reading) {
  if (!reading) return null;
  return {
    id: reading._id ? reading._id.toString() : reading.id || null,
    nodeId: reading.nodeId,
    pH: reading.pH,
    turbidity: reading.turbidity,
    tds: reading.tds,
    temperature: reading.temperature,
    overallStatus: reading.overallStatus || 'Safe',
    source: reading.source || 'simulated',
    scenario: reading.scenario || 'normal',
    timestamp: reading.timestamp
  };
}

function formatSanitizedStation(station, latestReading = null) {
  const profile = station.simulationProfile || {};
  return {
    id: station._id ? station._id.toString() : null,
    nodeId: station.nodeId,
    name: station.name,
    stationType: station.stationType || 'Virtual Station',
    isVirtual: station.isVirtual !== false,
    status: station.status || 'Online',
    location: {
      latitude: station.location?.latitude ?? null,
      longitude: station.location?.longitude ?? null,
      address: station.location?.address || ''
    },
    lastSeen: station.lastSeen || null,
    simulationProfile: {
      basePh: profile.basePh ?? 7.3,
      baseTurbidity: profile.baseTurbidity ?? 1.8,
      baseTds: profile.baseTds ?? 250,
      baseTemperature: profile.baseTemperature ?? 24.0,
      activeScenario: profile.activeScenario || 'normal',
      scenarioStartedAt: profile.scenarioStartedAt || null,
      lastSimulatedAt: profile.lastSimulatedAt || null
    },
    latestReading: formatSanitizedReading(latestReading)
  };
}

async function fetchStationsWithLatestReadings() {
  const stations = await SensorNode.find({ isVirtual: { $ne: false } })
    .sort({ nodeId: 1 })
    .lean();

  if (stations.length === 0) {
    return [];
  }

  const nodeIds = stations.map((s) => s.nodeId);
  const latestReadingsAgg = await Reading.aggregate([
    { $match: { nodeId: { $in: nodeIds } } },
    { $sort: { timestamp: -1 } },
    { $group: { _id: '$nodeId', doc: { $first: '$$ROOT' } } }
  ]);

  const readingMap = new Map(
    latestReadingsAgg.map((item) => [item._id, item.doc])
  );

  return stations.map((station) =>
    formatSanitizedStation(station, readingMap.get(station.nodeId) || null)
  );
}

/**
 * Retrieve global simulation scheduler status, virtual station states, and available scenarios.
 * GET /api/simulation/status (Admin only)
 */
const getSimulationStatus = async (req, res, next) => {
  try {
    const isDemoMode = await demoService.isDemoModeRequest(req);
    const schedulerStatus = simulationScheduler.getStatus();
    const [stations, demoSummary] = await Promise.all([
      isDemoMode ? demoService.fetchDemoStationsWithLatestReadings() : fetchStationsWithLatestReadings(),
      demoService.getDemoSummary()
    ]);
    const scenarios = Object.values(simulationService.SCENARIO_DEFINITIONS);

    return res.status(200).json({
      success: true,
      demoMode: isDemoMode,
      data: {
        scheduler: {
          isRunning: schedulerStatus.isRunning,
          isTickInProgress: schedulerStatus.isTickInProgress,
          autoStartEnabled: schedulerStatus.autoStartEnabled,
          intervalMs: schedulerStatus.intervalMs,
          retentionIntervalMs: schedulerStatus.retentionIntervalMs,
          tickCount: schedulerStatus.tickCount,
          totalReadingsGenerated: schedulerStatus.totalReadingsGenerated,
          lastTickAt: schedulerStatus.lastTickAt,
          lastRetentionAt: schedulerStatus.lastRetentionAt,
          lastError: schedulerStatus.lastError,
          startedAt: schedulerStatus.startedAt
        },
        demoShowcase: demoSummary,
        stationCount: stations.length,
        stations,
        availableScenarios: scenarios
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Retrieve simulation status and active scenario for each virtual monitoring station.
 * GET /api/simulation/stations (Admin only)
 */
const getSimulationStations = async (req, res, next) => {
  try {
    const isDemoMode = await demoService.isDemoModeRequest(req);
    const stations = isDemoMode
      ? await demoService.fetchDemoStationsWithLatestReadings()
      : await fetchStationsWithLatestReadings();
    return res.status(200).json({
      success: true,
      demoMode: isDemoMode,
      count: stations.length,
      data: stations
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Return available environmental simulation scenario definitions.
 * GET /api/simulation/scenarios (Admin only)
 */
const getSimulationScenarios = async (req, res, next) => {
  try {
    const scenarios = Object.values(simulationService.SCENARIO_DEFINITIONS);
    return res.status(200).json({
      success: true,
      count: scenarios.length,
      data: scenarios
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Trigger or update an environmental scenario for a specific virtual station.
 * POST /api/simulation/stations/:nodeId/scenario (Admin only)
 */
const updateStationScenario = async (req, res, next) => {
  try {
    const nodeId = req.normalizedNodeId;
    const { scenario, triggerTick } = req.validatedScenario;

    const existingStation = await SensorNode.findOne({ nodeId }).lean();
    if (!existingStation) {
      return res.status(404).json({
        error: `Virtual monitoring station '${nodeId}' not found`
      });
    }

    const isDemoMode = await demoService.isDemoModeRequest(req);
    const shouldTriggerTick = triggerTick && existingStation.status === 'Online';
    const result = isDemoMode
      ? await demoService.setDemoStationScenario(nodeId, scenario, { triggerTick: shouldTriggerTick })
      : await simulationService.setStationScenario(nodeId, scenario, { triggerTick: shouldTriggerTick });

    const ActiveReadingModel = isDemoMode ? DemoReading : Reading;
    const latestReading = result.tickResult?.reading
      ? result.tickResult.reading
      : await ActiveReadingModel.findOne({ nodeId }).sort({ timestamp: -1 }).lean();

    return res.status(200).json({
      success: true,
      demoMode: isDemoMode,
      message: result.isRecoveryAction
        ? `Station ${nodeId} switched to recovery toward normal baseline`
        : `Station ${nodeId} scenario updated to '${result.activeScenario}'`,
      data: {
        nodeId: result.nodeId,
        requestedScenario: result.requestedScenario,
        activeScenario: result.activeScenario,
        isRecoveryAction: result.isRecoveryAction,
        station: formatSanitizedStation(result.station, latestReading),
        latestReading: formatSanitizedReading(latestReading)
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Manually trigger one simulation cycle across all Online virtual stations.
 * POST /api/simulation/tick (Admin only)
 */
const triggerManualTick = async (req, res, next) => {
  try {
    const outcome = await simulationScheduler.executeTick({
      runRetention: false,
      allowWhenStopped: true
    });

    if (outcome.skipped) {
      return res.status(409).json({
        success: false,
        error: `Simulation tick skipped: ${outcome.reason}`
      });
    }

    const readings = (outcome.results || [])
      .filter((r) => !r.skipped && r.reading)
      .map((r) => formatSanitizedReading(r.reading));

    return res.status(200).json({
      success: true,
      message: `Generated simulated readings for ${outcome.generatedCount} virtual station(s)`,
      data: {
        stationCount: outcome.stationCount,
        generatedCount: outcome.generatedCount,
        readings
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Retrieve Isolated Demo Showcase status and 3-green / 1-red fleet breakdown.
 * GET /api/simulation/demo (Admin only)
 */
const getDemoShowcaseStatus = async (req, res, next) => {
  try {
    const summary = await demoService.getDemoSummary();
    return res.status(200).json({
      success: true,
      data: summary
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Reset Isolated Demo Showcase back to initial 3-green + 1-red (NODE-03-KHAN-RIVER-DIV) state.
 * POST /api/simulation/demo/reset (Admin only)
 */
const resetDemoShowcase = async (req, res, next) => {
  try {
    const seedResult = await demoService.seedDemoScenario({
      forceReset: true,
      enabled: true
    });
    const summary = await demoService.getDemoSummary();

    return res.status(200).json({
      success: true,
      message: 'Demo showcase reset cleanly (3 Green Safe stations, 1 Red Breach at NODE-03-KHAN-RIVER-DIV)',
      data: {
        seed: seedResult,
        demoShowcase: summary
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Enable or disable Isolated Demo Showcase Mode without altering production telemetry.
 * POST /api/simulation/demo/toggle (Admin only)
 */
const toggleDemoShowcase = async (req, res, next) => {
  try {
    const { enabled } = req.body || {};
    if (typeof enabled !== 'boolean') {
      return res.status(400).json({
        error: 'Request body must include boolean "enabled"'
      });
    }

    const summary = await demoService.toggleDemoMode(enabled);
    return res.status(200).json({
      success: true,
      message: enabled
        ? 'Isolated Demo Showcase Mode enabled (production telemetry preserved)'
        : 'Demo Showcase Mode disabled (switched back to standard telemetry collections)',
      data: summary
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getSimulationStatus,
  getSimulationStations,
  getSimulationScenarios,
  updateStationScenario,
  triggerManualTick,
  getDemoShowcaseStatus,
  resetDemoShowcase,
  toggleDemoShowcase
};
