const path = require('path');
const dotenv = require(path.resolve(__dirname, '../backend/node_modules/dotenv'));
const mongoose = require(path.resolve(__dirname, '../backend/node_modules/mongoose'));
const bcrypt = require(path.resolve(__dirname, '../backend/node_modules/bcryptjs'));

// Load environment variables from backend/.env
dotenv.config({ path: path.resolve(__dirname, '../backend/.env') });

const { SensorNode, Threshold, User, Reading, Alert } = require('../backend/src/models');
const { DEFAULT_THRESHOLDS, VIRTUAL_STATIONS } = require('../backend/src/config/stations');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/jaldrishti';

/**
 * Provisional seed defaults for water quality thresholds (4 parameters only: pH, turbidity, tds, temperature).
 */
const PROVISIONAL_DEFAULT_THRESHOLDS = DEFAULT_THRESHOLDS;

/**
 * Virtual SensorNode metadata matching the 4 Indore monitoring stations
 */
const PROTOTYPE_SENSOR_NODES = VIRTUAL_STATIONS;

const PROTOTYPE_SENSOR_NODE = PROTOTYPE_SENSOR_NODES[0];

/**
 * Initial Administrator & Citizen User Accounts with Secure Passwords
 */
const INITIAL_USERS = [
  {
    name: 'Anikesh Jain',
    email: 'admin@jaldrishti.org',
    role: 'Admin',
    phone: '+919876543210',
    organization: 'Municipal Water Board',
    status: 'Active',
    password: process.env.INITIAL_ADMIN_PASSWORD || 'Admin@JalDrishti2026!'
  },
  {
    name: 'Akshat Jain',
    email: 'priya@example.com',
    role: 'Citizen',
    phone: '+919812345678',
    organization: 'Ward 12 Resident Association',
    status: 'Active',
    password: 'Citizen@JalDrishti2026!'
  },
  {
    name: 'Rahul Verma',
    email: 'rahul@example.com',
    role: 'Citizen',
    phone: '+919823456789',
    organization: 'Community Health Volunteer',
    status: 'Active',
    password: 'Citizen@JalDrishti2026!'
  },
  {
    name: 'Neha Singh',
    email: 'neha@example.com',
    role: 'Citizen',
    phone: '+919834567890',
    organization: 'Indore Civic Forum',
    status: 'Inactive',
    password: 'Citizen@JalDrishti2026!'
  },
  {
    name: 'Vikram Patel',
    email: 'vikram@example.com',
    role: 'Citizen',
    phone: '+919845678901',
    organization: 'Local Resident',
    status: 'Active',
    password: 'Citizen@JalDrishti2026!'
  }
];

const INITIAL_ADMIN_USER = INITIAL_USERS[0];

async function seedDatabase(customUri, options = {}) {
  const uri = customUri || MONGODB_URI;
  const includeDemo = options.includeDemo || process.argv.includes('--demo');
  const sanitizedUri = uri.replace(/\/\/([^:]+):([^@]+)@/, '//***:***@');
  console.log(`[JalDrishti Seeder] Connecting to database at: ${sanitizedUri}`);
  console.log(`[JalDrishti Seeder] Mode: ${includeDemo ? 'DEMO SEED (4 virtual stations, users, sample readings)' : 'CLEAN BASELINE (4 thresholds, 4 virtual stations, admin account — non-destructive)'}`);

  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000
    });
  }

  console.log('[JalDrishti Seeder] Database connection established.');

  // 1. Seed Thresholds (Non-destructive: preserve admin-customized thresholds)
  console.log('[JalDrishti Seeder] Ensuring 4 parameter threshold records...');
  for (const t of PROVISIONAL_DEFAULT_THRESHOLDS) {
    await Threshold.findOneAndUpdate(
      { parameter: t.parameter },
      { $setOnInsert: t },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    console.log(`  - Threshold: ${t.parameter} [${t.minimum} - ${t.maximum} ${t.unit}]`);
  }

  // 2. Seed all 4 Virtual Monitoring Stations (Non-destructive: preserve existing station settings)
  const nodesToSeed = PROTOTYPE_SENSOR_NODES;
  console.log(`[JalDrishti Seeder] Ensuring ${nodesToSeed.length} virtual monitoring station(s)...`);
  for (const node of nodesToSeed) {
    await SensorNode.findOneAndUpdate(
      { nodeId: node.nodeId },
      { $setOnInsert: node },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    console.log(`  - Station: ${node.nodeId} (${node.name})`);
  }

  // 3. Seed Users with secure bcrypt password hashing (Non-destructive: preserve existing users/passwords)
  const usersToSeed = includeDemo ? INITIAL_USERS : [INITIAL_ADMIN_USER];
  console.log(`[JalDrishti Seeder] Ensuring ${usersToSeed.length} user account(s)...`);
  for (const userDef of usersToSeed) {
    const passwordHash = await bcrypt.hash(userDef.password, 10);
    const insertDoc = {
      name: userDef.name,
      email: userDef.email,
      role: userDef.role,
      phone: userDef.phone,
      organization: userDef.organization,
      status: userDef.status,
      passwordHash,
      lastLogin: null
    };

    await User.findOneAndUpdate(
      { email: userDef.email },
      { $setOnInsert: insertDoc },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    console.log(`  - User: ${userDef.email} (Role: ${userDef.role}, Status: ${userDef.status})`);
  }

  // 4. Seed Time-Series Telemetry Readings (ONLY in demo mode)
  if (includeDemo) {
    console.log('[JalDrishti Seeder] Checking existing telemetry readings...');
    const readingCount = await Reading.countDocuments({ nodeId: PROTOTYPE_SENSOR_NODE.nodeId });
    if (readingCount < 10) {
      console.log('[JalDrishti Seeder] Seeding initial 24-hour demo telemetry readings...');
      const now = Date.now();
      const readings = [];
      for (let i = 48; i >= 0; i--) {
        const pointTime = new Date(now - i * 30 * 60 * 1000);
        const pH = Number((7.2 + (Math.sin(i / 4) * 0.3) + (Math.random() * 0.1)).toFixed(2));
        const turbidity = Number((2.1 + (Math.cos(i / 5) * 0.6) + (Math.random() * 0.2)).toFixed(2));
        const tds = Math.round(135 + Math.sin(i / 3) * 25 + Math.random() * 10);
        const temperature = Number((22.5 + Math.cos(i / 6) * 1.5 + Math.random() * 0.4).toFixed(1));

        readings.push({
          nodeId: PROTOTYPE_SENSOR_NODE.nodeId,
          pH,
          turbidity,
          tds,
          temperature,
          overallStatus: 'Safe',
          source: 'seed',
          scenario: 'normal',
          timestamp: pointTime
        });
      }

      const breachTime = new Date(now - 15 * 60 * 1000);
      readings.push({
        nodeId: 'NODE-03-KHAN-RIVER-DIV',
        pH: 8.20,
        turbidity: 5.65,
        tds: 485,
        temperature: 26.2,
        overallStatus: 'Unsafe',
        source: 'seed',
        scenario: 'monsoon_runoff',
        timestamp: breachTime
      });

      const inserted = await Reading.insertMany(readings);
      console.log(`  - Inserted ${inserted.length} demo telemetry readings.`);

      const breachReading = inserted[inserted.length - 1];
      await Alert.findOneAndUpdate(
        { nodeId: 'NODE-03-KHAN-RIVER-DIV', parameter: 'turbidity', status: 'Active' },
        {
          $setOnInsert: {
            nodeId: 'NODE-03-KHAN-RIVER-DIV',
            readingId: breachReading._id,
            parameter: 'turbidity',
            value: 5.65,
            thresholdLimit: 5.0,
            thresholdMin: 0.0,
            thresholdMax: 5.0,
            direction: 'HIGH',
            severity: 'High',
            status: 'Active',
            breachCount: 3,
            lastBreachedAt: breachTime,
            timestamp: breachTime
          }
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
      console.log('  - Seeded prototype active alert for NODE-03-KHAN-RIVER-DIV.');
    }
  } else {
    console.log('[JalDrishti Seeder] Clean baseline mode: Skipping synthetic readings and demo alerts.');
  }

  console.log('[JalDrishti Seeder] Seed operation completed successfully.');

  return {
    thresholdsCount: PROVISIONAL_DEFAULT_THRESHOLDS.length,
    nodeId: PROTOTYPE_SENSOR_NODE.nodeId,
    adminEmail: INITIAL_ADMIN_USER.email,
    includeDemo
  };
}

// Execute directly if run as a script
if (require.main === module) {
  seedDatabase()
    .then(async (result) => {
      console.log('[JalDrishti Seeder] Verification summary:', result);
      await mongoose.disconnect();
      process.exit(0);
    })
    .catch(async (error) => {
      console.error('[JalDrishti Seeder Error] Failed to seed database:', error.message);
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
      process.exit(1);
    });
}

module.exports = {
  seedDatabase,
  PROVISIONAL_DEFAULT_THRESHOLDS,
  PROTOTYPE_SENSOR_NODE,
  PROTOTYPE_SENSOR_NODES,
  INITIAL_ADMIN_USER,
  INITIAL_USERS
};
