const express = require('express');
const { authenticate } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const { triggerEvent } = require('../simulator/simulatorService');

const router = express.Router();

router.post('/event', authenticate, requireRole(['Admin']), async (req, res, next) => {
  try {
    const { nodeId, type } = req.body || {};
    if (typeof nodeId !== 'string' || !['rain', 'discharge'].includes(type)) {
      return res.status(400).json({ error: 'nodeId and type (rain or discharge) are required' });
    }
    const ok = await triggerEvent(nodeId.toUpperCase(), type);
    return ok
      ? res.status(202).json({ success: true })
      : res.status(404).json({ error: 'Station not running' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
