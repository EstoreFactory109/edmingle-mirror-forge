#!/usr/bin/env node

/**
 * Test Script for Recording Automation
 * 
 * This script helps test and debug the recording automation system.
 * Run with: node test-recording-automation.js
 */

const mongoose = require('mongoose');
require('dotenv').config();

// Import the automation service
const ZoomAutomationService = require('./dist/services/BackgroundAutomation/zoomAutomations.service').default;

async function testRecordingAutomation() {
    try {
        console.log('🔧 Testing Recording Automation System...\n');

        // Connect to MongoDB
        console.log('📡 Connecting to MongoDB...');
        await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/edmingle');
        console.log('✅ Connected to MongoDB\n');

        // Get automation service instance
        const automationService = ZoomAutomationService.getInstance();

        // Check automation status
        console.log('📊 Automation Status:');
        const status = automationService.getStatus();
        console.log(JSON.stringify(status, null, 2));
        console.log('');

        // Test manual trigger for recording fetch
        console.log('🎯 Testing manual recording fetch trigger...');
        await automationService.manualTriggerRecordingFetch();
        console.log('✅ Manual trigger completed\n');

        // Test manual trigger for meeting creation
        console.log('🎯 Testing manual meeting creation trigger...');
        await automationService.manualTriggerMeetingCreation();
        console.log('✅ Manual trigger completed\n');

        console.log('🎉 All tests completed successfully!');
        console.log('\n📝 Next steps:');
        console.log('1. Check server logs for detailed automation activity');
        console.log('2. Verify that batches have proper Zoom meeting IDs');
        console.log('3. Ensure Zoom API credentials are configured correctly');
        console.log('4. Check that recordings are actually available in Zoom');

    } catch (error) {
        console.error('❌ Test failed:', error.message);
        console.error('Stack trace:', error.stack);
    } finally {
        // Close MongoDB connection
        await mongoose.disconnect();
        console.log('\n🔌 Disconnected from MongoDB');
        process.exit(0);
    }
}

// Run the test
testRecordingAutomation();
