const mongoose = require('mongoose');

/**
 * Isolated Demo Showcase Models
 *
 * Stored in dedicated `demo_*` collections so showcased scenarios, ticks, alerts,
 * and resets NEVER overwrite or delete production telemetry, alerts, notifications,
 * thresholds, or user records.
 */

const demoConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'showcase'
    },
    enabled: {
      type: Boolean,
      default: true
    },
    showcaseNodeId: {
      type: String,
      default: 'NODE-03-KHAN-RIVER-DIV',
      trim: true,
      uppercase: true
    },
    stationScenarios: {
      type: Map,
      of: String,
      default: () => ({
        'NODE-01-INDORE-WARD12': 'normal',
        'NODE-02-PIPLIYAPALA': 'normal',
        'NODE-03-KHAN-RIVER-DIV': 'industrial_effluent',
        'NODE-04-SIRPUR-WETLAND': 'normal'
      })
    },
    stationTimestamps: {
      type: Map,
      of: Date,
      default: () => ({})
    },
    tickCount: {
      type: Number,
      default: 0
    },
    totalReadingsGenerated: {
      type: Number,
      default: 0
    },
    lastTickAt: {
      type: Date,
      default: null
    },
    lastResetAt: {
      type: Date,
      default: null
    },
    initializedAt: {
      type: Date,
      default: null
    }
  },
  {
    collection: 'demo_configs',
    timestamps: false
  }
);

const demoReadingSchema = new mongoose.Schema(
  {
    nodeId: {
      type: String,
      required: [true, 'Node ID is required'],
      trim: true,
      uppercase: true
    },
    pH: {
      type: Number,
      required: [true, 'pH value is required'],
      min: [0.0, 'pH cannot be less than 0.0'],
      max: [14.0, 'pH cannot exceed 14.0']
    },
    turbidity: {
      type: Number,
      required: [true, 'Turbidity value is required'],
      min: [0.0, 'Turbidity cannot be negative']
    },
    tds: {
      type: Number,
      required: [true, 'TDS value is required'],
      min: [0.0, 'TDS cannot be negative']
    },
    temperature: {
      type: Number,
      required: [true, 'Temperature value is required'],
      min: [-10.0, 'Temperature cannot be below -10.0°C'],
      max: [80.0, 'Temperature cannot exceed 80.0°C']
    },
    overallStatus: {
      type: String,
      enum: {
        values: ['Safe', 'Caution', 'Unsafe'],
        message: '{VALUE} is not a valid overall water status'
      },
      default: 'Safe'
    },
    source: {
      type: String,
      enum: {
        values: ['simulated', 'manual', 'seed'],
        message: '{VALUE} is not a valid reading source'
      },
      default: 'simulated'
    },
    scenario: {
      type: String,
      trim: true,
      default: 'normal'
    },
    timestamp: {
      type: Date,
      required: true,
      default: Date.now
    }
  },
  {
    collection: 'demo_readings',
    timestamps: false
  }
);

demoReadingSchema.index({ nodeId: 1, timestamp: -1 });
demoReadingSchema.index({ timestamp: -1 });
demoReadingSchema.index({ source: 1, nodeId: 1, timestamp: 1 });

const demoAlertSchema = new mongoose.Schema(
  {
    nodeId: {
      type: String,
      required: [true, 'Node ID is required'],
      trim: true,
      uppercase: true
    },
    readingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DemoReading',
      required: [true, 'Associated reading ID is required']
    },
    parameter: {
      type: String,
      required: [true, 'Breached parameter name is required'],
      enum: {
        values: ['pH', 'turbidity', 'tds', 'temperature'],
        message: '{VALUE} is not a valid parameter'
      }
    },
    value: {
      type: Number,
      required: [true, 'Measured value is required']
    },
    thresholdLimit: {
      type: Number,
      required: [true, 'Breached threshold limit is required']
    },
    thresholdMin: {
      type: Number,
      default: null
    },
    thresholdMax: {
      type: Number,
      default: null
    },
    direction: {
      type: String,
      required: [true, 'Breach direction is required'],
      enum: {
        values: ['LOW', 'HIGH'],
        message: '{VALUE} is not a valid breach direction'
      },
      default: 'HIGH'
    },
    severity: {
      type: String,
      required: [true, 'Severity level is required'],
      enum: {
        values: ['High', 'Medium', 'Info'],
        message: '{VALUE} is not a valid severity level'
      }
    },
    status: {
      type: String,
      required: true,
      enum: {
        values: ['Active', 'Acknowledged', 'Resolved'],
        message: '{VALUE} is not a valid alert status'
      },
      default: 'Active'
    },
    resolvedAt: {
      type: Date,
      default: null
    },
    lastBreachedAt: {
      type: Date,
      default: Date.now
    },
    breachCount: {
      type: Number,
      default: 1
    },
    acknowledgedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    acknowledgedAt: {
      type: Date,
      default: null
    },
    timestamp: {
      type: Date,
      required: true,
      default: Date.now
    }
  },
  {
    collection: 'demo_alerts',
    timestamps: false
  }
);

demoAlertSchema.index({ status: 1, timestamp: -1 });
demoAlertSchema.index({ nodeId: 1, status: 1 });
demoAlertSchema.index(
  { nodeId: 1, parameter: 1, direction: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'Active' }
  }
);

const demoNotificationSchema = new mongoose.Schema(
  {
    alertId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DemoAlert',
      required: [true, 'Associated alert ID is required']
    },
    recipient: {
      type: String,
      required: [true, 'Notification recipient is required'],
      trim: true
    },
    channel: {
      type: String,
      required: true,
      enum: {
        values: ['SMS', 'Dashboard'],
        message: '{VALUE} is not a valid notification channel'
      },
      default: 'SMS'
    },
    message: {
      type: String,
      required: [true, 'Notification message content is required'],
      trim: true
    },
    deliveryStatus: {
      type: String,
      required: true,
      enum: {
        values: ['Delivered', 'Sent', 'Failed', 'Pending', 'Simulated'],
        message: '{VALUE} is not a valid delivery status'
      },
      default: 'Pending'
    },
    gatewayResponseId: {
      type: String,
      trim: true,
      default: null
    },
    failureReason: {
      type: String,
      trim: true,
      default: null
    },
    provider: {
      type: String,
      trim: true,
      default: null
    },
    sentAt: {
      type: Date,
      default: null
    },
    timestamp: {
      type: Date,
      required: true,
      default: Date.now
    }
  },
  {
    collection: 'demo_notifications',
    timestamps: false
  }
);

demoNotificationSchema.index({ alertId: 1 });
demoNotificationSchema.index({ timestamp: -1 });
demoNotificationSchema.index({ deliveryStatus: 1, timestamp: -1 });

const DemoConfig = mongoose.model('DemoConfig', demoConfigSchema);
const DemoReading = mongoose.model('DemoReading', demoReadingSchema);
const DemoAlert = mongoose.model('DemoAlert', demoAlertSchema);
const DemoNotification = mongoose.model('DemoNotification', demoNotificationSchema);

module.exports = {
  DemoConfig,
  DemoReading,
  DemoAlert,
  DemoNotification
};
