const { SensorNode, Reading, Threshold, SimState } = require('../models');
const { evaluateReading } = require('../services/thresholdService');
const alertService = require('../services/alertService');
const notificationService = require('../services/notificationService');
const { analyse } = require('../inference/impurityEngine');
const { PROFILES, initialState, step } = require('./waterModel');
const { confirm } = require('./confirm');

const TICK = 60000;
const MAX_CATCH_UP = 1440; // at most 24 h after the server has slept
let running = false;

async function runNode(node, thresholds, now) {
  const { nodeId } = node;
  const saved = await SimState.findOne({ nodeId }).lean();
  let state = saved?.state || initialState();
  const from = saved
    ? Math.max(saved.lastTick.getTime() + TICK, now - (MAX_CATCH_UP - 1) * TICK)
    : now - (MAX_CATCH_UP - 1) * TICK;
  const docs = [];
  for (let t = from; t <= now; t += TICK) {
    const out = step(nodeId, state, new Date(t));
    state = out.state;
    const doc = { nodeId, ...out.values, timestamp: new Date(t), source: 'simulator' };
    doc.overallStatus = evaluateReading(doc, thresholds).overallStatus;
    docs.push(doc);
  }
  if (!docs.length) return;

  await Reading.insertMany(docs);
  await SimState.updateOne(
    { nodeId },
    { $set: { state, lastTick: new Date(now) } },
    { upsert: true }
  );
  await SensorNode.updateOne({ nodeId }, { $set: { lastSeen: new Date(now), status: 'Online' } });

  const last = await Reading.find({ nodeId, source: 'simulator' })
    .sort({ timestamp: -1 })
    .limit(30)
    .lean();
  if (!last.length) return;
  const reading = last[0];
  const evaluation = confirm(last.reverse().slice(-3).map((r) => evaluateReading(r, thresholds)));

  // Probe-fault guard: a frozen or jumping sensor pattern suppresses alerts for this reading.
  const insight = analyse(last.map((r) => r));
  if (insight && insight.dataQuality && insight.dataQuality.ok === false) {
    console.warn(`[Simulator] ${nodeId}: ${insight.dataQuality.reason} — alerts suppressed for this reading.`);
    return;
  }

  const { created } = await alertService.processReadingAlerts(reading, evaluation);
  if (created.length) await notificationService.handleNewAlerts(created, reading);
}

async function tick() {
  if (running) return;
  running = true;
  try {
    const now = Math.floor(Date.now() / TICK) * TICK;
    const thresholds = await Threshold.find({ enabled: true });
    const nodes = await SensorNode.find({
      nodeId: { $in: Object.keys(PROFILES) },
      status: { $ne: 'Maintenance' }
    });
    for (const node of nodes) await runNode(node, thresholds, now);
  } catch (err) {
    console.error('[Simulator]', err.message);
  } finally {
    running = false;
  }
}

function startSimulator() {
  if (process.env.SIMULATOR_ENABLED !== 'true') return null;
  tick();
  const timer = setInterval(tick, TICK);
  timer.unref();
  return timer;
}

// Admin "demo event" button — takes effect from the next tick.
async function triggerEvent(nodeId, type) {
  const saved = await SimState.findOne({ nodeId });
  if (!saved) return false;
  const events = [...(saved.state.events || []), { type, start: Date.now() }];
  saved.state = { ...saved.state, events };
  saved.markModified('state');
  await saved.save();
  return true;
}

module.exports = { startSimulator, tick, triggerEvent };
