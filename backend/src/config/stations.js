/**
 * Canonical Software-Only Virtual Monitoring Stations & Baseline Thresholds
 *
 * Four Indore regional water monitoring stations evaluated against the four
 * standardized parameters: pH, turbidity, tds, and temperature.
 */

const DEFAULT_THRESHOLDS = [
  { parameter: 'pH', minimum: 6.5, maximum: 8.5, unit: 'pH', enabled: true },
  { parameter: 'turbidity', minimum: 0.0, maximum: 5.0, unit: 'NTU', enabled: true },
  { parameter: 'tds', minimum: 0.0, maximum: 500.0, unit: 'ppm', enabled: true },
  { parameter: 'temperature', minimum: 10.0, maximum: 40.0, unit: '°C', enabled: true }
];

const VIRTUAL_STATIONS = [
  {
    nodeId: 'NODE-01-INDORE-WARD12',
    name: 'Station 1 — Bilawali Lake Intake (Indore)',
    stationType: 'Lake Intake',
    isVirtual: true,
    location: {
      latitude: 22.6841,
      longitude: 75.8672,
      address: 'Bilawali Lake Water Supply Line, Ward 12, Indore, MP'
    },
    status: 'Online',
    simulationProfile: {
      basePh: 7.35,
      baseTurbidity: 1.42,
      baseTds: 245,
      baseTemperature: 23.8,
      activeScenario: 'normal'
    }
  },
  {
    nodeId: 'NODE-02-PIPLIYAPALA',
    name: 'Station 2 — Pipliyapala Regional Lake',
    stationType: 'Lake Intake',
    isVirtual: true,
    location: {
      latitude: 22.6896,
      longitude: 75.8458,
      address: 'Pipliyapala Regional Lake Intake, Indore, MP'
    },
    status: 'Online',
    simulationProfile: {
      basePh: 7.18,
      baseTurbidity: 2.15,
      baseTds: 310,
      baseTemperature: 24.5,
      activeScenario: 'normal'
    }
  },
  {
    nodeId: 'NODE-03-KHAN-RIVER-DIV',
    name: 'Station 3 — Khan River Diversion Canal',
    stationType: 'River Canal',
    isVirtual: true,
    location: {
      latitude: 22.7625,
      longitude: 75.8412,
      address: 'Sanwer Road Industrial Area Diversion, Indore, MP'
    },
    status: 'Online',
    simulationProfile: {
      basePh: 8.15,
      baseTurbidity: 4.1,
      baseTds: 445,
      baseTemperature: 26.2,
      activeScenario: 'normal'
    }
  },
  {
    nodeId: 'NODE-04-SIRPUR-WETLAND',
    name: 'Station 4 — Sirpur Ramsar Wetland',
    stationType: 'Wetland Reservoir',
    isVirtual: true,
    location: {
      latitude: 22.6989,
      longitude: 75.8184,
      address: 'Sirpur Bird Sanctuary Reservoir, Dhar Road, Indore, MP'
    },
    status: 'Online',
    simulationProfile: {
      basePh: 7.45,
      baseTurbidity: 1.8,
      baseTds: 220,
      baseTemperature: 22.9,
      activeScenario: 'normal'
    }
  }
];

module.exports = {
  DEFAULT_THRESHOLDS,
  VIRTUAL_STATIONS
};
