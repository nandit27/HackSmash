// Telephony controller - handles incoming call webhooks and call flow orchestration

const twilio = require('twilio');
const { VoiceResponse } = twilio.twiml;
const logger = require('../../utils/logger');
const { CALL_STATES } = require('../../constants/callStates');
const { getLanguageByDTMF, TWILIO_TO_LANGUAGE } = require('../../constants/languages');
const speechService = require('../speech-processing/service');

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

    // Get language from DTMF
    const selectedLanguage = getLanguageByDTMF(Digits);

    if (!selectedLanguage) {
      // Invalid selection, redirect back to language selection
      twiml.say('Invalid selection. Please try again.');
      twiml.redirect('/api/telephony/incoming-call');
    } else {
      // Language selected successfully
      logger.info('Language selected', { 
        callSid: CallSid, 
        language: selectedLanguage.code,
        twilioLanguage: selectedLanguage.twilioLanguage
      });
      
      // Proceed to complaint collection
      twiml.redirect({
        method: 'POST'
      }, `/api/telephony/collect-complaint?language=${selectedLanguage.twilioLanguage}`);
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

/**
 * Collect complaint via speech recording
 */
const collectComplaint = async (req, res) => {
  try {
    const { CallSid, language } = req.query;
    
    logger.info('Starting complaint collection', {
      callSid: CallSid,
      language
    });

    const twiml = new VoiceResponse();
    const selectedLanguage = TWILIO_TO_LANGUAGE[language];

    // Prompts in different languages
    const prompts = {
      'hi-IN': 'कृपया अपनी शिकायत बताएं। बीप के बाद बोलना शुरू करें।',
      'en-US': 'Please describe your complaint. Start speaking after the beep.',
      'gu-IN': 'કૃપા કરીને તમારી ફરિયાદ જણાવો। બીપ પછી બોલવાનું શરૂ કરો।'
    };

    // Say the prompt
    twiml.say(
      {
        voice: selectedLanguage?.twilioVoice || 'Polly.Aditi',
        language: language
      },
      prompts[language] || prompts['hi-IN']
    );

    // Record the complaint
    twiml.record({
      action: `/api/telephony/process-recording?language=${language}`,
      method: 'POST',
      maxLength: parseInt(process.env.MAX_RECORDING_DURATION) || 120, // 2 minutes max
      timeout: 5, // Stop after 5 seconds of silence
      transcribe: false, // We'll use Whisper instead
      playBeep: true,
      trim: 'trim-silence'
    });

    // If recording times out
    twiml.say('We did not receive your complaint. Goodbye.');
    twiml.hangup();

    res.type('text/xml');
    res.send(twiml.toString());

  } catch (error) {
    logger.error('Error in complaint collection', {
      error: error.message,
      stack: error.stack
    });

    const twiml = new VoiceResponse();
    twiml.say('An error occurred. Please try again later.');
    twiml.hangup();
    
    res.type('text/xml');
    res.send(twiml.toString());
  }
};

/**
 * Process recording after it's completed
 */
const processRecording = async (req, res) => {
  try {
    const {
      CallSid,
      RecordingUrl,
      RecordingSid,
      RecordingDuration
    } = req.body;
    const { language } = req.query;

    logger.info('Recording received', {
      callSid: CallSid,
      recordingSid: RecordingSid,
      duration: RecordingDuration,
      language
    });

    const twiml = new VoiceResponse();
    const selectedLanguage = TWILIO_TO_LANGUAGE[language];

    // Check if recording is too short
    if (parseInt(RecordingDuration) < 1) {
      twiml.say(
        {
          voice: selectedLanguage?.twilioVoice || 'Polly.Aditi',
          language: language
        },
        language === 'hi-IN' 
          ? 'रिकॉर्डिंग बहुत छोटी थी। कृपया फिर से प्रयास करें।'
          : language === 'gu-IN'
          ? 'રેકોર્ડિંગ ખૂબ ટૂંકું હતું. કૃપા કરીને ફરી પ્રયાસ કરો.'
          : 'Recording was too short. Please try again.'
      );
      twiml.redirect(`/api/telephony/collect-complaint?language=${language}`);
      
      res.type('text/xml');
      return res.send(twiml.toString());
    }

    // Process speech in background (don't block the call)
    processRecordingAsync(RecordingUrl, RecordingSid, CallSid, selectedLanguage);

    // Acknowledge and continue
    const acknowledgments = {
      'hi-IN': 'धन्यवाद। हम आपकी शिकायत को संसाधित कर रहे हैं। कृपया प्रतीक्षा करें।',
      'en-US': 'Thank you. We are processing your complaint. Please wait.',
      'gu-IN': 'આભાર. અમે તમારી ફરિયાદની પ્રક્રિયા કરી રહ્યા છીએ. કૃપા કરીને રાહ જુઓ.'
    };

    twiml.say(
      {
        voice: selectedLanguage?.twilioVoice || 'Polly.Aditi',
        language: language
      },
      acknowledgments[language] || acknowledgments['hi-IN']
    );

    // Redirect to next step (confirmation will be implemented next)
    twiml.redirect(`/api/telephony/confirm-complaint?callSid=${CallSid}`);

    res.type('text/xml');
    res.send(twiml.toString());

  } catch (error) {
    logger.error('Error processing recording', {
      error: error.message,
      stack: error.stack
    });

    const twiml = new VoiceResponse();
    twiml.say('An error occurred while processing your complaint.');
    twiml.hangup();
    
    res.type('text/xml');
    res.send(twiml.toString());
  }
};

/**
 * Process recording asynchronously
 */
const processRecordingAsync = async (recordingUrl, recordingSid, callSid, language) => {
  try {
    logger.info('Starting async speech processing', {
      recordingSid,
      callSid
    });

    const result = await speechService.processSpeech(
      recordingUrl,
      callSid,
      { expectedLanguage: language }
    );

    // Display transcription prominently in console
    console.log('\n' + '='.repeat(80));
    console.log('🎤 SPEECH TRANSCRIPTION');
    console.log('='.repeat(80));
    console.log(`📞 Call SID: ${callSid}`);
    console.log(`🗣️  Language: ${result.language.name} (${result.language.code})`);
    console.log(`📝 Transcribed Text:`);
    console.log(`   "${result.text}"`);
    console.log(`⏱️  Duration: ${result.duration || 'N/A'}s`);
    console.log(`📊 Confidence: ${result.confidence}`);
    console.log(`🔧 Mode: ${result.mock ? 'MOCK' : 'REAL'}`);
    console.log('='.repeat(80) + '\n');

    logger.info('Speech processed successfully', {
      callSid,
      text: result.text,
      language: result.language.code,
      duration: result.duration
    });

    // Store the transcribed text for later use
    // In production, save to database
    // For now, just log it

  } catch (error) {
    console.error('\n❌ SPEECH PROCESSING FAILED:', error.message);
    logger.error('Async speech processing failed', {
      error: error.message,
      callSid,
      recordingSid
    });
  }
};

module.exports = {
  handleIncomingCall,
  handleLanguageSelection,
  handleCallStatus,
  collectComplaint,
  processRecording
};
