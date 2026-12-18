const simulationService = require('../services/simulationService');

const NODE_ID_REGEX = /^[A-Z0-9_-]{3,64}$/;

/**
 * Validate station nodeId path parameter strictly.
 */
const validateStationNodeId = (req, res, next) => {
  const { nodeId } = req.params || {};
  if (!nodeId || typeof nodeId !== 'string') {
    return res.status(400).json({ error: 'Station nodeId is required and must be a valid string' });
  }

  const normalized = nodeId.trim().toUpperCase();
  if (!NODE_ID_REGEX.test(normalized)) {
    return res.status(400).json({
      error: 'Invalid station nodeId format (expected 3-64 alphanumeric, hyphen, or underscore characters)'
    });
  }

  req.normalizedNodeId = normalized;
  next();
};

/**
 * Validate scenario change payload strictly against canonical scenarios and aliases.
 */
const validateScenarioRequest = (req, res, next) => {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'Request body must be a JSON object' });
  }

  const { scenario, triggerTick } = body;
  if (!scenario || typeof scenario !== 'string' || !scenario.trim()) {
    return res.status(400).json({ error: 'Scenario name is required and must be a non-empty string' });
  }

  const normalizedScenario = simulationService.normalizeScenarioInput(scenario);
  if (!normalizedScenario) {
    const validKeys = Object.keys(simulationService.SCENARIO_DEFINITIONS).join(', ');
    return res.status(400).json({
      error: `Invalid simulation scenario '${scenario.trim()}'. Valid scenarios: ${validKeys}`
    });
  }

  if (triggerTick !== undefined && typeof triggerTick !== 'boolean') {
    return res.status(400).json({ error: 'triggerTick must be a boolean if provided' });
  }

  req.validatedScenario = {
    scenario: normalizedScenario,
    triggerTick: triggerTick !== false
  };
  next();
};

module.exports = {
  validateStationNodeId,
  validateScenarioRequest
};
