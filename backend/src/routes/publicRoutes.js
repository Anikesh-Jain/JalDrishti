const express = require('express');
const { SensorNode, Reading, Threshold, SimState } = require('../models');
const { evaluateReading } = require('../services/thresholdService');
const { PROFILES } = require('../simulator/waterModel');
const { analyse } = require('../inference/impurityEngine');

const router = express.Router();

// Recompute only when a new reading arrives
const insightCache = new Map();
async function insightFor(nodeId, latestTimestamp) {
  const hit = insightCache.get(nodeId);
  if (hit && hit.ts === +latestTimestamp) return hit.value;
  const rows = await Reading.find({ nodeId }).sort({ timestamp: -1 }).limit(1440)
    .select('-_id timestamp pH turbidity tds temperature').lean();
  const value = analyse(rows.reverse());
  insightCache.set(nodeId, { ts: +latestTimestamp, value });
  return value;
}

// Read-only station overview for the home page and dashboard. Exposes no user data or keys.
router.get('/overview', async (req, res, next) => {
  try {
    const thresholds = await Threshold.find({ enabled: true });
    const nodes = await SensorNode.find({ nodeId: { $in: Object.keys(PROFILES) } })
      .select('nodeId name location status')
      .lean();
    const stations = await Promise.all(
      nodes.map(async (n) => {
        const [history, sim] = await Promise.all([
          Reading.find({ nodeId: n.nodeId })
            .sort({ timestamp: -1 })
            .limit(60)
            .select('-_id timestamp pH turbidity tds temperature overallStatus source')
            .lean(),
          SimState.findOne({ nodeId: n.nodeId }).lean()
        ]);
        const latest = history[0] || null;
        return {
          nodeId: n.nodeId,
          name: n.name,
          location: n.location,
          status: n.status,
          latest,
          parameters: latest ? evaluateReading(latest, thresholds).parameters : null,
          insight: latest ? await insightFor(n.nodeId, latest.timestamp) : null,
          events: sim?.state?.events || [],
          history: history.reverse()
        };
      })
    );
    res.json({ success: true, stations });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
