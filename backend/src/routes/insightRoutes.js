const express = require('express');
const { Reading } = require('../models');
const { analyse } = require('../inference/impurityEngine');

const router = express.Router();
const cache = new Map(); // nodeId -> { ts, value }

async function insightFor(nodeId) {
  const rows = await Reading.find({ nodeId }).sort({ timestamp: -1 }).limit(1440)
    .select('-_id timestamp pH turbidity tds temperature').lean();
  if (!rows.length) return null;
  const ts = +rows[0].timestamp;
  const hit = cache.get(nodeId);
  if (hit && hit.ts === ts) return hit.value;
  const value = analyse(rows.reverse());
  cache.set(nodeId, { ts, value });
  return value;
}

// GET /api/insight -> { insights: { [nodeId]: insight } } for every station with readings
router.get('/', async (req, res, next) => {
  try {
    const nodeIds = await Reading.distinct('nodeId');
    const entries = await Promise.all(nodeIds.map(async (id) => [id, await insightFor(id)]));
    res.json({ success: true, insights: Object.fromEntries(entries.filter(([, v]) => v)) });
  } catch (err) { next(err); }
});

// GET /api/insight/:nodeId -> { insight }
router.get('/:nodeId', async (req, res, next) => {
  try {
    const insight = await insightFor(String(req.params.nodeId).toUpperCase());
    if (!insight) return res.status(404).json({ error: 'No readings for this station' });
    res.json({ success: true, insight });
  } catch (err) { next(err); }
});

module.exports = router;
