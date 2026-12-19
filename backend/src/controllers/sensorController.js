const { Reading, SensorNode, DemoReading } = require('../models');
const thresholdService = require('../services/thresholdService');
const demoService = require('../services/demoService');

/**
 * Retrieve the latest available sensor reading with sanitized citizen-safe metadata.
 * GET /api/sensor/readings/latest or GET /api/sensor/latest
 */
const getLatestReading = async (req, res, next) => {
  try {
    const { nodeId } = req.query;
    const isDemoMode = await demoService.isDemoModeRequest(req);
    const ActiveReadingModel = isDemoMode ? DemoReading : Reading;
    let reading = null;

    if (nodeId && typeof nodeId === 'string' && nodeId.trim()) {
      const normalizedNodeId = nodeId.trim().toUpperCase();
      const [latestDoc, nodeDoc] = await Promise.all([
        ActiveReadingModel.findOne({ nodeId: normalizedNodeId })
          .sort({ timestamp: -1, createdAt: -1 })
          .lean(),
        SensorNode.findOne({ nodeId: normalizedNodeId })
          .select('nodeId name location status lastSeen')
          .lean()
      ]);
      reading = latestDoc;
      if (!reading) {
        return res.status(200).json({
          success: true,
          demoMode: isDemoMode,
          data: null,
          message: 'No sensor readings available'
        });
      }
      var prefetchedNode = nodeDoc;
    } else {
      // Prioritize finding the latest telemetry reading from registered active sensor nodes
      const registeredNodes = await SensorNode.find({}).select('nodeId name location status lastSeen').lean();
      const registeredNodeIds = registeredNodes.map((n) => n.nodeId);

      if (registeredNodeIds.length > 0) {
        reading = await ActiveReadingModel.findOne({ nodeId: { $in: registeredNodeIds } })
          .sort({ timestamp: -1, createdAt: -1 })
          .lean();
      }

      // If no reading from registered nodes exists, only fall back to non-test readings
      if (!reading) {
        reading = await ActiveReadingModel.findOne({
          nodeId: { $nin: [/^NODE_SEC_/, /^NODE_TEST_/, /^NODE_ACT_/] }
        })
          .sort({ timestamp: -1, createdAt: -1 })
          .lean();
      }
      if (reading) {
        var prefetchedNode = registeredNodes.find((n) => n.nodeId === reading.nodeId) || null;
      }
    }

    if (!reading) {
      return res.status(200).json({
        success: true,
        data: null,
        message: 'No sensor readings available'
      });
    }

    const node = prefetchedNode !== undefined
      ? prefetchedNode
      : await SensorNode.findOne({ nodeId: reading.nodeId })
          .select('nodeId name location status lastSeen')
          .lean();

    // Phase 16: Authoritative parameter-level status evaluation via backend thresholdService
    let evaluation = null;
    try {
      evaluation = await thresholdService.evaluateAndClassify(reading);
    } catch (evalErr) {
      console.warn('[SensorController] Threshold evaluation warning in getLatestReading:', evalErr.message);
    }

    // Map parameters distinguishing Safe, Low, High, and Unknown
    const parameters = {};
    const monitoredParams = ['pH', 'turbidity', 'tds', 'temperature'];

    for (const param of monitoredParams) {
      const evalData = evaluation?.parameters?.[param];
      const val = reading[param];

      if (evalData && evalData.evaluated && typeof val === 'number' && Number.isFinite(val)) {
        let status = 'Safe';
        if (evalData.breach) {
          status = evalData.direction === 'LOW' ? 'Low' : 'High';
        }
        parameters[param] = {
          value: evalData.value,
          unit: evalData.unit || (param === 'pH' ? '' : param === 'turbidity' ? 'NTU' : param === 'tds' ? 'ppm' : '°C'),
          status,
          minimum: evalData.minimum,
          maximum: evalData.maximum
        };
      } else {
        parameters[param] = {
          value: typeof val === 'number' && Number.isFinite(val) ? val : null,
          unit: param === 'pH' ? '' : param === 'turbidity' ? 'NTU' : param === 'tds' ? 'ppm' : '°C',
          status: 'Unknown',
          minimum: null,
          maximum: null
        };
      }
    }

    return res.status(200).json({
      success: true,
      demoMode: isDemoMode,
      data: {
        id: reading._id.toString(),
        nodeId: reading.nodeId,
        nodeName: node?.name || (reading.nodeId?.startsWith('NODE_') ? 'Bhagirathpura Supply Point 1' : reading.nodeId),
        location: node?.location || null,
        pH: reading.pH,
        turbidity: reading.turbidity,
        tds: reading.tds,
        temperature: reading.temperature,
        overallStatus: reading.overallStatus || evaluation?.overallStatus || 'Safe',
        source: reading.source || 'simulated',
        scenario: reading.scenario || 'normal',
        isDemo: isDemoMode,
        timestamp: reading.timestamp || reading.createdAt,
        nodeStatus: node?.status || 'Online',
        nodeLastSeen: reading.timestamp || node?.lastSeen || null,
        parameters
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Retrieve sanitized historical sensor readings with bounded time-range filtering and limit.
 * GET /api/sensor/readings/history or GET /api/sensor/history
 *
 * Query Parameters:
 * - from: ISO date string / epoch (start boundary)
 * - to: ISO date string / epoch (end boundary)
 * - limit: number of records (default: 100, max: 1000)
 * - nodeId: optional sensor node identifier
 */
const getHistoricalReadings = async (req, res, next) => {
  try {
    const { from, to, limit, nodeId } = req.query;
    const isDemoMode = await demoService.isDemoModeRequest(req);
    const ActiveReadingModel = isDemoMode ? DemoReading : Reading;

    const filter = {};

    // 1. Time range boundaries
    const timestampFilter = {};
    if (from) {
      const fromDate = new Date(from);
      if (!isNaN(fromDate.getTime())) {
        timestampFilter.$gte = fromDate;
      }
    } else {
      // Default boundary: last 24 hours if not explicitly provided
      timestampFilter.$gte = new Date(Date.now() - 24 * 60 * 60 * 1000);
    }

    if (to) {
      const toDate = new Date(to);
      if (!isNaN(toDate.getTime())) {
        timestampFilter.$lte = toDate;
      }
    }

    if (Object.keys(timestampFilter).length > 0) {
      filter.timestamp = timestampFilter;
    }

    // 2. Optional nodeId filter
    if (nodeId && typeof nodeId === 'string' && nodeId.trim()) {
      filter.nodeId = nodeId.trim().toUpperCase();
    }

    // 3. Query safety: bounded limit enforcement
    const parsedLimit = parseInt(limit, 10);
    const safeLimit = !isNaN(parsedLimit) && parsedLimit > 0
      ? Math.min(parsedLimit, 1000)
      : 100;

    // Retrieve newest readings within the window, then sort chronologically ascending
    const readings = await ActiveReadingModel.find(filter)
      .sort({ timestamp: -1 })
      .limit(safeLimit)
      .lean();

    // Reverse to chronological order (oldest to newest) for chart plotting
    readings.reverse();

    // 4. Return sanitized payload without internal credentials or hashes
    return res.status(200).json({
      success: true,
      demoMode: isDemoMode,
      count: readings.length,
      timeRange: {
        from: timestampFilter.$gte || null,
        to: timestampFilter.$lte || null
      },
      data: readings.map((r) => ({
        id: r._id.toString(),
        nodeId: r.nodeId,
        pH: r.pH,
        turbidity: r.turbidity,
        tds: r.tds,
        temperature: r.temperature,
        overallStatus: r.overallStatus || 'Safe',
        scenario: r.scenario || 'normal',
        source: r.source || 'simulated',
        isDemo: isDemoMode,
        timestamp: r.timestamp
      }))
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Retrieve sanitized sensor nodes list for map visualization (Phase 19).
 * GET /api/sensor/nodes
 */
const getSensorNodes = async (req, res, next) => {
  try {
    const includeLatest = req.query.includeLatest === 'true';
    const isDemoMode = await demoService.isDemoModeRequest(req);
    const ActiveReadingModel = isDemoMode ? DemoReading : Reading;

    const [nodes, demoCfg] = await Promise.all([
      SensorNode.find()
        .select('nodeId name stationType isVirtual location status lastSeen simulationProfile')
        .lean(),
      isDemoMode ? demoService.getDemoConfig() : Promise.resolve(null)
    ]);

    let latestByNode = null;
    if (includeLatest && nodes.length > 0) {
      const nodeIds = nodes.map((n) => n.nodeId);
      const latestDocs = await ActiveReadingModel.aggregate([
        { $match: { nodeId: { $in: nodeIds } } },
        { $sort: { timestamp: -1, createdAt: -1 } },
        { $group: { _id: '$nodeId', doc: { $first: '$$ROOT' } } }
      ]);
      latestByNode = new Map(latestDocs.map((entry) => [entry._id, entry.doc]));
    }

    const demoScenarios = demoCfg?.stationScenarios || {};
    const demoTimestamps = demoCfg?.stationTimestamps || {};

    // Map each node to safe, sanitized format ensuring valid coordinates
    const sanitizedNodes = nodes.map((node) => {
      const lat = node.location?.latitude;
      const lng = node.location?.longitude;
      const hasValidCoords =
        typeof lat === 'number' && !isNaN(lat) && lat >= -90 && lat <= 90 &&
        typeof lng === 'number' && !isNaN(lng) && lng >= -180 && lng <= 180;

      const demoScenario = isDemoMode
        ? (demoScenarios[node.nodeId] || demoService.DEFAULT_DEMO_SCENARIOS[node.nodeId] || 'normal')
        : null;
      const demoLastSeen = isDemoMode ? demoTimestamps[node.nodeId] : null;

      const base = {
        id: node._id.toString(),
        nodeId: node.nodeId,
        name: node.name,
        stationType: node.stationType || 'Virtual Station',
        isVirtual: node.isVirtual !== false,
        activeScenario: isDemoMode ? demoScenario : (node.simulationProfile?.activeScenario || 'normal'),
        location: {
          latitude: hasValidCoords ? lat : null,
          longitude: hasValidCoords ? lng : null,
          address: node.location?.address || ''
        },
        hasValidLocation: hasValidCoords,
        status: node.status || 'Unknown',
        lastSeen: (isDemoMode ? (latestByNode?.get(node.nodeId)?.timestamp || demoLastSeen) : null) || node.lastSeen || null,
        isDemo: isDemoMode
      };

      if (includeLatest) {
        const latest = latestByNode ? latestByNode.get(node.nodeId) : null;
        base.latestReading = latest
          ? {
              id: latest._id.toString(),
              nodeId: latest.nodeId,
              pH: latest.pH,
              turbidity: latest.turbidity,
              tds: latest.tds,
              temperature: latest.temperature,
              overallStatus: latest.overallStatus || 'Safe',
              source: latest.source || 'simulated',
              scenario: latest.scenario || 'normal',
              isDemo: isDemoMode,
              timestamp: latest.timestamp || latest.createdAt
            }
          : null;
      }

      return base;
    });

    return res.status(200).json({
      success: true,
      demoMode: isDemoMode,
      count: sanitizedNodes.length,
      data: sanitizedNodes
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Register a new virtual monitoring station (Admin-only)
 * POST /api/sensor/nodes
 */
const createSensorNode = async (req, res, next) => {
  try {
    const { nodeId, name, location, status, stationType, simulationProfile } = req.body;

    if (!nodeId || typeof nodeId !== 'string' || !nodeId.trim()) {
      return res.status(400).json({ error: 'Sensor Node ID is required' });
    }

    const normalizedNodeId = nodeId.trim().toUpperCase();

    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ error: 'Station name must be at least 2 characters long' });
    }

    const lat = location?.latitude;
    const lng = location?.longitude;

    if (typeof lat !== 'number' || isNaN(lat) || lat < -90 || lat > 90) {
      return res.status(400).json({ error: 'Valid latitude between -90 and 90 is required' });
    }

    if (typeof lng !== 'number' || isNaN(lng) || lng < -180 || lng > 180) {
      return res.status(400).json({ error: 'Valid longitude between -180 and 180 is required' });
    }

    // Check for existing node
    const existing = await SensorNode.findOne({ nodeId: normalizedNodeId });
    if (existing) {
      return res.status(409).json({ error: `Sensor node '${normalizedNodeId}' already exists` });
    }

    const validStatus = ['Online', 'Offline', 'Maintenance'].includes(status) ? status : 'Online';
    const validTypes = ['Lake Intake', 'River Canal', 'Wetland Reservoir', 'Distribution Point', 'Virtual Station'];
    const resolvedStationType = validTypes.includes(stationType) ? stationType : 'Virtual Station';

    const newNode = await SensorNode.create({
      nodeId: normalizedNodeId,
      name: name.trim(),
      stationType: resolvedStationType,
      isVirtual: true,
      location: {
        latitude: lat,
        longitude: lng,
        address: location?.address ? location.address.trim() : ''
      },
      simulationProfile: simulationProfile && typeof simulationProfile === 'object'
        ? simulationProfile
        : undefined,
      status: validStatus,
      lastSeen: new Date()
    });

    return res.status(201).json({
      success: true,
      message: 'Virtual station registered successfully',
      data: {
        id: newNode._id.toString(),
        nodeId: newNode.nodeId,
        name: newNode.name,
        stationType: newNode.stationType,
        isVirtual: newNode.isVirtual,
        location: newNode.location,
        status: newNode.status,
        lastSeen: newNode.lastSeen
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Update an existing virtual station's metadata or status (Admin-only)
 * PATCH /api/sensor/nodes/:nodeId
 */
const updateSensorNode = async (req, res, next) => {
  try {
    const { nodeId } = req.params;
    if (!nodeId || typeof nodeId !== 'string') {
      return res.status(400).json({ error: 'Node ID is required' });
    }

    const normalizedNodeId = nodeId.trim().toUpperCase();
    const node = await SensorNode.findOne({ nodeId: normalizedNodeId });
    if (!node) {
      return res.status(404).json({ error: `Sensor node '${normalizedNodeId}' not found` });
    }

    const { name, location, status, stationType } = req.body;

    if (name && typeof name === 'string' && name.trim().length >= 2) {
      node.name = name.trim();
    }

    if (status && ['Online', 'Offline', 'Maintenance'].includes(status)) {
      node.status = status;
    }

    const validTypes = ['Lake Intake', 'River Canal', 'Wetland Reservoir', 'Distribution Point', 'Virtual Station'];
    if (stationType && validTypes.includes(stationType)) {
      node.stationType = stationType;
    }

    if (location) {
      if (typeof location.latitude === 'number' && !isNaN(location.latitude) && location.latitude >= -90 && location.latitude <= 90) {
        node.location.latitude = location.latitude;
      }
      if (typeof location.longitude === 'number' && !isNaN(location.longitude) && location.longitude >= -180 && location.longitude <= 180) {
        node.location.longitude = location.longitude;
      }
      if (location.address !== undefined) {
        node.location.address = location.address ? location.address.trim() : '';
      }
    }

    await node.save();

    return res.status(200).json({
      success: true,
      message: 'Virtual station updated successfully',
      data: {
        id: node._id.toString(),
        nodeId: node.nodeId,
        name: node.name,
        stationType: node.stationType,
        isVirtual: node.isVirtual,
        location: node.location,
        status: node.status,
        lastSeen: node.lastSeen
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Decommission and delete a sensor station (Admin-only)
 * DELETE /api/sensor/nodes/:nodeId
 */
const deleteSensorNode = async (req, res, next) => {
  try {
    const { nodeId } = req.params;
    if (!nodeId || typeof nodeId !== 'string') {
      return res.status(400).json({ error: 'Node ID is required' });
    }

    const normalizedNodeId = nodeId.trim().toUpperCase();
    const node = await SensorNode.findOneAndDelete({ nodeId: normalizedNodeId });
    if (!node) {
      return res.status(404).json({ error: `Sensor node '${normalizedNodeId}' not found` });
    }

    return res.status(200).json({
      success: true,
      message: `Sensor node ${normalizedNodeId} decommissioned successfully`
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getLatestReading,
  getHistoricalReadings,
  getSensorNodes,
  createSensorNode,
  updateSensorNode,
  deleteSensorNode
};



