# FocusAI

> An intelligent real-time classroom platform that tracks student focus, runs live quizzes, and generates AI-powered session reports.

FocusAI is a full-stack web app for live, interactive teaching sessions. A teacher hosts a class and pushes timed questions to students in real time; students answer and are scored on a blend of **accuracy, speed, and focus**. Throughout the session the app monitors each student's engagement (tab visibility and face-presence signals), surfaces distracted students to the teacher live, and at the end produces an analytics report — optionally enriched with a Google Gemini summary highlighting knowledge gaps and recommendations.

The project is split into a React client and a Node/Express + Socket.IO server, with MongoDB for session persistence.

## Features

- **Role-based join flow** — pick Student or Teacher, enter a name (and room code for students) on a single join screen.
- **Live questions & quizzes** — teachers push MCQ or manual-answer questions with a configurable timer; students receive them instantly over Socket.IO.
- **Multi-factor scoring** — each answer is scored on Accuracy (50%), Speed (30%, linear time decay), and Focus (20%), with a live top-5 leaderboard.
- **Focus tracking** — the client reports an engagement score every 5 seconds based on tab visibility and a face-detection hook; the server flags students whose score drops below 50 ("Tab Switch" / "No Face").
- **Live video** — peer-to-peer video streaming between teacher and students via WebRTC (`simple-peer`) with Socket.IO signaling.
- **Voice commands (teacher)** — control the class hands-free using the Web Speech API (e.g. "start question", "next question", "stop", "10/20/30 seconds").
- **Session reports** — a REST endpoint aggregates attendance, accuracy, average focus, rankings, and the top student.
- **AI analysis** — a Gemini-powered endpoint turns session data into a structured JSON report (summary, knowledge gaps, revision notes, recommendations).
- **Persistence** — sessions, students, questions, answers, and focus logs are stored in MongoDB via Mongoose.

## Tech stack

**Client**
- React 19 + React Router 7
- Vite 7 (with `vite-plugin-node-polyfills`)
- Socket.IO client, `simple-peer` (WebRTC), Axios
- Web Speech API (voice commands)

**Server**
- Node.js + Express 5
- Socket.IO 4 (real-time events)
- MongoDB + Mongoose
- Google Generative AI (`@google/generative-ai`, Gemini)
- `cors`, `nodemon` (dev)

## Getting started

### Prerequisites

- Node.js (18+ recommended)
- A running MongoDB instance (local or hosted)
- A Google Generative AI (Gemini) API key — optional, only needed for the AI report endpoint

### 1. Server

```bash
cd server
npm install
```

Create a `.env` file in `server/` (the server reads these via `process.env`):

```env
MONGO_URI=mongodb://localhost:27017/focusai
GEMINI_API_KEY=your_gemini_api_key
```

> If `MONGO_URI` is omitted it defaults to `mongodb://localhost:27017/focusai`. If `GEMINI_API_KEY` is omitted, the AI report endpoint will fail gracefully and return a fallback message.

Run the server (listens on port `3000`):

```bash
node index.js
# or, for auto-reload during development:
npx nodemon index.js
```

### 2. Client

```bash
cd client
npm install
npm run dev      # start the Vite dev server
```

Other client scripts:

```bash
npm run build    # production build
npm run preview  # preview the production build
npm run lint     # run ESLint
```

The client connects to the server at `http://localhost:3000` (configured in `client/src/services/socket.js`). Open the Vite dev URL, choose Teacher or Student, and join the same session.

## Project structure

```
FocusAI/
├── client/                     # React + Vite front end
│   ├── src/
│   │   ├── App.jsx             # Routes: / (join), /teacher, /student
│   │   ├── components/         # JoinScreen, TeacherPanel, StudentView, ReportView
│   │   └── services/           # socket.io client, focus tracking, voice commands
│   ├── index.html
│   └── vite.config.js
└── server/                     # Express + Socket.IO back end
    ├── index.js                # App entry, session bootstrap, socket wiring
    ├── db.js                   # MongoDB connection
    ├── store.js                # In-memory live state (focus & student maps)
    ├── models/Schemas.js       # Session, Student, Question, Answer, FocusLog
    ├── routes/api.js           # Session report + AI report endpoints
    ├── services/gemini.js      # Gemini session analysis
    └── socket/                 # questionHandler, focusHandler
```

### Key API endpoints

- `GET /api/session/current` — returns the current active session ID.
- `GET /api/session/:sessionId/report` — aggregated session stats, attendance, and rankings.
- `POST /api/session/:sessionId/ai-report` — Gemini-generated structured analysis.

## Notes & limitations

- This is a prototype/demo. On startup the server auto-creates a single session under a `default_teacher`; there is no authentication or multi-room isolation (the room code is captured but not yet enforced).
- Face detection is wired as a hook (`updateFaceDetectionStatus`) — the focus score is currently driven primarily by tab visibility.
- The server URL is hard-coded to `localhost:3000` on the client and the port is fixed at `3000` on the server.
- Some report values (e.g. session duration) are placeholders in the current build.
- Voice commands rely on the Web Speech API and work best in Chromium-based browsers.

## Author

**Akash Kumar** ([@hrakashchauhan](https://github.com/hrakashchauhan))
