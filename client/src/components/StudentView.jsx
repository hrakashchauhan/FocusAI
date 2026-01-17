import React, { useState, useEffect, useRef } from 'react';
import { socket } from '../services/socket';
import SimplePeer from 'simple-peer';
import { startFocusTracking, stopFocusTracking, updateFaceDetectionStatus } from '../services/focus';

const StudentView = () => {
    // -------------------------------------------------------------------------
    // STATE
    // -------------------------------------------------------------------------
    const [currentQuestion, setCurrentQuestion] = useState(null);
    const [timer, setTimer] = useState(0);
    const [submitted, setSubmitted] = useState(false);
    const [result, setResult] = useState(null); // { correct, points, message }
    const [myScore, setMyScore] = useState(0);
    const [answerText, setAnswerText] = useState('');

    // Media
    const teacherVideoRef = useRef();
    const myVideoRef = useRef();
    const activePeer = useRef(null);

    // -------------------------------------------------------------------------
    // SOCKET & EFFECT LOGIC
    // -------------------------------------------------------------------------
    useEffect(() => {
        if (!socket.connected) socket.connect();
        startFocusTracking();

        socket.on('new_question', (data) => {
            // data: { questionText, type, options, timerDuration, startTime, endTime }
            setCurrentQuestion(data);
            setSubmitted(false);
            setResult(null);
            setAnswerText('');

            // Sync timer
            const remaining = Math.ceil((data.endTime - Date.now()) / 1000);
            setTimer(remaining > 0 ? remaining : 0);
        });

        socket.on('answer_result', (data) => {
            setResult(data);
            if (data.totalScore !== undefined) setMyScore(data.totalScore);
        });

        // WebRTC Receiver
        socket.on('signal', (data) => {
            if (!activePeer.current) {
                const peer = new SimplePeer({ initiator: false, trickle: false });
                peer.on('signal', signal => socket.emit('signal', { target: data.sender, signal }));
                peer.on('stream', stream => {
                    if (teacherVideoRef.current) teacherVideoRef.current.srcObject = stream;
                });
                activePeer.current = peer;
            }
            activePeer.current.signal(data.signal);
        });

        // Local Camera (Focus)
        navigator.mediaDevices.getUserMedia({ video: true, audio: false }).then(stream => {
            if (myVideoRef.current) myVideoRef.current.srcObject = stream;
            // Mock Face Detection Loop
            const interval = setInterval(() => { updateFaceDetectionStatus(true); }, 1000);
            return () => clearInterval(interval);
        }).catch(err => console.error("Cam Error", err));

        return () => {
            stopFocusTracking();
            socket.off('new_question');
            socket.off('answer_result');
            socket.off('signal');
            if (activePeer.current) activePeer.current.destroy();
        };
    }, []);

    // Timer Countdown
    useEffect(() => {
        if (timer > 0) {
            const i = setInterval(() => setTimer(t => t - 1), 1000);
            return () => clearInterval(i);
        }
    }, [timer]);

    // -------------------------------------------------------------------------
    // HANDLERS
    // -------------------------------------------------------------------------
    const handleSubmit = (val) => {
        if (submitted || timer <= 0) return;

        const finalAns = val || answerText;
        if (!finalAns) return;

        socket.emit('submit_answer', {
            questionId: currentQuestion.timestamp,
            answer: finalAns,
            submitTime: Date.now()
        });
        setAnswerText(finalAns);
        setSubmitted(true);
    };

    // -------------------------------------------------------------------------
    // RENDER
    // -------------------------------------------------------------------------
    return (
        <div style={{ height: '100vh', background: '#1a202c', color: 'white', display: 'flex', overflow: 'hidden', fontFamily: 'Inter, sans-serif' }}>

            {/* MAIN VIDEO AREA (Teacher) */}
            <div style={{ flex: 1, position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <video
                    ref={teacherVideoRef}
                    autoPlay
                    playsInline
                    style={{ maxHeight: '100%', maxWidth: '100%', width: '100%', height: '100%', objectFit: 'contain' }}
                />

                {/* Fallback Text if no video */}
                {!activePeer.current && (
                    <div style={{ position: 'absolute', color: '#718096' }}>
                        Waiting for Teacher's Video Feed...
                    </div>
                )}

                {/* --- MODULE 1.1: QUESTION POPUP --- */}
                {currentQuestion && timer > 0 && !submitted && (
                    <div style={{
                        position: 'absolute', bottom: '50px', left: '50%', transform: 'translateX(-50%)',
                        background: 'rgba(255, 255, 255, 0.95)', color: '#1a202c',
                        padding: '30px', borderRadius: '20px', width: '90%', maxWidth: '600px',
                        boxShadow: '0 20px 40px rgba(0,0,0,0.4)', textAlign: 'center',
                        animation: 'slideUp 0.3s ease-out'
                    }}>
                        <div style={{ fontSize: '0.9em', textTransform: 'uppercase', color: '#718096', marginBottom: '10px' }}>Pop Quiz</div>
                        <h2 style={{ margin: '0 0 20px 0', fontSize: '1.5em' }}>{currentQuestion.questionText}</h2>

                        {/* Timer Circle */}
                        <div style={{
                            width: '60px', height: '60px', borderRadius: '50%', background: timer < 5 ? '#e53e3e' : '#3182ce', color: 'white',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2em', fontWeight: 'bold',
                            margin: '0 auto 20px auto', boxShadow: '0 4px 10px rgba(0,0,0,0.2)'
                        }}>
                            {timer}
                        </div>

                        {/* Input Area */}
                        {currentQuestion.type === 'MCQ' ? (
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
                                {currentQuestion.options.map((opt, i) => (
                                    <button
                                        key={i}
                                        onClick={() => handleSubmit(opt)}
                                        style={{
                                            padding: '15px', border: '2px solid #e2e8f0', borderRadius: '12px', background: 'white',
                                            fontSize: '1.1em', cursor: 'pointer', transition: 'all 0.2s',
                                            fontWeight: '600', color: '#4a5568'
                                        }}
                                        onMouseOver={e => e.target.style.borderColor = '#667eea'}
                                        onMouseOut={e => e.target.style.borderColor = '#e2e8f0'}
                                    >
                                        {opt}
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <div style={{ display: 'flex', gap: '10px' }}>
                                <input
                                    autoFocus
                                    placeholder="Type your answer..."
                                    value={answerText}
                                    onChange={e => setAnswerText(e.target.value)}
                                    style={{ flex: 1, padding: '15px', borderRadius: '12px', border: '1px solid #cbd5e0', fontSize: '1.1em' }}
                                />
                                <button
                                    onClick={() => handleSubmit()}
                                    style={{ padding: '0 30px', background: '#3182ce', color: 'white', border: 'none', borderRadius: '12px', fontWeight: 'bold', fontSize: '1.1em', cursor: 'pointer' }}
                                >
                                    Submit
                                </button>
                            </div>
                        )}
                    </div>
                )}

                {/* --- FEEDBACK POPUP --- */}
                {(result || (submitted && !result)) && (
                    <div style={{
                        position: 'absolute', top: '20px', left: '50%', transform: 'translateX(-50%)',
                        background: result ? (result.correct ? '#48bb78' : '#f56565') : '#ecc94b',
                        color: 'white', padding: '15px 30px', borderRadius: '50px',
                        boxShadow: '0 4px 15px rgba(0,0,0,0.2)', fontWeight: 'bold',
                        display: 'flex', alignItems: 'center', gap: '10px'
                    }}>
                        {result ? (
                            <>
                                <span style={{ fontSize: '1.5em' }}>{result.correct ? '🎉' : '❌'}</span>
                                <div>
                                    <div>{result.message}</div>
                                    <div style={{ fontSize: '0.8em', opacity: 0.9 }}>Current Score: {myScore}</div>
                                </div>
                            </>
                        ) : (
                            <>
                                <span>⏳</span> Answer Submitted. Tracking Focus...
                            </>
                        )}
                    </div>
                )}
            </div>

            {/* SIDEBAR (Focus & Stats) */}
            <div style={{ width: '280px', background: '#2d3748', padding: '20px', display: 'flex', flexDirection: 'column' }}>
                <div style={{ marginBottom: '30px' }}>
                    <h3 style={{ margin: '0 0 10px 0', color: '#a0aec0', fontSize: '0.9em', textTransform: 'uppercase' }}>Your Score</h3>
                    <div style={{ fontSize: '2.5em', fontWeight: 'bold', color: '#fff' }}>{myScore} <span style={{ fontSize: '0.4em', color: '#63b3ed' }}>PTS</span></div>
                </div>

                {/* --- MODULE 1.3: LOCAL FOCUS VIDEO --- */}
                <div style={{ background: '#1a202c', padding: '10px', borderRadius: '15px', border: '1px solid #4a5568' }}>
                    <div style={{ fontSize: '0.8em', color: '#a0aec0', marginBottom: '10px', display: 'flex', justifyContent: 'space-between' }}>
                        <span>FOCUS ANALYZER</span>
                        <span style={{ color: '#48bb78' }}>● Active</span>
                    </div>
                    <div style={{ position: 'relative', width: '100%', borderRadius: '10px', overflow: 'hidden', aspectRatio: '4/3' }}>
                        <video ref={myVideoRef} autoPlay muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: 0.7 }} />
                        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: '5px', background: 'rgba(0,0,0,0.6)', color: 'white', fontSize: '0.7em', textAlign: 'center' }}>
                            Analyzing Eye Contact & Tabs...
                        </div>
                    </div>
                    <p style={{ fontSize: '0.75em', color: '#718096', marginTop: '10px', lineHeight: '1.4' }}>
                        ⚠️ Keeping this tab active and staying in frame ensures 100% focus score.
                    </p>
                </div>
            </div>
        </div>
    );
};

export default StudentView;
