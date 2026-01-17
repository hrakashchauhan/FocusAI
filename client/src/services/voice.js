// client/src/services/voice.js

// Predefined strict commands for Module 3.1 compliance
const COMMANDS = {
    PUSH_QUESTION: ['start question', 'push question', 'send question', 'ask question'], // "Start question"
    NEXT_QUESTION: ['next question', 'next'], // "Next question"
    STOP_TIMER: ['stop', 'stop timer', 'end question'], // "End question" / "Pause class"
    SET_10S: ['ten seconds', '10 seconds'],
    SET_20S: ['twenty seconds', '20 seconds'],
    SET_30S: ['thirty seconds', '30 seconds']
};

export const isVoiceSupported = () => {
    return 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window;
};

export const startListening = (onCommandMatch, onStatusChange) => {
    if (!isVoiceSupported()) return null;

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();

    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onstart = () => {
        console.log('Voice: Listening...');
        if (onStatusChange) onStatusChange('LISTENING');
    };

    recognition.onend = () => {
        console.log('Voice: Stopped.');
        if (onStatusChange) onStatusChange('STOPPED');
    };

    recognition.onerror = (event) => {
        console.error('Voice Error:', event.error);
        if (onStatusChange) onStatusChange('ERROR');
    };

    recognition.onresult = (event) => {
        const last = event.results.length - 1;
        const transcript = event.results[last][0].transcript.trim().toLowerCase();
        console.log('Voice Heard:', transcript);

        // Strict Matching Logic
        let matchedCommand = null;

        if (COMMANDS.PUSH_QUESTION.some(c => transcript.includes(c))) matchedCommand = 'PUSH_QUESTION';
        else if (COMMANDS.NEXT_QUESTION.some(c => transcript.includes(c))) matchedCommand = 'NEXT_QUESTION';
        else if (COMMANDS.STOP_TIMER.some(c => transcript.includes(c))) matchedCommand = 'STOP_TIMER';
        else if (COMMANDS.SET_10S.some(c => transcript.includes(c))) matchedCommand = 'SET_10S';
        else if (COMMANDS.SET_20S.some(c => transcript.includes(c))) matchedCommand = 'SET_20S';
        else if (COMMANDS.SET_30S.some(c => transcript.includes(c))) matchedCommand = 'SET_30S';

        if (matchedCommand) {
            console.log('Voice Match:', matchedCommand);
            onCommandMatch({ command: matchedCommand, transcript });
        } else {
            // Optional: Callback for unrecognized speech if we want to show "???" UI
            onCommandMatch({ command: 'UNKNOWN', transcript });
        }
    };

    recognition.start();
    return recognition;
};

export const stopListening = (recognition) => {
    if (recognition) recognition.stop();
};
