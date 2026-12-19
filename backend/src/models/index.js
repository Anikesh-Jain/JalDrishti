const User = require('./User');
const SensorNode = require('./SensorNode');
const Reading = require('./Reading');
const Threshold = require('./Threshold');
const Alert = require('./Alert');
const Notification = require('./Notification');
const NotificationConfig = require('./NotificationConfig');
const ImageCheck = require('./ImageCheck');
const ContactInquiry = require('./ContactInquiry');
const {
  DemoConfig,
  DemoReading,
  DemoAlert,
  DemoNotification
} = require('./DemoModels');

module.exports = {
  User,
  SensorNode,
  Reading,
  Threshold,
  Alert,
  Notification,
  NotificationConfig,
  ImageCheck,
  ContactInquiry,
  DemoConfig,
  DemoReading,
  DemoAlert,
  DemoNotification
};
