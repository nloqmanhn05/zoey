# Design Document: Zoey Improvements (Laptop Demo)

## Overview

Zoey is a chat advisor for university electives. It ranks courses with a local TF-IDF engine and can ask Gemini for fuller answers. This design covers one thing: making the app run reliably on **one laptop at `http://localhost:3000`**, shown live to an audience.

The plan has four parts:

1. A tiny local Node server (`server.js`, no dependencies) serves the site and forwards chat requests to Gemini. The API key stays in `.env` and is read only by that server.
2. The app never hangs or crashes on stage. A short timeout, one retry, and a model fallback cover Gemini failures, and the offline ML path always answers.
3. Program detection and eval use one shared module, so tests match what the app does.
4. A few light UX fixes that look good in a demo.

### Out of scope (demo only)

These are deliberately **not** built:

- Public hosting, HTTPS, domains, CDN
- Auth, accounts, multiple users, scale or load work
- Rate limiting, request-size limits, abuse protection, proxy hardening
- Embeddings or vector search
- CI pipelines or merge gating
- Detailed performance or security audits

The only security rule kept is: **the browser never sees the Gemini key.**

## Architecture

```mermaid
graph TD
    B[Browser: index.html + app.js] -->|GET static files| S[server.js on localhost:3000]
    B -->|POST /api/chat| S
    S -->|reads once at start| E[.env: GEMINI_API_KEY]
    S -->|HTTPS, key in header| G[Gemini API]
    B --> ML[mlEngine.js + programDetect.js + data.js]
    B -.->|no key / offline / error| ML
```

Key points:

- `server.js` listens on `127.0.0.1` only, so nothing outside the laptop can reach it.
- The key is sent to Gemini in the `x-goog-api-key` header, never in a URL and never to the browser.
- `genAiService.js` in the browser no longer reads `.env`, `env.js`, or `localStorage` for a key. It calls `/api/chat` and nothing else.
- If `/api/chat` fails or returns `503 no key`, the app uses the local ML result.

### Chat flow (one Gemini call per message)

```mermaid
sequenceDiagram
    participant U as User
    participant A as app.js
    participant D as programDetect
    participant M as mlEngine
    participant S as server.js
    participant G as Gemini
    U->>A: message
    A->>D: detectProgram(text, history)
    D-->>A: program or null
    A->>M: recommend(program, query)
    M-->>A: local ranked courses
    A->>S: POST /api/chat (text, program, eligible electives, local hints)
    S->>G: one request (retry once on 429/5xx)
    G-->>S: JSON answer
    S-->>A: JSON answer
    A->>A: guard(answer, eligible electives)
    A-->>U: reply + courses + badge (AI or Local)
```

Program detection happens locally **before** the Gemini call, so there is no second "re-run" call. If Gemini reports a different program, the app ignores it unless the user's text clearly says so (local detector decides).

## Components and Interfaces

### 1. `server.js` (new, about 80 lines, Node built-ins only)

**Purpose**: Serve static files and proxy one chat endpoint.

```javascript
// Start: npm start  ->  node server.js
// Env:   PORT (default 3000), GEMINI_MODEL, GEMINI_FALLBACK_MODEL
//
// GET  /*          -> static file, unless the path is blocked
// POST /api/chat   -> forward body to Gemini, return JSON
// GET  /api/status -> { hasKey: boolean }   (never returns the key)
```

Rules, kept simple:

- Load `.env` once at start with a small parser (`KEY=value` lines). No `dotenv` package.
- Block (return 404) any request whose path starts with a dot, or equals `/env.js`, `/server.js`, `/package.json`, or begins with `/.kiro`, `/.git`, `/tests`. Everything else under the project folder is served, including `/node_modules/@material/`.
- Reject paths containing `..` after decoding.
- `POST /api/chat` has a 20 s upstream timeout. On 429, 5xx, or timeout it retries **once**. On 404 (unknown model) it switches to the fallback model.
- If there is no key, `/api/chat` returns `503 {"error":"no_key"}` and the app goes offline-mode.
- Print one startup line: port, whether a key was found, and the model names. Never print the key.

### 2. `genAiService.js` (trimmed)

**Purpose**: Build the prompt, call `/api/chat`, run the guard.

```javascript
const CLIENT_TIMEOUT_MS = 20000;

// Returns { intent, reply, courses, source: "ai" } or null if unavailable.
async function askAdvisor({ userText, program, programs, electives, mlHints, history, signal }) {}

// The only thing allowed to put cards on screen from AI output.
function guardCourses(recommendedCodes, eligibleElectives, mlHints) {}

// Checks /api/status once at page load. false -> skip AI entirely.
async function isAiAvailable() {}
```

Removed: `getApiKey`, `setApiKey`, `loadDotEnv`, direct calls to `generativelanguage.googleapis.com`, the second "program detected" call.

### 3. `programDetect.js` (new, shared by app and eval)

**Purpose**: One detector, used by `app.js` and `tests/evalQueries.js`.

```javascript
// Pure function. Works in browser (window.ZoeyDetect) and Node (require).
function detectProgram(text, programs, { prevAskedProgram = false } = {}) {}
// -> { program, matchedPhrase } | null
```

It holds the exact-phrase plus typo-tolerant keyword lookup that currently lives in both `app.js` and `evalQueries.js`. Both files import it, and the copy in `evalQueries.js` is deleted.

### 4. `mlEngine.js` (small addition)

Add a synonym map applied to the **query only**, so paraphrases hit tags in `data.json`.

```javascript
const SYNONYMS = {
  "face unlock": ["computer", "vision", "image"],
  "chatbot": ["nlp", "language"],
  "hacking": ["security", "penetration"],
  "app": ["mobile", "software"]
  // 10-20 entries total, edited by hand after looking at eval misses
};
function expandQuery(text) {}   // returns text + synonym tokens
```

### 5. Data tooling

- `scripts/buildData.js`: reads `data.json`, validates it, writes `data.js`.
- `data.json` stays the single source of truth. `data.js` is generated.

Validation (fail with a clear message):

- Every program has `code`, `name`.
- Every elective has `subjectCode`, `title`, `allowedProgram`, `description`, `tags[]`.
- `subjectCode` values are unique.
- Every `allowedProgram` matches a program `code`.

### 6. UI changes (`app.js`, `index.html`, `styles.css`)

| Item | Behaviour |
|---|---|
| Source badge | Each bot reply shows **AI** or **Local** |
| Status messages | "Taking too long, showing offline results" (timeout); "Offline mode" (no key or no network) |
| Typewriter skip | Click or press Esc to show the full reply |
| Clear chat / Change program | Two buttons in the header |
| Live region | New bot messages go into `aria-live="polite"` |
| Program buttons | Real `<button>` elements, focusable, Enter and Space work |

### 7. `env.js` fix

The file currently has a syntax error (the `window.ENV = {` line is commented out). Since the browser no longer needs a key, **delete `env.js` and its `<script>` tag** in `index.html`. This removes the bug and one place a key could leak. `env.js` stays in `.gitignore`.

## Data Models

```javascript
// data.json (unchanged shape)
// Program:  { code: "CS-AI", name: string, keywords: string[] }
// Elective: { subjectCode: string, title: string, allowedProgram: string,
//             description: string, tags: string[], creditHours?: number }

// Request: browser -> server.js
// { userText, program: string|null, electives: Elective[],   // already filtered to program
//   mlHints: [{subjectCode, matchPercent, matchedKeywords}], history: [{sender,text}] }

// Response: server.js -> browser (Gemini JSON, same schema as today)
// { intent: "general_knowledge"|"greeting_or_chat"|"ask_program"|"course_answer",
//   reply: string, recommendedSubjectCodes: string[], semanticHighlights: string[] }
```

`detectedProgramCode` is dropped from the schema, because the local detector owns program detection.

## Algorithmic Pseudocode

### Handle one message

```javascript
async function handleMessage(text) {
  const detected = ZoeyDetect.detectProgram(text, programs, { prevAskedProgram });
  if (detected) setProgram(detected.program.code);

  const query = expandQuery(extractInterestQuery(text, detected));
  const mlRanked = program && query ? ml.recommend(electives, program, query, 3) : [];

  if (aiAvailable) {
    try {
      const ai = await askAdvisor({ userText: text, program, programs,
        electives: eligible(program), mlHints: mlRanked, history, signal });
      if (ai) return { ...ai, source: "ai" };
    } catch (err) {
      showStatus(err.name === "AbortError" ? "timeout" : "offline");
    }
  }
  return { ...localAnswer(text, detected, mlRanked), source: "local" };
}
```

**Preconditions:** `programs` and `electives` are loaded from `data.js`.
**Postconditions:** always returns a reply. No path throws to the UI. Exactly one `/api/chat` request per message.

### Guard

```javascript
function guardCourses(codes, eligible, mlHints) {
  const byCode = new Map(eligible.map(e => [e.subjectCode.toUpperCase(), e]));
  const out = [], seen = new Set();
  for (const raw of codes || []) {
    const code = String(raw).trim().toUpperCase();
    const course = byCode.get(code);
    if (!course || seen.has(code)) continue;   // invented or cross-program: dropped
    seen.add(code);
    out.push(course);
  }
  return out;
}
```

**Loop invariant:** every item in `out` is an elective of the active program and appears once.
If the program is unknown, `eligible` is `[]`, so `out` is `[]`.

### Server call with retry and fallback

```javascript
async function callGemini(body, model, attempt = 0) {
  const res = await fetchWithTimeout(url(model), { headers: { "x-goog-api-key": KEY }, body }, 20000)
    .catch(e => ({ ok: false, status: 0, err: e }));       // network error / timeout
  if (res.ok) return res.json();
  if (res.status === 404 && model !== FALLBACK) return callGemini(body, FALLBACK, attempt);
  if ((res.status === 429 || res.status >= 500 || res.status === 0) && attempt < 1)
    return callGemini(body, model, attempt + 1);           // one retry only
  throw new Error("gemini_failed");
}
```

**Worst case wait:** 20 s timeout, plus one retry, could exceed 20 s. To keep the UI bounded, the browser aborts at `CLIENT_TIMEOUT_MS = 20000` and falls back to local, whichever happens first. For a faster stage feel, set the server timeout to 8 s per attempt, so both attempts finish inside 20 s.

## Configuration

| Setting | Where | Default |
|---|---|---|
| `GEMINI_API_KEY` | `.env` | none (offline mode) |
| `GEMINI_MODEL` | `.env` | `gemini-2.5-flash` |
| `GEMINI_FALLBACK_MODEL` | `.env` | `gemini-2.5-flash-lite` |
| `PORT` | `.env` | `3000` |

The current default `gemini-4-hydrogen` is replaced with a model name that exists today. Confirm the names in Google AI Studio during the pre-demo check, since model names change. Changing a model needs only an edit to `.env` and a server restart.

`package.json` scripts:

```json
{
  "scripts": {
    "start": "node server.js",
    "build:data": "node scripts/buildData.js",
    "test": "node --test tests/",
    "eval": "node tests/evalQueries.js"
  }
}
```

`npm test` runs `node:test` files (`mlEngine.test.js`, plus new `guard.test.js` and `data.test.js`). Node 18 or newer is needed (20 or newer recommended).

## Key handling

- The key lives only in `.env` (already in `.gitignore`).
- Only `server.js` reads it. The browser gets `{ hasKey: true|false }` and nothing more.
- The key is never put in a URL, a log line, or a response body.
- Rotation: only needed if the key was shared, pasted into chat, screenshotted, or pushed to git. Check with `git log -p -- .env env.js` to see if it was ever committed. If it was, create a new key and replace it in `.env`.

## Correctness Properties

**Property 1: Guard**

For any AI output, every course shown belongs to the active program, exists in `data.json`, and appears once. With no active program, no course is shown.

**Property 2: Detector agreement**

For every case in `test-queries.json`, `tests/evalQueries.js` and `app.js` get the same result, because both call `programDetect.js`.

**Property 3: Offline fallback**

With no key, no network, a server error, or a timeout, every message still gets a reply from the local path, and the badge says **Local**.

**Property 4: Key safety**

No file the server serves contains the key, and `GET /.env` and `GET /env.js` return 404.

**Property 5: Data sync**

`data.js` equals the output of `scripts/buildData.js` run on the current `data.json`. `npm test` checks this.

**Property 6: One call**

A single user message causes at most one `/api/chat` request from the browser.

## Error Handling

| Situation | What the user sees | What happens |
|---|---|---|
| No key in `.env` | "Offline mode" badge | Local ML only |
| No internet | "Offline mode" status | Server returns error, local ML answers |
| Gemini 429 or 5xx | Nothing unusual if retry works | One retry, then local ML |
| Model name 404 | Nothing unusual | Switch to fallback model |
| Over 20 s | "Taking too long, showing offline results" | Browser aborts, local ML answers |
| AI invents a course code | Course not shown | Guard drops it |
| Bad `data.json` | `npm run build:data` fails with a message | Fix the file before the demo |

## Testing Strategy

Kept small, all with Node built-ins (`node:test`, `node:assert`):

- **Unit:** `guardCourses` (cross-program, invented, duplicate, empty program), `detectProgram` (exact, typo, none), `expandQuery`.
- **Data:** validation rules and `data.js` in sync.
- **Eval (`npm run eval`):** existing cases plus a few new ones:
  - 3 paraphrased queries (e.g. "face unlock on my phone")
  - 2 off-topic queries (e.g. "what's the weather") that must return no course
  - 2 cross-program queries (e.g. a CS-SEC student asks for a CS-AI topic) that must not return another program's course
- **Server (manual):** `curl http://localhost:3000/.env` returns 404.

No property-testing library, no CI, no coverage targets.

## Demo Readiness

### Pre-demo checklist (do the day before and 10 minutes before)

- [ ] `node --version` shows 18 or newer
- [ ] `.env` has `GEMINI_API_KEY`, and model names are valid in AI Studio
- [ ] `npm start` prints the port and "key: found"
- [ ] Open `http://localhost:3000` and see the AI badge on a reply
- [ ] `curl http://localhost:3000/.env` returns 404
- [ ] `npm test` passes and `npm run eval` shows no regressions
- [ ] **Offline check:** turn off Wi-Fi, ask a question, confirm a **Local** reply within a few seconds
- [ ] **No-key check:** rename the key line in `.env`, restart, confirm offline mode, then restore it
- [ ] Browser zoom and window size look right on the projector
- [ ] Laptop is plugged in, notifications are off, clear chat before starting

### Queries that work well

- "I study AI, what electives suit me?" (program detection plus list)
- "I like computer vision" (clear match)
- "Something about face unlock on phones" (synonym path)
- "What are AI agents?" (general knowledge, no cards)
- "I'm in CS-SEC, can I take deep learning?" (shows the program restriction)
- "Thanks!" (small talk)

Run every one of these during the checklist, in both online and offline mode, and drop any that look weak.

### If Wi-Fi fails on stage

1. Do nothing different. The app falls back to Local mode on its own, and the badge shows it.
2. Say it is the offline mode, and continue with the same sample queries. Ranking is the same engine and cards come from the same data.
3. If the server itself stops, restart with `npm start` in the project folder. As a last resort, open `index.html` directly. The app still works in Local mode (no `/api/status`, so AI is skipped).
4. Keep a short screen recording of a good run as a final backup.

## Dependencies

- Node 18+ (built-ins only: `http`, `fs`, `path`, `node:test`)
- `@material/web` (already installed, used by the UI)
- Gemini API reachable from the laptop (optional; the app works without it)

No new npm packages are added.
