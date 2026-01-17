// server/socket/focusHandler.js
const store = require('../store');
const { FocusLog } = require('../models/Schemas');
const ONE_MINUTE = 60 * 1000;

module.exports = (io, socket) => {
    socket.on('focus_update', async (data) => {
        let studentData = store.focusData.get(socket.id) || { history: [], lastScore: 100 };
        studentData.lastScore = data.score;
        studentData.history.push({ time: Date.now(), score: data.score });

        const tenMinsAgo = Date.now() - (10 * ONE_MINUTE);
        studentData.history = studentData.history.filter(h => h.time > tenMinsAgo);

        store.focusData.set(socket.id, studentData);

        // Determine distraction cause
        const cause = !data.isTabActive ? "Tab Switch" : (!data.isFaceDetected ? "No Face" : null);

        if (data.score < 50) {
            io.emit('distracted_student', {
                studentId: socket.id,
                score: data.score,
                cause: cause || "Unknown"
            });
        }

        // Persist to DB (Sampled or All?)
        // Writing every 5s per student is heavy for Mongo. 
        // In prototype, maybe write if status changes or periodically.
        // Let's write ALL for "Detailed Analytics" requirement.
        if (global.currentSessionId) {
            try {
                await FocusLog.create({
                    sessionId: global.currentSessionId,
                    studentId: socket.id,
                    score: data.score,
                    isTabActive: data.isTabActive,
                    isFaceDetected: data.isFaceDetected
                });
            } catch (err) {
                // console.error(err); // suppress spam
            }
        }
    });

    socket.on('disconnect', () => {
        store.focusData.delete(socket.id);
    });
};
