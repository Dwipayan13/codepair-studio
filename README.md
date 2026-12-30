# CodePair Studio — Real-Time Mock Interview Room

A full-stack collaborative technical interview platform built with **React + TypeScript + CodeMirror 6**, **Express + Socket.IO**, and **SQLite (`sql.js` WebAssembly)**.

Create a shareable interview room in one click, collaborate live on code and a shared whiteboard, track time with a server-synced countdown timer, and score candidates inside a **server-gated private evaluation rubric** that exports clean Markdown scorecards.

## Key Features

- **Real-Time Collaborative IDE (`CodeMirror 6`)**: Syntax highlighting and live Socket.IO synchronization across **Java**, **Python**, and **JavaScript**.
- **Server-Gated Private Interviewer Rubric**:
  - Generating a room returns a cryptographic `interviewerKey`.
  - Both REST (`GET /api/rooms/:id`, `GET /api/rooms/:id/report`, `PATCH /api/rooms/:id/complete`) and Socket.IO (`evaluation:update`) **verify the key server-side** so candidates can never access or tamper with ratings, notes, or verdicts.
- **Collaborative Whiteboard**: Freehand pen, rectangles, arrows, eraser, undo, and clear — normalized coordinates sync consistently across screen sizes.
- **Safe Code Execution Architecture**:
  - **JavaScript** executes in an isolated **Blob Web Worker** with a hard 2-second timeout (prevents infinite loops and isolates DOM access).
  - **Java & Python** run safe static structural checks (delimiter balance, loop count, auxiliary data structure detection) instead of unsafe server-side `eval`.
- **SQLite Persistence (`sql.js`)**: Zero native C++ build dependencies on Windows/Linux/macOS; stores relational `rooms` and `evaluations` tables persisted to `server/data/codepair.sqlite`.
- **Curated DSA Problem Bank & Scorecard Export**: 6 built-in problems (`Easy` / `Medium` / `Hard`) with hints and starter templates in Java, Python, and JS, plus one-click `.md` scorecard export.

## Quick Start

```bash
npm install
npm run dev
```

- **Frontend (Vite):** http://localhost:5173 (proxies `/api` and `/socket.io` to backend)
- **Backend (Express + Socket.IO):** http://localhost:3001

Production build & single-port server:

```bash
npm run build
npm start
```

## Deployment

Because CodePair Studio uses **Express + Socket.IO WebSockets + SQLite**, it must be hosted on a Node/container platform (**Render**, **Railway**, **Fly.io**, or **Hugging Face Spaces Docker**) — static-only hosts like GitHub Pages or Netlify cannot run the WebSocket backend.

### Render (Blueprint — Free Tier)
1. Push this repo to GitHub (already includes [`render.yaml`](render.yaml)).
2. Go to [render.com](https://render.com) → **New → Blueprint** → connect `Dwipayan13/codepair-studio`.
3. Render automatically runs `npm ci --include=dev && npm run build` and starts `node dist-server/server/index.js`.

### Docker / Hugging Face Spaces
```bash
docker build -t codepair-studio .
docker run -p 3001:3001 codepair-studio
```

> **Note:** Free ephemeral filesystems reset SQLite data on redeploy/sleep unless you mount a persistent disk at `DATA_DIR`. Demo rooms (`DEMO42`, `SYS808`) are re-seeded automatically on startup.

## REST API Surface

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Service health check |
| `GET` | `/api/problems` | Public | Returns curated DSA problem bank |
| `GET` | `/api/rooms` | Public | Lists active & completed interview summaries |
| `POST` | `/api/rooms` | Public | Creates room & returns `interviewerKey` |
| `GET` | `/api/rooms/:id` | Optional key | Returns room state (`evaluation` only if key matches) |
| `PATCH` | `/api/rooms/:id/complete` | Interviewer key | Marks round completed & stops timer |
| `GET` | `/api/rooms/:id/report` | Interviewer key | Downloads formatted Markdown scorecard |
| `DELETE` | `/api/rooms/:id` | Public | Removes room from history |

## Project Structure

```text
├── shared/
│   ├── types.ts              # Shared REST, Socket.IO, rubric & whiteboard types
│   └── problems.ts           # Curated Java / Python / JS interview problems
├── server/
│   ├── db.ts                 # sql.js SQLite schema, persistence & demo seed
│   ├── report.ts             # Markdown scorecard generator
│   └── index.ts              # Express REST API + Socket.IO real-time server
└── src/
    ├── utils/sandboxRunner.ts # Isolated Web Worker JS runner + static checker
    ├── components/
    │   ├── HomeView.tsx      # Landing page, room creation, problem bank & history
    │   ├── InterviewRoom.tsx # Split-pane live IDE room & Socket.IO client
    │   ├── CodeEditor.tsx    # CodeMirror 6 wrapper with Java/Python/JS grammars
    │   ├── Whiteboard.tsx    # Normalized real-time collaborative canvas
    │   └── RubricPanel.tsx   # Private 5-dimension rubric, notes & export
    ├── App.tsx               # Hash routing, invite-link join gate & key storage
    └── styles.css            # Dark IDE/SaaS design system
```

## Sample Resume Bullet Points

- Built **CodePair Studio**, a full-stack real-time technical interview platform using **React, TypeScript, CodeMirror 6, Express, Socket.IO, and SQLite**, enabling synchronized coding, whiteboard sketching, and server-anchored timers across shareable room URLs.
- Implemented **server-side role-gated authorization** with cryptographic interviewer keys across REST and WebSocket events to isolate private evaluation rubrics, timestamped notes, and Markdown scorecard exports from candidate clients.
- Engineered an **isolated Web Worker JavaScript sandbox** with timeout enforcement alongside static structural checks for Java/Python to safely run candidate code without exposing the backend to remote code execution.
