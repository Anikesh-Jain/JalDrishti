const mongoose = require('mongoose');

const notificationConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'default',
      trim: true
    },
    smsEnabled: {
      type: Boolean,
      default: true
    },
    provider: {
      type: String,
      trim: true,
      lowercase: true,
      default: 'mock'
    },
    recipient: {
      type: String,
      trim: true,
      default: '+919876543210'
    },
    sender: {
      type: String,
      trim: true,
      default: 'JALDRISHTI'
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    }
  },
  {
    timestamps: true
  }
);

const NotificationConfig = mongoose.model('NotificationConfig', notificationConfigSchema);

module.exports = NotificationConfig;
