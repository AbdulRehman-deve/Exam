// ============================================================================
// Nigraan — MongoDB Connection Configuration (Mongoose)
// ============================================================================
const mongoose = require('mongoose');

// Enable Mongoose sanitizeFilter to strip $-prefixed query operators from user-supplied filters
mongoose.set('sanitizeFilter', true);

let isConnected = false;

async function connectDB() {
  const uri = process.env.MONGO_URI || 'mongodb://localhost:27017/nigraan';

  // Connection event handlers
  mongoose.connection.on('connected', () => {
    isConnected = true;
    console.log(`✅ MongoDB connected successfully to: ${mongoose.connection.host}:${mongoose.connection.port}/${mongoose.connection.name}`);
  });

  mongoose.connection.on('error', (err) => {
    isConnected = false;
    console.error(`❌ MongoDB connection error: ${err.message}`);
  });

  mongoose.connection.on('disconnected', () => {
    isConnected = false;
    console.warn('⚠️  MongoDB disconnected.');
  });

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
    });
    isConnected = true;
    return mongoose.connection;
  } catch (err) {
    isConnected = false;
    console.error(`❌ Failed to connect to MongoDB at ${uri}:`, err.message);
    console.warn('💡 Ensure MongoDB daemon (mongod) is running or configure MONGO_URI in .env');
    // Note: Do not exit immediately so health routes can still report degraded status if needed
    return null;
  }
}

function getStatus() {
  const stateMap = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  const readyState = mongoose.connection.readyState;
  return {
    connected: readyState === 1,
    readyState,
    statusText: stateMap[readyState] || 'unknown',
    host: mongoose.connection.host || 'localhost',
    port: mongoose.connection.port || 27017,
    name: mongoose.connection.name || 'nigraan',
  };
}

module.exports = {
  connectDB,
  getStatus,
};
