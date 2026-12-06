# Zoey Elective Advisor

Zoey is a chat assistant that helps a university student find electives they can take for their degree program. It runs entirely in the browser. There is no application server and no database.

A student describes what they like ("I want to build chatbots", "I'm into hacking"). Zoey works out the student's program, ranks only the electives that program allows, and answers in chat with course cards.

## Features

- **Program-aware recommendations.** Programs are `CS-AI`, `CS-SEC` and `SE`. Only electives allowed for the student's program are ever shown.
- **Typo-tolerant program detection.** A keyword trie plus edit distance finds the program from everyday wording.
- **TF-IDF ranking.** Offline ranking with stemming, synonyms and field weights (tags x3, title x2, description x1). It always runs and needs no network.
- **Gemini answers (optional).** With an API key, Gemini writes the reply from the eligible catalog. A hallucination guard removes any course code that is not an eligible elective.
- **Offline fallback.** With no key, or if Gemini fails, the ML ranking answers directly.
- **Small-talk cache.** Greetings, thanks and "who are you" are answered instantly without calling Gemini.
- **Saved chats.** Chats are kept in `localStorage`. Starting a new chat does not delete the old one. You can reopen and delete chats one at a time from the sidebar **Recents** list.
- **PDF export.** "Export PDF" downloads the conversation as pretty-printed JSON text in a PDF.

## Quick start

Requirements: Node.js and npm.

```bash
npm install
```

Then serve the folder over HTTP with any static server, for example the VS Code Live Server extension, or:

```bash
npx serve .
```

Open the address it prints. The app also works when `index.html` is opened directly (`file://`); in that case the catalog is read from `data/data.js` instead of fetched from `data/data.json`.

### Gemini API key (optional)

Without a key, Zoey uses the offline ML ranking. To turn on Gemini, use one of these:

1. Paste the key into the Gemini key field in the app and click **Save**. It is stored in `localStorage`.
2. Put it in `src/env.js` (`window.ENV.GEMINI_API_KEY`). This file is git-ignored.
3. Put `GEMINI_API_KEY=...` in `.env` (read over HTTP only). This file is git-ignored.

The key is used in the browser, so anyone with DevTools can read it. Restrict it to your site's HTTP referrers in Google AI Studio. See [Security](docs/system-design.md#10-security).

## Using saved chats

| Action | How |
|---|---|
| Start a new chat | **New** in the sidebar, or the logo. The old chat stays saved. The **Chats** page (the live conversation screen) opens automatically. |
| Reopen a chat | Click it in **Recents**. It opens on the **Chats** page. |
| Delete a chat | Trash icon on a Recents row. A confirm prompt appears. |
| Export a chat | **Export PDF** in the chat header. |

The exported PDF contains the conversation as JSON:

```json
{
  "schemaVersion": 1,
  "exportedAt": "2025-01-01T10:00:00.000Z",
  "conversation": {
    "id": "...",
    "title": "I like hacking",
    "studentProgram": "CS-SEC",
    "createdAt": "...",
    "updatedAt": "...",
    "messages": [
      { "role": "user", "text": "...", "timestamp": "..." },
      { "role": "assistant", "text": "...", "method": "...", "timestamp": "...",
        "courses": [], "quickReplies": [] }
    ]
  }
}
```

`method`, `courses` and `quickReplies` appear only when the message has them. Course `tags` are left out. Characters above U+00FF are written as `\uXXXX` escapes because the built-in PDF font is Latin-1 only.

## Project structure

```
index.html            Page shell, templates, popovers
src/
  app.js              UI, session state, program detection, response orchestration
  mlEngine.js         TF-IDF vectorizer and cosine-similarity ranking
  genAiService.js     Gemini RAG call and the hallucination guard
  smallTalkCache.js   Instant replies for greetings, thanks, identity
  chatStore.js        Saved-chat index, delete, search filter, JSON export
  m3Loading.js        Loading indicator
  env.js              Optional local API key
  styles.css          Styling and theming
data/
  data.json           Catalog fetched over HTTP
  data.js             Same catalog for file:// mode (window.ELECTIVE_DB)
tests/                Unit tests and the recommendation accuracy check
docs/                 System design and overview diagrams
assets/images/        Logos and avatars
```

## Tests

```bash
node --test tests/smallTalkCache.test.js tests/chatStore.test.js
node tests/evalQueries.js
```

The first command runs the unit tests. The second runs the 90 plain-language queries in `tests/test-queries.json` through the ranking engine and prints top-1 and top-3 hit rates. Results are in `tests/BASELINE.md`.

## System design

The diagrams below are copied from [docs/system-design.md](docs/system-design.md), which explains each one in detail. A single-page view of the whole flow is in [docs/overview.md](docs/overview.md).

### 1. Architecture

All components run inside the browser. The only external system is the Gemini API.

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

### 2. Chat request flow

One user message from submission to a saved, rendered reply.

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

### 3. Hybrid response decision flow

The fixed order Zoey uses to answer: program guardrail, small talk, ML recommendation, Gemini, fallback.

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

### 4. Gemini RAG flow

How a course question is grounded in the catalog, sent to Gemini, and verified before it is shown.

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

### 5. Recommendation pipeline

The TF-IDF ranking in `mlEngine.js`.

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

### 6. Data model

The catalog is static data. Sessions and messages exist only in `localStorage`.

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

### 7. State management

How the app restores a session on load and what a new chat does.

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

### 8. Roadmap (planned, not built)

A backend proxy would keep the Gemini API key out of the browser.

```mermaid
flowchart LR
    Browser["Browser<br/>(Zoey_App, as today)"] -->|"HTTPS request<br/>(no API key attached)"| Proxy["Backend Proxy<br/>(planned)"]
    Proxy -->|"reads key at runtime"| Secrets[("Secret Store<br/>(planned)")]
    Proxy -->|"HTTPS, server-to-server<br/>with API key"| Gemini(["Gemini API"])
```

## Documentation

- [docs/system-design.md](docs/system-design.md): full design, security notes and roadmap.
- [docs/overview.md](docs/overview.md): one-page flow diagram.
- [docs/loading.md](docs/loading.md): loading indicator notes.

## Responsive behavior
- The shell fills the whole window (`100dvh`). Chat and content columns keep a readable max width and stay centered.
- Breakpoints: 720px (phones), 480px and 360px (small phones, foldables), and a short-height rule for landscape phones.
- Above 720px the sidebar toggle expands or collapses the sidebar and pushes the content. The choice is saved.
- At 720px or narrower the content uses the full screen and the sidebar is off-canvas. The menu button in the top bar opens it as an overlay with a backdrop, and the same button closes it. It also closes on backdrop tap, Escape, or picking a nav or Recents item. This state is not saved.
