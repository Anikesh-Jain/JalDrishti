const mongoose = require('mongoose');

const sensorNodeSchema = new mongoose.Schema(
  {
    nodeId: {
      type: String,
      required: [true, 'Node ID is required'],
      unique: true,
      trim: true,
      uppercase: true
    },
    name: {
      type: String,
      required: [true, 'Node name is required'],
      trim: true
    },
    location: {
      latitude: {
        type: Number,
        required: [true, 'Latitude is required'],
        min: -90,
        max: 90
      },
      longitude: {
        type: Number,
        required: [true, 'Longitude is required'],
        min: -180,
        max: 180
      },
      address: {
        type: String,
        trim: true,
        default: ''
      }
    },
    stationType: {
      type: String,
      enum: {
        values: ['Lake Intake', 'River Canal', 'Wetland Reservoir', 'Distribution Point', 'Virtual Station'],
        message: '{VALUE} is not a valid station type'
      },
      default: 'Virtual Station'
    },
    isVirtual: {
      type: Boolean,
      default: true
    },
    status: {
      type: String,
      required: true,
      enum: {
        values: ['Online', 'Offline', 'Maintenance'],
        message: '{VALUE} is not a valid node status'
      },
      default: 'Online'
    },
    lastSeen: {
      type: Date,
      default: null
    },
    simulationProfile: {
      basePh: {
        type: Number,
        default: 7.3,
        min: 0,
        max: 14
      },
      baseTurbidity: {
        type: Number,
        default: 1.8,
        min: 0
      },
      baseTds: {
        type: Number,
        default: 250,
        min: 0
      },
      baseTemperature: {
        type: Number,
        default: 24.0,
        min: -10,
        max: 80
      },
      activeScenario: {
        type: String,
        enum: {
          values: ['normal', 'monsoon_runoff', 'industrial_effluent', 'thermal_spike', 'algae_bloom', 'maintenance'],
          message: '{VALUE} is not a valid simulation scenario'
        },
        default: 'normal'
      },
      scenarioStartedAt: {
        type: Date,
        default: null
      },
      lastSimulatedAt: {
        type: Date,
        default: null
      }
    }
  },
  {
    timestamps: true
  }
);

const SensorNode = mongoose.model('SensorNode', sensorNodeSchema);

module.exports = SensorNode;
