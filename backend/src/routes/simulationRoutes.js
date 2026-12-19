const express = require('express');
const { authenticate } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const {
  validateStationNodeId,
  validateScenarioRequest
} = require('../validators/simulationValidator');
const simulationController = require('../controllers/simulationController');

const router = express.Router();

// All simulation management endpoints strictly require authenticated Admin access
router.use(authenticate, requireRole(['Admin']));

// Scheduler & network simulation overview
router.get('/status', simulationController.getSimulationStatus);

// Virtual monitoring stations simulation status & active scenarios
router.get('/stations', simulationController.getSimulationStations);

// Available environmental simulation scenarios
router.get('/scenarios', simulationController.getSimulationScenarios);

// Trigger or change a virtual station's active environmental scenario
router.post(
  '/stations/:nodeId/scenario',
  validateStationNodeId,
  validateScenarioRequest,
  simulationController.updateStationScenario
);

// Trigger an immediate simulation cycle across all Online virtual stations
router.post('/tick', simulationController.triggerManualTick);

// Isolated Demo Showcase Management (Admin only)
router.get('/demo', simulationController.getDemoShowcaseStatus);
router.post('/demo/reset', simulationController.resetDemoShowcase);
router.post('/demo/toggle', simulationController.toggleDemoShowcase);

module.exports = router;
