# Zoey Elective Advisor: Mermaid Diagrams for draw.io

Each code block below is a standalone Mermaid diagram. To import one into draw.io:

1. Open [draw.io](https://app.diagrams.net).
2. Go to **Arrange > Insert > Mermaid...** (in some versions: **Arrange > Insert > Advanced > Mermaid**, or the **+** toolbar button > **Advanced > Mermaid**).
3. Paste the code **without** the ```` ```mermaid ```` fence lines and click **Insert**.

The syntax is kept simple on purpose (quoted labels, no HTML tags, no special characters such as `<` `>` `[]` inside labels) so it imports cleanly.

---

## 1. How Zoey Works (end to end)

A student types a message. The browser app works out the student's degree program, ranks eligible electives with a local TF-IDF model, optionally asks Gemini for a natural-language answer grounded in the catalog, checks Gemini's course codes against the catalog, and shows the reply.

```mermaid
flowchart LR
    S(["Student"]) -->|"1. types a question"| UI["Chat UI - index.html"]
    UI -->|"2. submit"| APP["App Logic - app.js"]
    APP -->|"3. detect degree program"| DET["Program Detection - KeywordTrie + typo matching"]
    APP -->|"4. rank electives"| ML["ML Engine - TF-IDF + cosine similarity"]
    KB[("Course Catalog - data.json / data.js")] --> ML
    KB --> DET
    APP -->|"5. if API key set"| AI["GenAI Service - genAiService.js"]
    AI -->|"6. prompt with eligible courses only"| GEM(["Google Gemini API"])
    GEM -->|"7. JSON answer"| AI
    AI -->|"8. drop unknown course codes"| GUARD["Hallucination Guard"]
    GUARD --> APP
    APP -->|"no key or Gemini fails"| FB["Offline Fallback - rule filter + TF-IDF"]
    FB --> APP
    APP -->|"9. save chat"| LS[("Browser localStorage")]
    APP -->|"10. typewriter reply + course cards"| UI
    UI --> S
```

## 2. Component Architecture

Everything runs in the browser. The only external system is the Gemini API.

```mermaid
flowchart TB
    subgraph BROWSER["Browser - client only, no backend"]
        HTML["index.html - page shell and templates"]
        CSS["styles.css - styling and themes"]
        APP["app.js - UI, sessions, program detection, response orchestration"]
        ML["mlEngine.js - ElectiveMLEngine TF-IDF ranking"]
        GENAI["genAiService.js - ZoeyGenAI Gemini client"]
        DATAJSON["data.json - catalog fetched over HTTP"]
        DATAJS["data.js - catalog global for file mode"]
        ENVJS["env.js - optional API key"]
        LS[("localStorage")]
    end
    GEMINI(["Gemini API - HTTPS"])

    HTML --> APP
    CSS --> HTML
    APP -->|"recommend"| ML
    APP -->|"askAdvisor"| GENAI
    APP -->|"fetch catalog"| DATAJSON
    APP -->|"fallback catalog"| DATAJS
    APP <-->|"session, history, program, prefs"| LS
    GENAI -->|"read API key"| LS
    GENAI -->|"read API key fallback"| ENVJS
    GENAI -->|"POST generateContent"| GEMINI
```

## 3. Startup and Catalog Loading

```mermaid
flowchart TD
    A(["Page opens"]) --> B{"Protocol is http or https?"}
    B -->|"yes"| C["fetch data.json"]
    B -->|"no - file mode"| E["Use window.ELECTIVE_DB from data.js"]
    C --> D{"Fetch OK?"}
    D -->|"yes"| F["Catalog loaded"]
    D -->|"no"| E
    E --> F
    F --> G["Build KeywordTrie from program codes and keywords"]
    G --> H["Get or create session id"]
    H --> I["Restore chat history and student program from localStorage"]
    I --> J(["Ready for input"])
```

## 4. Chat Request Sequence

How one message travels through the system.

```mermaid
sequenceDiagram
    actor Student
    participant UI as Chat UI
    participant App as app.js
    participant ML as mlEngine.js
    participant GenAI as genAiService.js
    participant Gemini as Gemini API
    participant Store as localStorage

    Student->>UI: Type message and press Enter
    UI->>App: handleSubmitPrompt
    App->>Store: Save user message
    App->>UI: Show Thinking indicator
    App->>App: detectProgram and detectSmallTalk
    App->>ML: recommend electives for program and interest
    ML-->>App: Top 3 ranked electives
    alt API key available
        App->>GenAI: askAdvisor with program, catalog, ML hints, recent messages
        GenAI->>Gemini: POST generateContent
        Gemini-->>GenAI: JSON intent, reply, course codes
        GenAI->>GenAI: verifyAndHydrateCourses
        GenAI-->>App: Verified reply and courses
    else No key or Gemini error
        App->>App: getBotResponse offline fallback
    end
    App->>UI: typewriteBotMessage
    App->>Store: Save bot message
    UI-->>Student: Reply with course cards
```

## 5. Hybrid Response Decision Flow

```mermaid
flowchart TD
    A(["User message"]) --> B{"Student program known?"}
    B -->|"no"| C["Ask which degree program - show program buttons"]
    B -->|"yes"| D{"Greeting or thanks?"}
    D -->|"yes"| E["Small talk reply"]
    D -->|"no"| F["Run TF-IDF ranking on eligible electives"]
    F --> G{"Gemini API key set?"}
    G -->|"no"| H["Offline reply"]
    G -->|"yes"| I["Ask Gemini with eligible catalog"]
    I --> J{"Gemini succeeded?"}
    J -->|"yes"| K["Gemini reply with verified courses"]
    J -->|"no"| L["Show toast: Gemini unavailable"]
    L --> H
    H --> M{"Interest topic found?"}
    M -->|"no"| N["List all eligible electives"]
    M -->|"yes"| O{"Any score above 0.05?"}
    O -->|"yes"| P["Show top 3 ranked electives"]
    O -->|"no"| Q["No close match - list all eligible electives"]
```

## 6. Program Detection

```mermaid
flowchart TD
    A(["User text"]) --> B["Split into 1, 2 and 3 word phrases"]
    B --> C{"Exact match in KeywordTrie?"}
    C -->|"yes"| D(["Program found"])
    C -->|"no"| E["Compute edit distance to every program keyword"]
    E --> F{"Within allowed typos?"}
    F -->|"yes"| G["Pick closest match"]
    G --> D
    F -->|"no"| H(["No program detected"])
    E -.- R["Allowed typos: 0 if length 3 or less, 1 if 6 or less, else 2"]
```

## 7. TF-IDF Recommendation Pipeline

```mermaid
flowchart LR
    A["Filter electives by student program"] --> B["Tokenize: lowercase, remove stop words"]
    B --> C["Weight fields: tags x3, title x2, description x1"]
    C --> D["Fit TF-IDF on eligible courses"]
    D --> E["Vectorize user interest query"]
    E --> F["Cosine similarity per course"]
    F --> G["Keep score above 0.05"]
    G --> H["Sort and return top 3"]
```

## 8. Gemini RAG and Hallucination Guard

```mermaid
sequenceDiagram
    participant App as app.js
    participant GenAI as genAiService.js
    participant Gemini as Gemini API
    participant Guard as verifyAndHydrateCourses

    App->>GenAI: askAdvisor
    GenAI->>GenAI: Filter catalog to student program only
    GenAI->>GenAI: buildPayload with eligible electives and TF-IDF hints
    GenAI->>Gemini: POST generateContent, JSON schema, 45 s timeout
    alt Success
        Gemini-->>GenAI: intent, reply, recommendedSubjectCodes
        GenAI->>Guard: Check each code against eligible electives
        Guard-->>GenAI: Known codes kept, unknown codes dropped
        GenAI-->>App: reply, courses, quick replies
    else HTTP error, timeout or bad JSON
        Gemini-->>GenAI: Error
        GenAI-->>App: Throws error
        App->>App: Offline fallback and toast
    end
```

## 9. Data Model

```mermaid
erDiagram
    PROGRAM {
        string code PK
        string name
        string keywords
    }
    ELECTIVE {
        string subjectCode PK
        string title
        string allowedProgram FK
        int credits
        string description
        string tags
    }
    SESSION {
        string sessionId PK
        string studentProgram FK
    }
    MESSAGE {
        string sender
        string text
        string method
        string timestamp
        string courses
        string quickReplies
    }
    PROGRAM ||--o{ ELECTIVE : "is eligible for"
    PROGRAM ||--o{ SESSION : "selected in"
    SESSION ||--o{ MESSAGE : "contains"
```

`keywords` and `tags` are string lists in the catalog. `SESSION` and `MESSAGE` live only in localStorage under the keys `chat_history_ID` and `student_program_ID`.

## 10. Session State

```mermaid
stateDiagram-v2
    [*] --> NewSession: Page load
    NewSession --> HistoryRestored: Saved chat found
    NewSession --> ProgramUnknown: No saved chat
    HistoryRestored --> ProgramUnknown: No saved program
    HistoryRestored --> ProgramSet: Saved program found
    ProgramUnknown --> ProgramSet: Program detected or button clicked
    ProgramSet --> ProgramSet: Student switches program
    ProgramSet --> NewSession: New chat
    ProgramUnknown --> NewSession: New chat
```

## 11. Roadmap Target Architecture (planned)

Moves the Gemini API key out of the browser.

```mermaid
flowchart LR
    subgraph CLIENT["Browser"]
        UI["Zoey app"]
    end
    subgraph SERVER["Backend - planned"]
        PX["API Proxy"]
        RL["Rate Limiter"]
        SS[("Session Store")]
    end
    SEC[("Secret Manager")]
    GEM(["Gemini API"])

    UI -->|"HTTPS, no API key"| PX
    PX --> RL
    PX <--> SS
    PX -->|"read key"| SEC
    RL -->|"HTTPS with key"| GEM
```
