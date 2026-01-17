// Main route aggregator - combines all module routes

const express = require('express');
const router = express.Router();

const telephonyRoutes = require('./telephony');
const healthRoutes = require('./health');

// Mount routes
router.use('/telephony', telephonyRoutes);
router.use('/health', healthRoutes);

module.exports = router;
