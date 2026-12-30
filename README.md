# CodePair Studio — Real-Time Mock Interview Room

**Live Demo:** https://codepair-studio.onrender.com

A full-stack collaborative technical interview platform built with **React + TypeScript + CodeMirror 6**, **Express + Socket.IO**, and **SQLite (`sql.js` WebAssembly)**.

Create a shareable interview room in one click, collaborate live on code, a shared whiteboard, and room chat, run automated JavaScript test cases inside an isolated Web Worker, track time with a server-synced countdown timer, and score candidates inside a **server-gated private evaluation rubric** that exports clean Markdown scorecards.

## Key Features

- **Per-Candidate Isolated Workspaces (`candidate_sessions`)**:
  - When multiple candidates join the same room, **each candidate gets their own private code editor, whiteboard, test output, and evaluation rubric** (isolated via Socket.IO `ws:<roomId>:<candidateId>` channels and SQLite `candidate_sessions`).
  - Interviewers switch between live candidates using the **Candidate Switcher** bar (`name · online dot · X/Y tests passed`) and export per-candidate Markdown scorecards.
- **20-Problem Curated DSA Bank (with Search & Difficulty Filter)**: Covers Arrays/Hash Maps, Sliding Window, Two Pointers, Stack, Binary Search, Intervals, Greedy, Dynamic Programming, Graphs, Heaps, and System Design (`LRU Cache`) — every problem includes JS/Java/Python starter code, private reference solutions, and automated JS test suites.
- **Automated Test-Case Grading (Web Worker Sandbox)**:
  - **JavaScript** executes inside an isolated **Blob Web Worker** with a 2-second timeout and grades structured test suites per problem with **`PASS` / `FAIL` cards**, expected vs. actual diffs, and per-case timing (`ms`).
  - **Java & Python** run safe static structural checks instead of unsafe server-side `eval`.
- **True Server-Enforced Role Permissions**:
  - Generating a room returns a cryptographic `interviewerKey`.
  - Both REST (`GET /api/rooms/:id`, `GET /api/rooms/:id/report`, `PATCH /api/rooms/:id/complete`) and Socket.IO (`problem:change`, `timer:update`, `whiteboard:clear`, `evaluation:update`) **verify the key server-side** so candidates cannot hijack controls or access the private rubric.
  - Built-in **Preview** button opens a real Candidate tab (`?as=candidate`) in the same browser.
- **Read-Only Showcase Scorecards (`DEMO42`, `SYS808`)**: Completed demo rounds display their full 5-star rubric, verdict, notes, chat log, and final code so visitors can inspect finished evaluations immediately.
- **Live Room Chat & Custom Prompts**: Persisted in SQLite with unread message badges, plus interviewer-editable follow-up prompts synced live.
- **Collaborative Whiteboard**: Freehand pen, rectangles, arrows, eraser, undo, and interviewer-only clear — normalized coordinates sync consistently across screen sizes.
- **SQLite Persistence (`sql.js`)**: Zero native C++ build dependencies; stores relational `rooms` and `evaluations` tables persisted to `DATA_DIR/codepair.sqlite`.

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
