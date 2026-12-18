const express = require('express');
const { authenticate } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const sensorController = require('../controllers/sensorController');

const router = express.Router();

// Authenticated Read Endpoints for Citizens & Admins (Bearer Token Auth)
router.get('/readings/latest', authenticate, requireRole(['Citizen', 'Admin']), sensorController.getLatestReading);
router.get('/latest', authenticate, requireRole(['Citizen', 'Admin']), sensorController.getLatestReading);
router.get('/readings/history', authenticate, requireRole(['Citizen', 'Admin']), sensorController.getHistoricalReadings);
router.get('/history', authenticate, requireRole(['Citizen', 'Admin']), sensorController.getHistoricalReadings);
router.get('/nodes', authenticate, requireRole(['Citizen', 'Admin']), sensorController.getSensorNodes);

// Admin-only Virtual Station Management Endpoints (Bearer Token Auth + Admin Role)
router.post('/nodes', authenticate, requireRole(['Admin']), sensorController.createSensorNode);
router.patch('/nodes/:nodeId', authenticate, requireRole(['Admin']), sensorController.updateSensorNode);
router.delete('/nodes/:nodeId', authenticate, requireRole(['Admin']), sensorController.deleteSensorNode);

module.exports = router;
