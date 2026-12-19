const { Reading } = require('../models');
const thresholdService = require('./thresholdService');
const alertService = require('./alertService');
const notificationService = require('./notificationService');

/**
 * Shared Telemetry Processing Pipeline
 *
 * Evaluates a persisted water-quality Reading against active thresholds,
 * updates its overallStatus, processes alert lifecycle transitions, and
 * dispatches notifications for newly triggered alerts.
 *
 * Used identically by both simulated readings and manual telemetry ingestion.
 */
async function processEvaluatedReading(reading, options = {}) {
  const {
    evaluateAlerts = true,
    sendNotifications = true,
    logPrefix = '[TelemetryPipeline]',
    precomputedEvaluation = null,
    thresholds = null,
    ReadingModel = Reading,
    AlertModel = undefined,
    NotificationModel = undefined,
    simulateNotificationDelivery = false
  } = options;

  let evaluation = precomputedEvaluation;
  try {
    if (!evaluation) {
      evaluation = await thresholdService.evaluateAndClassify(reading, thresholds);
    }
    if (evaluation && evaluation.overallStatus && reading.overallStatus !== evaluation.overallStatus) {
      await ReadingModel.updateOne(
        { _id: reading._id },
        { $set: { overallStatus: evaluation.overallStatus } }
      );
      reading.overallStatus = evaluation.overallStatus;
    }
  } catch (evalError) {
    console.warn(`${logPrefix} Threshold evaluation warning:`, evalError.message);
  }

  let alertsSummary = null;
  if (evaluateAlerts && evaluation) {
    try {
      alertsSummary = await alertService.processReadingAlerts(reading, evaluation, {
        AlertModel
      });
    } catch (alertError) {
      console.warn(`${logPrefix} Alert lifecycle warning:`, alertError.message);
    }
  }

  let notificationsSummary = null;
  if (
    sendNotifications &&
    alertsSummary &&
    Array.isArray(alertsSummary.created) &&
    alertsSummary.created.length > 0
  ) {
    try {
      notificationsSummary = await notificationService.handleNewAlerts(
        alertsSummary.created,
        reading,
        {
          NotificationModel,
          simulateDelivery: simulateNotificationDelivery,
          timestamp: reading?.timestamp ? new Date(reading.timestamp) : undefined
        }
      );
    } catch (notifError) {
      console.warn(`${logPrefix} Notification dispatch warning:`, notifError.message);
    }
  }

  return {
    evaluation,
    alertsSummary,
    notificationsSummary
  };
}

module.exports = {
  processEvaluatedReading
};
