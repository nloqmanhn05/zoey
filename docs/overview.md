# Zoey Elective Advisor: Complete Overview

This diagram puts the whole system on one page: startup, how a message is understood, how the machine learning ranks courses, how Gemini writes the answer, how the hallucination guard checks it, the offline fallback, storage, and the final reply.

**To open it in draw.io:** go to **Arrange > Insert > Mermaid** (or **+ > Advanced > Mermaid**), paste everything between the ```` ```mermaid ```` and ```` ``` ```` lines (not the fence lines themselves), and click **Insert**.

```mermaid
flowchart TD
    subgraph STARTUP["A. Startup - app.js"]
        S1(["Page opens"]) --> S2{"Running on http or https?"}
        S2 -->|"yes"| S3["Fetch data.json"]
        S2 -->|"no - file mode"| S4["Use data.js catalog"]
        S3 -->|"fetch fails"| S4
        S3 --> S5["Catalog ready: 3 programs, 9 electives"]
        S4 --> S5
        S5 --> S6["Build program KeywordTrie"]
        S6 --> S7["Restore session, chat history and program"]
    end

    subgraph UNDERSTAND["B. Understand the message - app.js"]
        U1(["Student sends message"]) --> U2["Save user message"]
        U2 --> U3["Split into 1, 2 and 3 word phrases"]
        U3 --> U4{"Exact KeywordTrie match?"}
        U4 -->|"yes"| U6["Program detected"]
        U4 -->|"no"| U5{"Typo match by edit distance?"}
        U5 -->|"yes"| U6
        U5 -->|"no"| U7{"Program saved earlier?"}
        U7 -->|"yes"| U6
        U7 -->|"no"| U8["Ask for degree program, show program buttons"]
        U6 --> U9{"Greeting or thanks?"}
        U9 -->|"yes"| U10["Small talk reply"]
        U9 -->|"no"| U11["Extract interest topic"]
    end

    subgraph ML["C. Machine learning ranking - mlEngine.js"]
        M1["Rule filter: keep electives for this program only"] --> M2["Tokenize, remove stop words"]
        M2 --> M3["Weight fields: tags x3, title x2, description x1"]
        M3 --> M4["Fit TF-IDF on eligible courses"]
        M4 --> M5["Vectorize interest topic"]
        M5 --> M6["Cosine similarity per course"]
        M6 --> M7["Keep score above 0.05, sort, take top 3"]
    end

    subgraph GENAI["D. Gen AI answer - genAiService.js"]
        G0{"Gemini API key set?"}
        G1["buildPayload: programs, eligible electives, ML top 3 hints, recent chat"]
        G2["POST generateContent, JSON response, 45 s timeout"]
        G3{"Gemini succeeded?"}
        G0 -->|"yes"| G1
        G1 --> G2
        G2 --> G3
    end

    subgraph GUARD["E. Hallucination guard - verifyAndHydrateCourses"]
        H1["Check each course code from Gemini"] --> H2{"Code in this program's eligible electives?"}
        H2 -->|"no"| H3["Remove code, never shown"]
        H2 -->|"yes"| H4["Load full course record, attach ML match percent"]
    end

    subgraph OFFLINE["F. Offline fallback - getBotResponse"]
        O1["Show toast: Gemini unavailable"] --> O2{"Interest topic found?"}
        O2 -->|"no"| O3["List all eligible electives"]
        O2 -->|"yes"| O4{"ML found matches?"}
        O4 -->|"yes"| O5["Top 3 ML courses with match percent"]
        O4 -->|"no"| O6["No close match, list all eligible electives"]
    end

    subgraph OUTPUT["G. Reply - app.js"]
        R1["Typewriter effect shows reply and course cards"] --> R2["Save bot message"]
        R2 --> R3(["Student reads result"])
    end

    GEM(["Google Gemini API"])
    LS[("Browser localStorage")]

    S7 --> U1
    S7 -.-> LS
    U2 -.-> LS
    U8 --> R1
    U10 --> R1
    U11 --> M1
    M7 --> G0
    G0 -->|"no"| O2
    G2 -.->|"request"| GEM
    GEM -.->|"JSON answer"| G3
    G3 -->|"yes"| H1
    G3 -->|"no - error or timeout"| O1
    H4 --> R1
    O3 --> R1
    O5 --> R1
    O6 --> R1
    R2 -.-> LS
    R3 -->|"next message"| U1
```

## How to read it

| Block | What happens | File |
|---|---|---|
| A. Startup | Loads the course catalog, builds the program keyword index, restores the last session | `app.js`, `data.json`, `data.js` |
| B. Understand | Finds the student's program (exact or typo-tolerant), handles greetings, pulls out the interest topic | `app.js` |
| C. Machine learning | Ranks only the student's eligible electives with TF-IDF and cosine similarity. Always runs | `mlEngine.js` |
| D. Gen AI | Sends the eligible courses and ML top 3 to Gemini, which writes the answer. Runs only with an API key | `genAiService.js` |
| E. Guard | Removes any course code Gemini made up or took from another program | `genAiService.js` |
| F. Offline fallback | Answers from the ML result when there is no key or Gemini fails | `app.js` |
| G. Reply | Shows the answer with course cards and saves it | `app.js` |

## Example

A CS-AI student types **"I want to build chatbots with transformers"**:

1. **B:** The program saved from an earlier message is **CS-AI**. The topic is "build chatbots with transformers".
2. **C:** The rule filter keeps CSF4101, CSF4102 and CSF4103. "chatbots" and "transformers" are tags of **CSF4102 Natural Language Processing**, so it ranks first.
3. **D:** Gemini gets the 3 CS-AI electives plus the ML hint and recommends CSF4102 with an explanation.
4. **E:** CSF4102 is a CS-AI elective, so the guard keeps it. A Cyber Security code such as CSS4201, or a made-up code, would be removed.
5. **G:** The student sees the reply and a Natural Language Processing course card with its match percent.

Without an API key, step 3 is skipped and **F** shows the ML top 3 directly, with CSF4102 first.
