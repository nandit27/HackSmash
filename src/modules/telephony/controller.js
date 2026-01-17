// Telephony controller - handles incoming call webhooks and call flow orchestration

const twilio = require('twilio');
const { VoiceResponse } = twilio.twiml;
const logger = require('../../utils/logger');
const { CALL_STATES } = require('../../constants/callStates');

/**
 * Handles incoming call webhook from Twilio
 * This is the entry point when someone calls the municipal number
 */
const handleIncomingCall = async (req, res) => {
  try {
    const { CallSid, From, To, CallStatus } = req.body;
    
    logger.info('Incoming call received', {
      callSid: CallSid,
      from: From,
      to: To,
      status: CallStatus
    });

    // Create a new TwiML response
    const twiml = new VoiceResponse();

    // Welcome message in multiple languages (we'll enhance this with TTS later)
    const gather = twiml.gather({
      input: 'dtmf',
      numDigits: 1,
      action: '/api/telephony/language-selection',
      method: 'POST',
      timeout: 10
    });

    // Initial greeting (we'll replace this with proper multilingual TTS)
    gather.say(
      {
        voice: 'Polly.Aditi',
        language: 'hi-IN'
      },
      'नमस्कार। नगर निगम कॉल सेंटर में आपका स्वागत है। ' +
      'Welcome to Municipal Corporation Call Center. ' +
      'हिंदी के लिए 1 दबाएं। Press 2 for English. ગુજરાતી માટે 3 દબાવો।'
    );

    // If no input, repeat the message
    twiml.redirect('/api/telephony/incoming-call');

    // Set response type and send TwiML
    res.type('text/xml');
    res.send(twiml.toString());

    logger.info('TwiML response sent for incoming call', { callSid: CallSid });

  } catch (error) {
    logger.error('Error handling incoming call', {
      error: error.message,
      stack: error.stack
    });

    // Send error response to Twilio
    const twiml = new VoiceResponse();
    twiml.say('We are experiencing technical difficulties. Please try again later.');
    twiml.hangup();
    
    res.type('text/xml');
    res.send(twiml.toString());
  }
};

/**
 * Handles language selection from DTMF input
 */
const handleLanguageSelection = async (req, res) => {
  try {
    const { CallSid, Digits } = req.body;
    
    logger.info('Language selection received', {
      callSid: CallSid,
      digits: Digits
    });

    const twiml = new VoiceResponse();

    // Map digit to language
    const languageMap = {
      '1': 'hi-IN',
      '2': 'en-US',
      '3': 'gu-IN'
    };

    const selectedLanguage = languageMap[Digits];

    if (!selectedLanguage) {
      // Invalid selection, redirect back to language selection
      twiml.say('Invalid selection. Please try again.');
      twiml.redirect('/api/telephony/incoming-call');
    } else {
      // Language selected successfully
      // Store language in session (we'll implement proper session management later)
      logger.info('Language selected', { callSid: CallSid, language: selectedLanguage });
      
      // Proceed to complaint collection
      twiml.redirect({
        method: 'POST'
      }, `/api/telephony/collect-complaint?language=${selectedLanguage}`);
    }

    res.type('text/xml');
    res.send(twiml.toString());

  } catch (error) {
    logger.error('Error handling language selection', {
      error: error.message,
      stack: error.stack
    });

    const twiml = new VoiceResponse();
    twiml.say('An error occurred. Please try again.');
    twiml.hangup();
    
    res.type('text/xml');
    res.send(twiml.toString());
  }
};

/**
 * Handles call status updates from Twilio
 */
const handleCallStatus = async (req, res) => {
  try {
    const { CallSid, CallStatus, CallDuration } = req.body;
    
    logger.info('Call status update', {
      callSid: CallSid,
      status: CallStatus,
      duration: CallDuration
    });

    // Store call status in database (to be implemented)
    // For now, just log it

    res.status(200).send('OK');

  } catch (error) {
    logger.error('Error handling call status', {
      error: error.message,
      stack: error.stack
    });
    res.status(500).send('Error');
  }
};

module.exports = {
  handleIncomingCall,
  handleLanguageSelection,
  handleCallStatus
};
