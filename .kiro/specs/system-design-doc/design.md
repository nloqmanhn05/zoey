# Design Document

## Overview

This design describes the structure of `docs/system-design.md`, the system design document for the Zoey elective advisor. The document is plain Markdown with embedded Mermaid diagrams. It describes the as-is browser-only SPA (`app.js`, `mlEngine.js`, `genAiService.js`, `data.js`, `data.json`, `env.js`, `index.html`, `styles.css`) plus a short roadmap. No source code is changed by this feature.

## Architecture

The document has a title, a table of contents, and eleven numbered top-level sections in this order:

| # | Section | Diagram | Mermaid type |
|---|---------|---------|--------------|
| 1 | Overview (purpose, scope, file responsibilities, discrepancy notes) | none | none |
| 2 | Architecture | component architecture | `flowchart` |
| 3 | Chat Request Flow | chat request flow | `flowchart` |
| 4 | Hybrid Response Decision Flow | decision order | `flowchart` |
| 5 | Gemini RAG Flow | RAG sequence | `sequenceDiagram` |
| 6 | Recommendation Pipeline | TF-IDF pipeline | `flowchart` |
| 7 | Data Model | entities and relationships | `erDiagram` |
| 8 | State Management | session and program state | `stateDiagram-v2` |
| 9 | Deployment | none | none |
| 10 | Security | none | none |
| 11 | Roadmap | target architecture | `flowchart` |

Each diagram is preceded by a heading and a one-paragraph explanation.

## Components and Interfaces

The document is verified against these sources:

- `app.js`: `handleSubmitPrompt`, `typewriteBotMessage`, `resolveHybridBotResponse`, `getBotResponse`, `loadKnowledgeBase`, `getOrCreateSessionId`, `loadSessionHistory`, `loadStudentProgram`, `resetSessionToNewChat`.
- `mlEngine.js`: `ElectiveMLEngine`, `KeywordTrie`, edit-distance matching, `recommend`.
- `genAiService.js`: `ZoeyGenAI`, `getApiKey`, `setApiKey`, `hasApiKey`, `askAdvisor`, `callGemini`, `verifyAndHydrateCourses`.
- `data.js` and `data.json`: catalog data (`window.ELECTIVE_DB` and the fetched JSON).
- `env.js`: API key configuration.

## Data Models

Storage keys documented in Section 7: `chat_history_<id>`, `student_program_<id>`, `demo_session_id`, `zoey_gemini_api_key`. Entities in the ER diagram: programs, electives, session, messages. Entities persisted only in localStorage are marked client-persisted.

## Error Handling

Source discrepancies are documented in place and use the source value (Requirement 10.4):

- Model names differ from those assumed in the requirements (`gemini-4-hydrogen`, `gemini-3.5-flash-lite`).
- The cosine threshold is strict (`> 0.05`), not `>= 0.05`.
- `env.js` never sets `window.ENV` because only its first line is commented out.

## Testing Strategy

The document has no executable behavior, so there are no correctness properties and no property-based tests. Validation is manual and scripted review: a section-by-section checklist against `requirements.md`, an identifier and value check against the source, and a Mermaid syntax parse of each diagram.
