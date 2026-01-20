// Main application entry point - bootstraps Express server and initializes middleware

// Load environment variables first
require('dotenv').config();

const app = require('./app');
const logger = require('./utils/logger');

const PORT = process.env.PORT || 3000;

// Start server
const server = app.listen(PORT, () => {
  logger.info(`Municipal Call Center server started`, {
    port: PORT,
    environment: process.env.NODE_ENV || 'development',
    nodeVersion: process.version
  });
  
  logger.info(`Webhook URL: http://localhost:${PORT}/api/telephony/incoming-call`);
  
  // Display STT mode
  const hasGoogleCreds = !!process.env.GOOGLE_APPLICATION_CREDENTIALS;
  console.log('\n' + '='.repeat(60));
  console.log('🚀 Server Started Successfully!');
  console.log('='.repeat(60));
  console.log(`📍 Port: ${PORT}`);
  console.log(`🌐 Webhook: http://localhost:${PORT}/api/telephony/incoming-call`);
  console.log(`🎤 Speech-to-Text: ${hasGoogleCreds ? 'Google Cloud (Real)' : 'Mock Mode'}`);
  if (!hasGoogleCreds) {
    console.log('\n💡 Tip: Set GOOGLE_APPLICATION_CREDENTIALS in .env for real STT');
  }
  console.log('\n🔗 Use ngrok to expose: ngrok http ' + PORT);
  console.log('='.repeat(60) + '\n');
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM signal received: closing HTTP server');
  server.close(() => {
    logger.info('HTTP server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  logger.info('SIGINT signal received: closing HTTP server');
  server.close(() => {
    logger.info('HTTP server closed');
    process.exit(0);
  });
});

module.exports = server;
