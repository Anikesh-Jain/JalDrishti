const env = require('../config/env');
const { isConnected } = require('../config/db');
const simulationService = require('./simulationService');
const demoService = require('./demoService');

/**
 * JalDrishti Software Simulation Auto-Scheduler
 *
 * Lifecycle guarantees:
 * - Starts ONLY after MongoDB connects
 * - Remains disabled during automated tests unless explicitly allowed/forced
 * - Prevents overlapping ticks and concurrent startup via promise/mutex guards
 * - Runs startup initialization, non-duplicating historical backfill, and periodic retention cleanup
 */

const state = {
  isRunning: false,
  isTickInProgress: false,
  startupPromise: null,
  activeTickPromise: null,
  intervalHandle: null,
  intervalMs: env.SIMULATION_INTERVAL_MS,
  retentionIntervalMs: env.SIMULATION_RETENTION_CHECK_INTERVAL_MS,
  tickCount: 0,
  totalReadingsGenerated: 0,
  lastTickAt: null,
  lastRetentionAt: null,
  lastError: null,
  startedAt: null
};

function isTestEnvironment() {
  return (
    process.env.NODE_ENV === 'test' ||
    Boolean(process.env.TEST_MONGODB_URI) ||
    env.isTest
  );
}

function shouldAutoStart() {
  if (!env.SIMULATION_ENABLED) {
    return false;
  }
  if (isTestEnvironment() && !env.SIMULATION_ALLOW_IN_TEST && process.env.SIMULATION_ALLOW_IN_TEST !== 'true') {
    return false;
  }
  return true;
}

async function executeTick(options = {}) {
  if (!isConnected()) {
    return { skipped: true, reason: 'db_not_connected' };
  }
  if (state.isTickInProgress) {
    return { skipped: true, reason: 'tick_in_progress' };
  }

  state.isTickInProgress = true;
  const runPromise = (async () => {
    try {
      const useDemo = !options.forceStandardSimulation && await demoService.isDemoModeActive();
      const tickResult = useDemo
        ? await demoService.runDemoTick({
            ...options,
            shouldContinue: () => (state.isRunning || options.allowWhenStopped === true) && isConnected()
          })
        : await simulationService.runSimulationTick({
            ...options,
            shouldContinue: () => (state.isRunning || options.allowWhenStopped === true) && isConnected()
          });

      if (!state.isRunning && options.allowWhenStopped !== true) {
        return { skipped: true, reason: 'stopped_during_tick', ...tickResult };
      }

      const now = Date.now();
      state.tickCount += 1;
      state.totalReadingsGenerated += tickResult.generatedCount || 0;
      state.lastTickAt = new Date(now);
      state.lastError = null;

      if (
        !useDemo &&
        state.isRunning &&
        isConnected() &&
        options.runRetention !== false &&
        (!state.lastRetentionAt || now - state.lastRetentionAt.getTime() >= state.retentionIntervalMs)
      ) {
        await simulationService.enforceRetentionPolicy();
        state.lastRetentionAt = new Date(now);
      }

      return { skipped: false, ...tickResult };
    } catch (err) {
      state.lastError = err.message;
      console.error('[SimulationScheduler] Tick error:', err.message);
      return { skipped: false, error: err.message };
    } finally {
      state.isTickInProgress = false;
      state.activeTickPromise = null;
    }
  })();

  state.activeTickPromise = runPromise;
  return runPromise;
}

async function start(options = {}) {
  if (state.startupPromise) {
    await state.startupPromise;
    return { started: state.isRunning, alreadyRunning: true, status: getStatus() };
  }

  if (state.isRunning) {
    return { started: true, alreadyRunning: true, status: getStatus() };
  }

  const allowStart = Boolean(options.force) || shouldAutoStart();
  if (!allowStart) {
    return {
      started: false,
      reason: isTestEnvironment() ? 'disabled_in_test' : 'disabled_by_config',
      status: getStatus()
    };
  }

  if (!isConnected()) {
    return {
      started: false,
      reason: 'db_not_connected',
      status: getStatus()
    };
  }

  const parsedInterval = Number(options.intervalMs);
  const effectiveIntervalMs = Number.isFinite(parsedInterval) && parsedInterval >= 100
    ? parsedInterval
    : env.SIMULATION_INTERVAL_MS;

  const parsedRetentionInterval = Number(options.retentionIntervalMs);
  state.retentionIntervalMs = Number.isFinite(parsedRetentionInterval) && parsedRetentionInterval >= 1000
    ? parsedRetentionInterval
    : env.SIMULATION_RETENTION_CHECK_INTERVAL_MS;

  state.intervalMs = effectiveIntervalMs;
  state.isRunning = true;
  state.startedAt = new Date();
  state.lastError = null;

  let startResult = null;
  state.startupPromise = (async () => {
    try {
      await simulationService.initializeSimulation();
      const demoInit = await demoService.initializeDemoMode();
      const demoActive = Boolean(demoInit && demoInit.enabled);

      if (!state.isRunning || !isConnected()) {
        stop();
        startResult = { started: false, reason: 'stopped_during_startup', status: getStatus() };
        return;
      }

      if (!demoActive && options.backfill !== false) {
        const backfillSummary = await simulationService.backfillHistoricalReadings(options.backfillOptions || {});
        console.log(
          `[SimulationScheduler] Startup backfill ready (${backfillSummary.stationCount} stations, ${backfillSummary.insertedCount} added, ${backfillSummary.skippedSlots} existing slots preserved)`
        );
      } else if (demoActive) {
        console.log('[SimulationScheduler] Isolated Demo Showcase Mode active (production telemetry collections preserved)');
      }

      if (!state.isRunning || !isConnected()) {
        stop();
        startResult = { started: false, reason: 'stopped_during_startup', status: getStatus() };
        return;
      }

      if (!demoActive && options.retention !== false) {
        await simulationService.enforceRetentionPolicy();
        state.lastRetentionAt = new Date();
      }

      if (options.runInitialTick !== false && state.isRunning && isConnected()) {
        await executeTick({ runRetention: false });
      }

      if (!state.isRunning || !isConnected()) {
        stop();
        startResult = { started: false, reason: 'stopped_during_startup', status: getStatus() };
        return;
      }

      state.intervalHandle = setInterval(() => {
        if (state.isRunning) {
          executeTick();
        }
      }, effectiveIntervalMs);

      if (typeof state.intervalHandle.unref === 'function') {
        state.intervalHandle.unref();
      }

      console.log(`[SimulationScheduler] Started automatic virtual station simulation (interval: ${effectiveIntervalMs}ms)`);
      startResult = { started: true, alreadyRunning: false, status: getStatus() };
    } catch (err) {
      state.lastError = err.message;
      stop();
      console.error('[SimulationScheduler] Failed to start:', err.message);
      startResult = { started: false, reason: err.message, status: getStatus() };
    } finally {
      state.startupPromise = null;
    }
  })();

  await state.startupPromise;
  return startResult;
}

function stop() {
  if (state.intervalHandle) {
    clearInterval(state.intervalHandle);
    state.intervalHandle = null;
  }
  const wasRunning = state.isRunning;
  state.isRunning = false;
  if (wasRunning) {
    console.log('[SimulationScheduler] Stopped automatic simulation scheduler');
  }
  return { stopped: true, wasRunning, status: getStatus() };
}

async function stopGracefully() {
  const res = stop();
  if (state.startupPromise) {
    await state.startupPromise.catch(() => {});
  }
  if (state.activeTickPromise) {
    await state.activeTickPromise.catch(() => {});
  }
  return res;
}

function resetStats() {
  state.tickCount = 0;
  state.totalReadingsGenerated = 0;
  state.lastTickAt = null;
  state.lastRetentionAt = null;
  state.lastError = null;
  state.startedAt = null;
}

function getStatus() {
  return {
    isRunning: state.isRunning,
    isTickInProgress: state.isTickInProgress,
    autoStartEnabled: shouldAutoStart(),
    intervalMs: state.intervalMs,
    retentionIntervalMs: state.retentionIntervalMs,
    tickCount: state.tickCount,
    totalReadingsGenerated: state.totalReadingsGenerated,
    lastTickAt: state.lastTickAt,
    lastRetentionAt: state.lastRetentionAt,
    lastError: state.lastError,
    startedAt: state.startedAt
  };
}

module.exports = {
  shouldAutoStart,
  executeTick,
  start,
  stop,
  stopGracefully,
  resetStats,
  getStatus
};
