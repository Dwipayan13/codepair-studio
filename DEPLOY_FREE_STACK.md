# CodePair Studio — Free ($0/Month) Deployment & Services Guide

All core features run completely free on Render with zero paid subscriptions. Optional external services plug in purely via environment variables (never hardcoded or committed).

---

## 1. Already Live ($0/month)

| Service | Purpose | Env Vars |
| --- | --- | --- |
| **Render Free Web Service** | Hosts React frontend + Express API + Socket.IO signaling + SQLite (`sql.js`) | `PORT`, `NODE_ENV=production`, `DATA_DIR=/tmp/data` |
| **Google AI Studio (Gemini Free Tier)** | AI Code Review, AI Mock Interviewer, Resume Extraction, STAR Communication Coach | `AI_PROVIDER=gemini`, `AI_API_KEY=<your-key>`, `AI_MODEL=gemini-flash-lite-latest` |
| **Google Public STUN** | Peer-to-peer WebRTC video/audio/screen sharing | `stun:stun.l.google.com:19302` (built-in default) |
| **In-Browser SQLite WASM (`sql.js`)** | Real SQL Practice Lab (`#/sql`, 8 challenges) | None (served from `/sql-wasm.wasm`) |
| **In-Browser Blob Web Worker** | Isolated JavaScript runner (55 problems / 210 automated tests) | None |
| **In-Browser Python 3 WASM (Pyodide)** | Real CPython 3 runner & automated test grading (55 problems, unlimited runs) | None (lazy-loaded from jsDelivr CDN on first run) |

---

## 2. Optional Free Upgrades

### A. Remote Multi-Language Execution (Java, C, C++, Go, Rust)
> **Note (2026+):** RapidAPI Judge0 CE removed its \$0/month tier (Basic is pay-per-use), public `ce.judge0.com` is unreliable (`502`), and public `emkc.org` Piston is whitelist-only. JavaScript and Python 3 already run **100% live and free in-browser** with zero API keys.

If you want compiled languages (Java, C, C++, Go, Rust) remotely:
- **Option 1 (No card, free quota):** Use **JDoodle API** (~20 free runs/day) — set:
  - `EXECUTION_PROVIDER=jdoodle`
  - `EXECUTION_API_KEY=<clientId>:<clientSecret>` (leave `EXECUTION_API_URL` blank or use `https://api.jdoodle.com/v1/execute`)
  - Or **OnlineCompiler.io** (free monthly developer quota).
- **Option 2 (Unlimited free, self-hosted):** Run open-source **Piston** or **Judge0 CE** in Docker on your own machine/free VM and point Render at:
  - `EXECUTION_PROVIDER=piston` (or `judge0`)
  - `EXECUTION_API_URL=<your-hosted-url>`
  - `EXECUTION_API_KEY=<optional-key>`
- Verify at `GET /api/execute/status` → `"configured": true`.

### B. Reliable Video Calling on Strict Campus/Corporate Wi-Fi (Metered.ca Free TURN)
1. Sign up for the free tier on Metered.ca (OpenRelay / TURN).
2. Add on Render:
   - `TURN_URL=turn:a.relay.metered.ca:80`
   - `TURN_USERNAME=<turn-username>`
   - `TURN_CREDENTIAL=<turn-credential>`
3. Verify at `GET /api/rtc/config` → `"turnConfigured": true`.

### C. Permanent Database Persistence (Neon Free PostgreSQL)
> Render's free tier uses an ephemeral disk — SQLite resets when the container restarts or redeploys (`DEMO42` and `SYS808` re-seed automatically).
1. Create a free project on [neon.tech](https://neon.tech) and copy the pooled `DATABASE_URL`.
2. Add `DATABASE_URL` in Render Environment Variables when migrating `server/db.ts` from `sql.js` to PostgreSQL (remember to export any local SQLite rooms/users before switching).

---

## 3. Production Security Checklist

- Never commit `.env` or paste API keys into frontend code or public chat.
- Set a strong random `SESSION_SECRET` on Render.
- Use optional **Room Passwords** (`scrypt` salted hashes) and **Invite Expiry** links (`24h` / `72h` / `7 days`) for real candidate interviews.
- Keep `GET /api/health` monitored for uptime checks (free on UptimeRobot / Better Stack).
