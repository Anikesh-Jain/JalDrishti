const mongoose = require('mongoose');
const app = require('./src/app');
const env = require('./src/config/env');
const { connectDB, disconnectDB, isConnected } = require('./src/config/db');
const simulationScheduler = require('./src/services/simulationScheduler');

const PORT = env.PORT;

const startServer = async () => {
  let isShuttingDown = false;

  const startSchedulerIfReady = async () => {
    if (isShuttingDown || !isConnected()) {
      return;
    }
    const status = simulationScheduler.getStatus();
    if (!status.isRunning) {
      await simulationScheduler.start();
    }
  };

  mongoose.connection.on('connected', () => {
    startSchedulerIfReady().catch((err) => {
      console.error('[JalDrishti Warning] Delayed scheduler start failed:', err.message);
    });
  });

  mongoose.connection.on('disconnected', () => {
    simulationScheduler.stop();
  });

  try {
    await connectDB();
    await startSchedulerIfReady();
  } catch (error) {
    console.warn(`[JalDrishti Warning] Initial MongoDB connection failed: ${error.message}`);
    console.warn('[JalDrishti Warning] Server will continue running; simulation scheduler will wait for MongoDB connection.');
  }

  const server = app.listen(PORT, () => {
    console.log(`[JalDrishti] Server listening on port ${PORT} in ${env.NODE_ENV} mode`);
    console.log(`[JalDrishti] Health check available at: http://localhost:${PORT}/health`);
  });

  // Handle server startup errors
  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.error(`[JalDrishti Error] Port ${PORT} is already in use.`);
    } else {
      console.error('[JalDrishti Error] Failed to start server:', error.message);
    }
    simulationScheduler.stop();
    process.exit(1);
  });

  // Graceful shutdown handling
  const handleShutdown = async (signal) => {
    isShuttingDown = true;
    console.log(`\n[JalDrishti] Received ${signal}. Shutting down gracefully...`);
    await simulationScheduler.stopGracefully();
    try {
      await disconnectDB();
    } catch (err) {
      console.error('[JalDrishti Error] Error disconnecting DB:', err.message);
    }
    server.close(() => {
      console.log('[JalDrishti] Server closed.');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => handleShutdown('SIGTERM'));
  process.on('SIGINT', () => handleShutdown('SIGINT'));

  return server;
};

if (require.main === module) {
  startServer();
}

module.exports = { startServer };
