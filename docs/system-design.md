# Zoey Elective Advisor — System Design

## Table of Contents

1. [Overview](#1-overview)
2. [Architecture](#2-architecture)
3. [Chat Request Flow](#3-chat-request-flow)
4. [Hybrid Response Decision Flow](#4-hybrid-response-decision-flow)
5. [Gemini RAG Flow](#5-gemini-rag-flow)
6. [Recommendation Pipeline](#6-recommendation-pipeline)
7. [Data Model](#7-data-model)
8. [State Management](#8-state-management)
9. [Deployment](#9-deployment)
10. [Security](#10-security)
11. [Roadmap](#11-roadmap)

## 1. Overview

Zoey is a browser-only single-page application (SPA) that helps a student find university electives eligible for their degree program. It runs entirely client-side: there is no application server. The as-is system is implemented by:

- `index.html` — DOM structure, templates, and popovers for the shell, sidebar, composer, and views.
- `styles.css` — visual styling and theming for the SPA.
- `app.js` — UI rendering, session/view state, program detection (`KeywordTrie`, `editDistance`), small-talk handling, and response orchestration (`getBotResponse`, `resolveHybridBotResponse`).
- `mlEngine.js` — the `ElectiveMLEngine` class implementing TF-IDF vectorization and cosine-similarity ranking for elective recommendation.
- `chatStore.js` — the `ZoeyChatStore` module: saved-chat index, open/delete, search filter, and the JSON export used by the PDF download (needs `node_modules/jspdf`, loaded by `index.html`).
- `genAiService.js` — the `ZoeyGenAI` module that calls the Gemini API for retrieval-augmented generation (RAG), including prompt construction (`buildPayload`), the call wrapper (`callGemini`), and the hallucination guard (`verifyAndHydrateCourses`).
- `data.js` — a browser-global mirror of the catalog (`window.ELECTIVE_DB`) used when the app is opened via `file://` (no HTTP fetch available).
- `data.json` — the same catalog served over HTTP via `fetch("./data.json")` when the app runs under `http:`/`https:`.
- `env.js` — a local file intended to define `window.ENV.GEMINI_API_KEY` as a fallback API key source.

**Scope:** this document describes the as-is behavior of the files above, as found in source, plus a short roadmap (Section 11) describing planned — not yet implemented — changes. Everything outside Section 11 describes only what the current code does.

**Discrepancy note (Requirement 10.4):** `env.js` is not valid JavaScript as written — it opens with the assignment commented out (`//window.ENV = {`) but the following line (`GEMINI_API_KEY: ""`) and the closing `};` are not commented, so the file does not actually assign `window.ENV`. In practice this means `root?.ENV?.GEMINI_API_KEY` in `genAiService.js` resolves to `undefined` via this path unless the file is hand-fixed; this is noted here because it affects the API-key resolution order described in Section 10.

## 2. Architecture

The architecture diagram shows every Zoey component executing inside the browser. The only external system is the Gemini API, called over HTTPS from `genAiService.js`.

```mermaid
flowchart TB
    subgraph Browser["Browser (client-only)"]
        HTML["index.html<br/>DOM shell & templates"]
        CSS["styles.css<br/>styling"]
        APP["App_Module<br/>app.js"]
        ML["ML_Engine<br/>mlEngine.js"]
        GENAI["GenAI_Service<br/>genAiService.js"]
        DATAJS["data.js<br/>window.ELECTIVE_DB"]
        DATAJSON["data.json<br/>fetched catalog"]
        ENVJS["env.js<br/>window.ENV.GEMINI_API_KEY"]
        LS[("localStorage")]
    end
    GEMINI(["Gemini API<br/>(external, HTTPS)"])

    HTML --> APP
    APP -->|"detectProgram, recommend()"| ML
    APP -->|"resolveHybridBotResponse()"| GENAI
    APP -->|"loadKnowledgeBase()"| DATAJSON
    APP -->|"loadKnowledgeBase() fallback"| DATAJS
    APP <-->|"session, history, program, prefs"| LS
    GENAI -->|"getApiKey() fallback"| ENVJS
    GENAI -->|"getApiKey()"| LS
    GENAI -->|"HTTPS POST generateContent"| GEMINI
```

Mapping of nodes to source files: `App_Module` → `app.js`; `ML_Engine` → `mlEngine.js`; `GenAI_Service` → `genAiService.js`; catalog data → `data.js` (file:// mirror) and `data.json` (HTTP fetch); `localStorage` is a browser API, not a project file; `Gemini` is the only node outside the browser boundary.

## 3. Chat Request Flow

This flowchart traces one user message from submission to persisted, rendered response, implemented primarily in `handleSubmitPrompt` and `typewriteBotMessage` in `app.js`.

```mermaid
flowchart TD
    A["User submits text<br/>(chatForm submit / Enter key)"] --> B["handleSubmitPrompt(text)"]
    B --> C["Push user message to messages[]<br/>saveSessionHistory(sessionId, messages)"]
    C --> D["render() — switch to chat view, show Thinking..."]
    D --> E{"kbLoaded?"}
    E -- no --> F["await kbReadyPromise"]
    E -- yes --> G["resolveHybridBotResponse(text)"]
    F --> G
    G --> H["Hybrid Response Decision Flow (Section 4)"]
    H --> I["typewriteBotMessage(fullMsg)"]
    I --> J["Typewriter interval renders text incrementally"]
    J --> K["On completion: push bot message to messages[]<br/>saveSessionHistory(sessionId, messages)"]
    K --> L["renderMessages() / updateSendButtonState()"]
```

## 4. Hybrid Response Decision Flow

`resolveHybridBotResponse` in `app.js` and `getBotResponse` (its offline fallback) implement a fixed decision order: program guardrail, small talk, ML recommendation, Gemini, fallback.

```mermaid
flowchart TD
    Start(["User message"]) --> Program{"studentProgram known?"}
    Program -- "no" --> Guardrail["Program Guardrail:<br/>ask which degree program<br/>(app.js: getBotResponse)"]
    Program -- "yes" --> SmallTalk{"detectSmallTalk(text)<br/>greeting / thanks?"}
    SmallTalk -- "yes" --> SmallTalkResp["Small-Talk Intent response<br/>(app.js: detectSmallTalk)"]
    SmallTalk -- "no" --> HasKey{"ZoeyGenAI.hasApiKey()?"}
    HasKey -- "no" --> MLOnly["Offline TF-IDF recommendation or<br/>eligible catalog listing<br/>(app.js: getBotResponse, mlEngine.js: recommend)"]
    HasKey -- "yes" --> Gemini["Gemini RAG request<br/>(genAiService.js: askAdvisor)"]
    Gemini --> GeminiOK{"Request succeeded<br/>and returned a result?"}
    GeminiOK -- "yes" --> GeminiResp["Gemini-produced reply<br/>(general_knowledge / greeting_or_chat /<br/>ask_program / course_answer)"]
    GeminiOK -- "no (error or null)" --> Fallback["Fallback: offline getBotResponse(text)<br/>(app.js, catch block in resolveHybridBotResponse)"]
```

Routing conditions and implementing files:

- **Program guardrail → next step**: routes to the next step once `studentProgram` is non-null (set by `detectProgram` matching a program keyword, or by the user selecting a quick-reply program pill). Implemented in `app.js`.
- **Small talk → next step**: `detectSmallTalk` returns `"greeting"` or `"thanks"` for an exact match against fixed phrase sets; any other text falls through. Implemented in `app.js`.
- **ML/Gemini branch**: `resolveHybridBotResponse` always computes `mlRanked` first (`mlEngine.js: recommend`), then checks `ZoeyGenAI.hasApiKey()`. If no key is present, the offline `getBotResponse` path is used directly (`app.js`).
- **Gemini → fallback**: the fallback response is produced when `ZoeyGenAI.askAdvisor` throws (network error, non-OK HTTP status, malformed JSON) or returns a falsy result (no API key at call time). The `catch` block in `resolveHybridBotResponse` calls `getBotResponse(userText, detected, mlRanked)` and shows a toast, "Gemini API unavailable — used offline ML fallback" (`app.js`).
- **Response type → file**: program guardrail and small talk → `app.js`; offline ML ranking → `mlEngine.js` (via `app.js`); Gemini-grounded responses and hallucination filtering → `genAiService.js`.

## 5. Gemini RAG Flow

This sequence diagram shows how a course-related question is grounded against the catalog, sent to Gemini, and verified before rendering.

```mermaid
sequenceDiagram
    participant App as App_Module (app.js)
    participant GenAI as GenAI_Service (genAiService.js)
    participant Catalog as Catalog Data (data.json / data.js)
    participant Gemini as Gemini API
    participant Guard as Hallucination_Guard (verifyAndHydrateCourses)

    App->>GenAI: askAdvisor({userText, studentProgram, programsData, allElectives, mlScoredCourses, recentMessages})
    GenAI->>Catalog: filter allElectives by allowedProgram === studentProgram
    Catalog-->>GenAI: eligibleElectives
    GenAI->>GenAI: buildPayload() — embed eligibleElectives + LOCAL_TFIDF_HINTS into systemInstruction
    GenAI->>Gemini: POST generateContent (model gemini-4-hydrogen, JSON schema response)
    alt success
        Gemini-->>GenAI: JSON {intent, reply, recommendedSubjectCodes, semanticHighlights, detectedProgramCode}
        GenAI->>Guard: verifyAndHydrateCourses(recommendedSubjectCodes, eligibleElectives, mlScoredCourses, semanticHighlights)
        Guard-->>GenAI: verified course objects (unknown codes dropped)
        GenAI-->>App: {detectedProgram, intent, reply, courses, quickReplies}
    else HTTP error / timeout / malformed JSON
        Gemini--xGenAI: exception
        GenAI--xApp: throws
        App->>App: catch → getBotResponse(text) offline fallback, show toast
    end
```

Catalog context is added to the prompt before the Gemini request: `buildPayload` serializes `DEGREE_PROGRAMS`, `ACTIVE_STUDENT_PROGRAM`, `ELIGIBLE_ELECTIVES` (pre-filtered to the student's program only), and `LOCAL_TFIDF_HINTS` into the `systemInstruction` text before `callGemini` issues the HTTPS request.

`verifyAndHydrateCourses` processes the response before rendering: it only runs when `resolvedProgram` is set and `parsed.intent === "course_answer"`. For each `subjectCode` Gemini names, it is uppercased and looked up in a `Map` built from `eligibleElectives` only. A code not present in that map is silently dropped ("Strips any hallucinated or cross-program code" — `genAiService.js`); it never reaches the UI. Verified entries are hydrated with the full catalog record plus `matchPercent` from the TF-IDF hints (if any) or `semanticMatch: true` otherwise.

If the Gemini request fails (thrown error from `callGemini`, e.g. non-OK HTTP status, abort after the 45-second timeout, or JSON parse failure) or no API key is available (`ZoeyGenAI.hasApiKey()` is false, or `askAdvisor` returns `null` when `getApiKey()` is empty), `resolveHybridBotResponse` falls back to the offline `getBotResponse(userText, detected, mlRanked)` path and, on a caught error, shows the toast "Gemini API unavailable — used offline ML fallback".

## 6. Recommendation Pipeline

The TF-IDF recommendation pipeline is implemented by `ElectiveMLEngine` in `mlEngine.js`, invoked as `mlEngine.recommend(electivesData, studentProgram, interestQuery, 3)`.

```mermaid
flowchart LR
    T["Tokenization<br/>tokenize(): lowercase, strip non [a-z0-9-], split on whitespace,<br/>drop stop words & length ≤1"] --> ST["Light Stemming<br/>stem(): hacked/hackers/hacking → hack<br/>(same rule for courses and query)"]
    ST --> W["Field Weighting<br/>buildWeightedTokens():<br/>tags ×3, title ×2, description ×1"]
    W --> V["TF-IDF Vector Construction<br/>fit(): smoothed IDF = ln((N+1)/(df+1)) + 1<br/>per-course vector via computeTfIdfVector()"]
    V --> Q["Query Vectorization<br/>buildQueryTokens(): stem + synonym expansion<br/>→ computeTfIdfVector()"]
    Q --> S["Cosine Similarity Scoring<br/>cosineSimilarity(queryVector, courseVector)"]
    S --> F["Threshold Filtering<br/>keep only score > 0.05"]
    F --> K["Top-K Selection<br/>sort descending by score, slice(0, topK=3)"]
```

Field weights, as found in `buildWeightedTokens`: **tags 3x, title 2x, description 1x** (tag tokens repeated 3 times, title tokens repeated 2 times, description tokens once, before building the TF-IDF vector).

Threshold and K, as found in `recommend`: a candidate elective is kept only when `score > 0.05` (strictly greater than, not greater-or-equal); the result list is sorted descending and sliced to **top K = 3** (the default parameter value, also the literal value passed at both call sites in `app.js`).

**Discrepancy note (Requirement 10.4):** the requirements document states the threshold as "0.05"; the source (`mlEngine.js`, `recommend`) applies `score > 0.05`, a strict inequality, so a score of exactly `0.05` is excluded. This design document uses the source's strict-inequality behavior.

Program detection (`detectProgram` in `app.js`) runs before the TF-IDF pipeline and is a separate mechanism:
1. Candidate 1-, 2-, and 3-word phrases are extracted from the message (`rawWords` + sliding window).
2. **Exact lookup**: each candidate is looked up in the `KeywordTrie` (`programTrie`), built from each program's `code` and `keywords` from `data.json`/`data.js`. An exact trie hit returns immediately with `viaTypo: false`.
3. **Edit-distance (typo-tolerant) lookup**: only runs if no exact trie hit was found. For every candidate phrase and every known program keyword, `editDistance` (classic Levenshtein DP) is computed; a match is accepted only if the distance is within `maxAllowedTypos(length)` for *both* the candidate and the keyword length (0 typos for length ≤3, 1 for length ≤6, 2 otherwise), and the closest match (`dist` ascending) across all candidates/keywords wins.

**Everyday-language handling (`mlEngine.js`):**
- **Stemming**: `stem()` strips plural and common endings (`-ies`, `-es`, `-s`, `-ing`, `-ed`, `-er`, `-tion`, `-ment`, trailing `e`), so "hacked", "hackers" and "hacking" all become "hack". It is applied to course text and to the query. `tokenize()` still returns raw words; `stemTokens()` stems them.
- **Synonyms**: a small map (about 60 entries, `this.synonyms`) adds course vocabulary to the **query only**. For example "steal" adds "theft", "hack", "crime", and "website" adds "web", "frontend".
- **Stop words**: filler such as "something", "stuff", "maybe", "good", "interested" and "make" is dropped so it cannot match random tags.
- **Interest query**: `extractInterestQuery` in `app.js` removes only the program code, the matched phrase and the program name words. It no longer removes every program keyword, which used to delete useful words like "website".
- **Program switching guard**: once a program is set, `detectProgram` only accepts a different program if the student sends its code or states it ("I am...", "switch", "my degree"). This stops lay words like "websites" from silently changing the program.

If no elective scores above the 0.05 cosine threshold, `recommend` returns an empty array. `app.js`'s `getBotResponse` then asks a follow-up question instead of listing the catalog: "I couldn't quite place that one. Which of these sounds most like you?" with `method: "Follow-up Question (<program>)"`. The quick replies are five plain-language options for the program (`FOLLOW_UP_OPTIONS`) plus "Show me all my electives". When the student picks an option, `extractInterestQuery` swaps the label for a preset query that is full of matching tags, and the normal ranking runs. "Show me all my electives" produces an empty interest query, which lists the full eligible catalog.

Accuracy check: `node tests/evalQueries.js` runs 90 plain-language queries in `tests/test-queries.json` through the engine and prints top-1 and top-3 hit rates. Results are in `tests/BASELINE.md`.

## 7. Data Model

```mermaid
erDiagram
    PROGRAM {
        string code PK
        string name
        string[] keywords
    }
    ELECTIVE {
        string subjectCode PK
        string title
        string allowedProgram FK
        int credits
        string description
        string[] tags
    }
    SESSION {
        string sessionId PK
        string studentProgram
    }
    MESSAGE {
        string text
        string sender
        string method
        string timestamp
        json courses
        json quickReplies
    }
    PROGRAM ||--o{ ELECTIVE : "allowedProgram"
    SESSION ||--o{ MESSAGE : "chat_history_<id>"
    SESSION }o--|| PROGRAM : "student_program_<id>"
```

`programs` (3 records, each with 100+ keywords, none shared between programs, each at most 3 words) and `electives` (15 records: CS-AI=5, CS-SEC=5, SE=5, each with 60 to 80 tags and a 2 to 3 sentence description) are static catalog data, identical between `data.js` (`window.ELECTIVE_DB`, used for `file://`) and `data.json` (fetched over `http(s)://`); `app.js`'s `loadKnowledgeBase` tries the HTTP fetch of `data.json` first and falls back to `window.ELECTIVE_DB` from `data.js` on fetch failure or non-HTTP protocol.

`SESSION` and `MESSAGE` are **client-persisted only** — they exist solely in `localStorage`, never in `data.js`/`data.json`:

| Storage key | Shape | Written by |
|---|---|---|
| `demo_session_id` | UUID string (`crypto.randomUUID()`) | `getOrCreateSessionId` |
| `chat_history_<id>` | JSON array of message objects (`{text, sender, method, timestamp, courses, quickReplies}`) | `saveSessionHistory` |
| `zoey_chat_index_v1` | JSON array of saved chats `{id, title, program, createdAt, updatedAt, messageCount}`; a chat is listed once it has a user message | `ZoeyChatStore.upsertFromMessages` (`chatStore.js`) |
| `student_program_<id>` | program code string (e.g. `"CS-AI"`) or key removed | `saveStudentProgram` |
| `zoey-color-scheme` | `"light"` \| `"dark"` | `applyThemeOverride` |
| `zoey-ui-prefs-v1` | JSON `{selectedModel, sidebarCollapsed}` | `savePrefs` |
| `zoey_gemini_api_key` | Gemini API key string | `ZoeyGenAI.setApiKey` |

## 8. State Management

```mermaid
stateDiagram-v2
    [*] --> NewSession: no demo_session_id in localStorage
    NewSession --> HistoryRestored: existing chat_history_<id> found and non-empty
    NewSession --> ProgramUnknown: no history, studentProgram is null
    HistoryRestored --> ProgramUnknown: loaded studentProgram is null
    HistoryRestored --> ProgramSet: loaded studentProgram is non-null
    ProgramUnknown --> ProgramSet: detectProgram() match OR quick-reply program pill selected
    ProgramSet --> ProgramSet: program switch detected (new program keyword/Gemini detectedProgramCode)
    ProgramSet --> [*]: resetSessionToNewChat() keeps the chat saved, returns to NewSession
    ProgramUnknown --> [*]: resetSessionToNewChat()
```

On load, `getOrCreateSessionId` either reuses `demo_session_id` or creates one; `loadSessionHistory`/`loadStudentProgram` then read `chat_history_<id>`/`student_program_<id>` for that session, which is how "history restored" and "program set" states are reached without any new user input. `resetSessionToNewChat` (triggered by the "New" button and the brand logo) generates a fresh `demo_session_id` and resets in-memory `messages`/`studentProgram` to empty/null. The previous chat is **not** deleted: it stays in `zoey_chat_index_v1` and is listed in the sidebar "Recents". The sidebar highlights exactly one nav item, the one for the page being displayed: "New" on the new-chat screen, "Chats" on an open conversation (sending a first message or clicking a Recents chat switches to it automatically), and "Programs" on the programs page. Only a session that never received a user message is cleaned up.

**Saved chats (`chatStore.js`, `window.ZoeyChatStore`):**
- **Open**: `openChat(id)` stops any in-flight reply, points `demo_session_id` at that chat, and loads its `chat_history_<id>` and `student_program_<id>`.
- **Delete**: each Recents row has a delete button (with a confirm prompt). `deleteChat(id)` removes the chat's two keys and its index entry. There is no "delete all" action.
- **Migration**: on load, an existing `chat_history_<id>` that is not in the index is added to it.
- **Export**: "Export PDF" (chat header) downloads `zoey-chat-<title-slug>-<YYYYMMDD>.pdf` using jsPDF (`node_modules/jspdf`). The PDF text is the conversation as pretty-printed JSON in Courier, wrapped to the page width. Characters above U+00FF are written as `\uXXXX` escapes because the built-in Courier font is Latin-1 only.

Export JSON shape (`schemaVersion` 1):

```json
{
  "schemaVersion": 1,
  "exportedAt": "ISO date",
  "conversation": {
    "id": "...", "title": "...", "studentProgram": "CS-SEC",
    "createdAt": "...", "updatedAt": "...",
    "messages": [
      { "role": "user", "text": "...", "timestamp": "..." },
      { "role": "assistant", "text": "...", "method": "...", "timestamp": "...",
        "courses": [], "quickReplies": [] }
    ]
  }
}
```

The stored `sender` field (`user` / `bot`) is exported as `role` (`user` / `assistant`). `method`, `courses` and `quickReplies` appear only when present.

## 9. Deployment

The Zoey_App is deployed as a static site: `index.html`, `styles.css`, `app.js`, `mlEngine.js`, `genAiService.js`, `data.js`, `data.json`, and `env.js` are served as plain static files (or opened directly via `file://`) with **no server-side component**. `app.js`'s `loadKnowledgeBase` branches on `window.location.protocol`: under `http:`/`https:` it fetches `./data.json`; otherwise (`file://`) it reads `window.ELECTIVE_DB` from the globally loaded `data.js`. No build step, backend process, or database is required to run the application.

## 10. Security

The Gemini API key is held entirely client-side. `ZoeyGenAI.getApiKey()` in `genAiService.js` resolves the key in this order:
1. `localStorage.getItem("zoey_gemini_api_key")` — set via the UI's "Save" button (`ZoeyGenAI.setApiKey`).
2. `window.ENV.GEMINI_API_KEY` from `env.js` (see the Section 1 discrepancy note: as currently written, `env.js` does not actually set `window.ENV`, so this path yields nothing until the file is fixed).
3. A key parsed out of `.env` (fetched as a plain static text file via `fetch("./.env")`, scanning for a `GEMINI_API_KEY=` line) — only reachable under `http:`/`https:`.

**Exposure risk:** because the key is read and used entirely in client-side JavaScript, any user with browser DevTools access (or network inspection of the outbound HTTPS request to `generativelanguage.googleapis.com`) can read the key in plaintext from `localStorage`, from the fetched `.env` response body, or from the request URL's `?key=` query parameter. The `chat_history_<id>` and `student_program_<id>` localStorage entries are similarly readable by any script or extension with page access, and persist until the user deletes that chat or clears site data.

**Mitigations:**
- Restrict the Gemini API key in Google AI Studio / Google Cloud Console to specific HTTP referrers and/or API scopes, limiting blast radius if the key leaks.
- Introduce a backend proxy (see Roadmap, Section 11) so the raw key is never sent to or stored in the browser.
- Avoid committing `.env` or `env.js` with a real key to version control (the repository's `.gitignore` already excludes `.env` and `env.js`).
- Treat `localStorage` contents as non-sensitive-only; do not store anything beyond session/program/preferences there.

**Hallucination_Guard as an integrity control:** `verifyAndHydrateCourses` (Section 5) acts as a security/integrity boundary on Gemini's output — it discards any `subjectCode` not present in the student's own `eligibleElectives` set, preventing both hallucinated course codes and cross-program data leakage from reaching the rendered response, regardless of what Gemini returns.

## 11. Roadmap

The items below are **planned, not yet implemented**; everything in Sections 1–10 describes current, as-is behavior only.

```mermaid
flowchart LR
    Browser["Browser<br/>(Zoey_App, as today)"] -->|"HTTPS request<br/>(no API key attached)"| Proxy["Backend Proxy<br/>(planned)"]
    Proxy -->|"reads key at runtime"| Secrets[("Secret Store<br/>(planned)")]
    Proxy -->|"HTTPS, server-to-server<br/>with API key"| Gemini(["Gemini API"])
```

1. **Backend proxy** — introduce a minimal backend service that holds the Gemini API key server-side and forwards `askAdvisor`-equivalent requests from the browser, so the key is never sent to or stored in client code. Rationale: eliminates the client-side key exposure described in Section 10.
2. **Secret store integration** — the proxy reads the Gemini API key from a secret manager (e.g. environment-injected secret, vault) at startup rather than from a committed file. Rationale: removes reliance on `.env`/`env.js` as the key source.
3. **Server-side rate limiting** — the proxy enforces per-session request limits before calling Gemini. Rationale: protects the shared API key from abuse now that it is centralized.
4. **Fix `env.js` syntax** — correct the commented-out `window.ENV = {` assignment so the local fallback key path documented in Section 10 works as intended until the proxy ships. Rationale: closes the discrepancy noted in Section 1.
5. **Session storage migration** — move `chat_history_<id>` and `student_program_<id>` from `localStorage` to the backend proxy's session store. Rationale: reduces client-side persistence of potentially sensitive chat content.
