import React, { useState, useEffect, useRef } from 'react';
import { socket } from '../services/socket';
import SimplePeer from 'simple-peer';
import { startListening, stopListening, isVoiceSupported } from '../services/voice';
import axios from 'axios';
import ReportView from './ReportView';

// --- MODULE 3.3: CLASS STATES ---
const CLASS_STATE = {
    LECTURE: 'LECTURE', // Default
    QUESTION_ACTIVE: 'QUESTION_ACTIVE',
    DISCUSSION: 'DISCUSSION'
};

const TeacherPanel = () => {
    // State - Class Management
    const [classState, setClassState] = useState(CLASS_STATE.LECTURE);
    const [queue, setQueue] = useState([
        { text: "What is the capital of France?", mode: "MCQ", options: ["Paris", "London", "Berlin"], correct: "Paris", duration: 10 },
        { text: "Define 'Polymorphism' in one word.", mode: "MANUAL", correct: "Shape-shifting", duration: 20 },
    ]);

    // State - Current Question
    const [questionText, setQuestionText] = useState('');
    const [answerMode, setAnswerMode] = useState('MCQ');
    const [options, setOptions] = useState(['', '', '']);
    const [correctAnswer, setCorrectAnswer] = useState('');
    const [timerDuration, setTimerDuration] = useState(10);

    // State - Live Data & Voice
    const [liveStats, setLiveStats] = useState(null);
    const [userCount, setUserCount] = useState(0);
    const [distractedStudents, setDistractedStudents] = useState([]);
    const [leaderboard, setLeaderboard] = useState([]);

    // Voice State (Module 3.1)
    const [isVoiceActive, setIsVoiceActive] = useState(false);
    const [lastVoiceCmd, setLastVoiceCmd] = useState(null);

    // Report State (Module 4)
    const [showReport, setShowReport] = useState(false);
    const [activeSessionId, setActiveSessionId] = useState(null);

    // Refs
    const userVideoRef = useRef();
    const peersRef = useRef([]);
    const recognitionRef = useRef(null);

    // -------------------------------------------------------------------------
    // EFFECTS
    // -------------------------------------------------------------------------
    useEffect(() => {
        if (!socket.connected) {
            navigate('/');
            return;
        }

        // Fetch Session ID
        axios.get('http://localhost:3000/api/session/current')
            .then(res => setActiveSessionId(res.data.sessionId))
            .catch(e => console.log("No active session:", e.message));

        socket.on('user_count', setUserCount);
        socket.on('teacher_live_status', setLiveStats);
        socket.on('distracted_student', (d) => {
            setDistractedStudents(p => [{ ...d, time: Date.now() }, ...p].slice(0, 5));
            if (distractedStudents.length > 3) setLastVoiceCmd({ transcript: "⚠️ High Distraction: Consider asking a question.", status: 'SYSTEM' });
        });
        socket.on('leaderboard_update', setLeaderboard);
        socket.on('user_connected', (id) => { if (userVideoRef.current && userVideoRef.current.srcObject) callUser(id, userVideoRef.current.srcObject); });
        socket.on('signal', d => { const p = peersRef.current.find(x => x.peerID === d.sender); if (p) p.peer.signal(d.signal); });

        return () => {
            socket.off('user_count');
            socket.off('teacher_live_status');
            socket.off('distracted_student');
            socket.off('leaderboard_update');
            socket.off('user_connected');
            socket.off('signal');
            if (recognitionRef.current) stopListening(recognitionRef.current);
        };
    }, []);

    // -------------------------------------------------------------------------
    // HANDLERS
    // -------------------------------------------------------------------------
    const toggleVoice = () => {
        if (isVoiceActive) {
            stopListening(recognitionRef.current);
            setIsVoiceActive(false);
            setLastVoiceCmd(null);
        } else {
            recognitionRef.current = startListening((data) => {
                handleVoiceCommand(data);
            }, (status) => {
                if (status === 'ERROR') setIsVoiceActive(false);
            });
            setIsVoiceActive(true);
        }
    };

    const handleVoiceCommand = ({ command, transcript }) => {
        if (command === 'UNKNOWN') {
            setLastVoiceCmd({ transcript: `?? "${transcript}"`, status: 'UNKNOWN' });
            return;
        }
        setLastVoiceCmd({ transcript: `✅ ${command}`, status: 'MATCH' });

        switch (command) {
            case 'PUSH_QUESTION': handlePushQuestion(); break;
            case 'NEXT_QUESTION': loadNextFromQueue(); break;
            case 'STOP_TIMER': setClassState(CLASS_STATE.DISCUSSION); break;
            case 'SET_10S': setTimerDuration(10); break;
            case 'SET_20S': setTimerDuration(20); break;
            case 'SET_30S': setTimerDuration(30); break;
            default: break;
        }
    };

    const loadNextFromQueue = () => {
        if (queue.length === 0) return alert("Queue Empty!");
        const [next, ...rest] = queue;
        setQueue(rest);
        setQuestionText(next.text);
        setAnswerMode(next.mode);
        if (next.mode === 'MCQ') setOptions(next.options || []);
        setCorrectAnswer(next.correct);
        setTimerDuration(next.duration || 10);
        handlePushQuestion(next);
    };

    const startBroadcasting = () => {
        navigator.mediaDevices.getUserMedia({ video: true, audio: true }).then(s => {
            if (userVideoRef.current) userVideoRef.current.srcObject = s;
        });
    };
    const callUser = (id, s) => { const p = new SimplePeer({ initiator: true, trickle: false, stream: s }); p.on('signal', sig => socket.emit('signal', { target: id, signal: sig })); peersRef.current.push({ peerID: id, peer: p }); };

    const handlePushQuestion = (forcedData = null) => {
        const qText = forcedData ? forcedData.text : questionText;
        if (!qText) return alert("No Question!");

        const payload = {
            questionText: qText,
            mode: forcedData ? forcedData.mode : answerMode,
            options: forcedData && forcedData.mode === 'MCQ' ? forcedData.options : (answerMode === 'MCQ' ? options : []),
            correctAnswer: forcedData ? forcedData.correct : correctAnswer,
            timerDuration: forcedData ? forcedData.duration : timerDuration
        };

        socket.emit('push_question', payload);
        setClassState(CLASS_STATE.QUESTION_ACTIVE);
        setTimeout(() => { setClassState(CLASS_STATE.DISCUSSION); }, payload.timerDuration * 1000 + 1000);
    };

    const handleEndSession = () => {
        if (!confirm("End Class and Generate AI Report?")) return;
        setShowReport(true);
    };

    // RENDER REPORT
    if (showReport && activeSessionId) {
        return <ReportView sessionId={activeSessionId} onClose={() => setShowReport(false)} />;
    }

    // RENDER MAIN UI
    return (
        <div style={{ padding: '20px', background: '#f4f6f8', minHeight: '100vh', fontFamily: 'Inter', display: 'flex', gap: '20px' }}>

            {/* LEFT SIDEBAR: QUEUE */}
            <div style={{ width: '250px', background: 'white', padding: '15px', borderRadius: '12px', height: 'fit-content' }}>
                <h4 style={{ marginTop: 0 }}>📋 Queue ({queue.length})</h4>
                {queue.map((q, i) => (
                    <div key={i} style={{ padding: '10px', border: '1px solid #eee', marginBottom: '5px', borderRadius: '5px', fontSize: '0.85em', cursor: 'pointer' }} onClick={() => { setQuestionText(q.text); setAnswerMode(q.mode); }}>
                        <strong>{q.mode}</strong>: {q.text.substr(0, 40)}...
                    </div>
                ))}
            </div>

            {/* MAIN PANEL */}
            <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '20px', background: 'white', padding: '15px', borderRadius: '12px', alignItems: 'center' }}>
                    <div>
                        <h2 style={{ margin: 0 }}>Classroom Control</h2>
                        <small style={{ color: classState === CLASS_STATE.QUESTION_ACTIVE ? 'green' : 'gray' }}>State: {classState}</small>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                        {lastVoiceCmd && (
                            <div style={{
                                padding: '8px 15px', borderRadius: '20px', fontSize: '0.9em', fontWeight: 'bold',
                                background: lastVoiceCmd.status === 'MATCH' ? '#c6f6d5' : (lastVoiceCmd.status === 'SYSTEM' ? '#feebc8' : '#fed7d7'),
                                color: lastVoiceCmd.status === 'MATCH' ? '#22543d' : (lastVoiceCmd.status === 'SYSTEM' ? '#822727' : '#822727')
                            }}>
                                {lastVoiceCmd.transcript}
                            </div>
                        )}
                        <button onClick={toggleVoice} style={{ background: isVoiceActive ? '#e53e3e' : '#cbd5e0', color: 'white', border: 'none', padding: '10px', borderRadius: '50%', width: '40px', height: '40px', cursor: 'pointer' }}>🎤</button>

                        <button onClick={handleEndSession} style={{ background: '#e53e3e', color: 'white', border: 'none', padding: '10px 20px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', marginLeft: '20px' }}>
                            🛑 End & Report
                        </button>
                    </div>
                </div>

                <div style={{ background: 'white', padding: '20px', borderRadius: '12px', marginBottom: '20px' }}>
                    <div style={{ display: 'flex', gap: '10px', marginBottom: '10px' }}>
                        <input style={{ flex: 1, padding: '10px', border: '1px solid #ddd' }} value={questionText} onChange={e => setQuestionText(e.target.value)} placeholder="Current Question..." />
                        <select value={timerDuration} onChange={e => setTimerDuration(Number(e.target.value))}>
                            <option value={10}>10s</option>
                            <option value={20}>20s</option>
                            <option value={30}>30s</option>
                        </select>
                        <button onClick={() => handlePushQuestion()} style={{ background: 'blue', color: 'white', border: 'none', padding: '10px 20px', borderRadius: '5px' }}>PUSH</button>
                    </div>
                </div>

                {liveStats && (
                    <div style={{ background: 'white', padding: '20px', borderRadius: '12px' }}>
                        <h4>📊 Live Results</h4>
                        <div style={{ display: 'flex', gap: '20px' }}>
                            <div>Answers: {liveStats.answeredCount} / {liveStats.totalStudents}</div>
                        </div>
                    </div>
                )}
            </div>

            <div style={{ width: '200px' }}>
                <div style={{ width: '100%', height: '150px', background: 'black', borderRadius: '10px', overflow: 'hidden', marginBottom: '10px' }}>
                    <video ref={userVideoRef} autoPlay muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    <button onClick={startBroadcasting} style={{ position: 'absolute', margin: '5px', fontSize: '0.7em' }}>Cam On</button>
                </div>
                <div style={{ background: 'white', padding: '10px', borderRadius: '10px' }}>
                    <h5>Top Students</h5>
                    {leaderboard.map(s => <div key={s.id}>{s.name}: {s.score}</div>)}
                </div>
            </div>
        </div>
    );
};

export default TeacherPanel;
