# Requirements Document

## Introduction

This feature produces a full system design document at `docs/system-design.md` for the Zoey elective advisor application. Zoey is a browser-only single-page application (SPA) implemented in `app.js`, `mlEngine.js`, and `genAiService.js`, with data in `data.js` and `data.json`. The document describes the as-is system and a short roadmap (for example, a backend proxy that keeps the Gemini API key off the client). It contains eight Mermaid diagrams plus prose sections on deployment and security.

## Glossary

- **Design_Document**: The Markdown file `docs/system-design.md`.
- **Zoey_App**: The browser-only SPA made up of `app.js`, `mlEngine.js`, `genAiService.js`, `index.html`, `styles.css`, and the data files.
- **App_Module**: `app.js`, which handles UI, session state, and response orchestration.
- **ML_Engine**: `mlEngine.js`, which provides program detection and TF-IDF recommendation.
- **GenAI_Service**: `genAiService.js`, which calls the Gemini API.
- **Gemini**: The Google Gemini API used for retrieval-augmented generation (RAG) responses.
- **KeywordTrie**: The trie data structure in the ML_Engine used for keyword lookup during program detection.
- **Program_Detection**: Identifying the student's program from message text using KeywordTrie and edit-distance matching.
- **TF-IDF_Pipeline**: The recommendation pipeline that weights tags 3x, title 2x, and description 1x, scores by cosine similarity, applies a threshold of 0.05, and returns the top 3 electives.
- **Hallucination_Guard**: The function `verifyAndHydrateCourses`, which checks Gemini-named courses against the catalog and fills in catalog details.
- **Hybrid_Decision_Flow**: The ordered response selection among program guardrail, small talk, ML recommendation, Gemini, and fallback.
- **Session**: A chat session identified by `<id>`, persisted in localStorage.
- **Storage_Keys**: The localStorage keys `chat_history_<id>` and `student_program_<id>`.
- **Mermaid_Diagram**: A fenced code block of language `mermaid` that renders in standard Markdown viewers.
- **Roadmap**: The short section describing planned changes beyond the as-is system.
- **Reviewer**: A developer who reads the Design_Document.

## Requirements

### Requirement 1: Document Structure

**User Story:** As a Reviewer, I want the document to have a clear structure, so that I can find any part of the design quickly.

#### Acceptance Criteria

1. THE Design_Document SHALL be located at `docs/system-design.md`.
2. THE Design_Document SHALL contain an overview section stating the purpose, scope, and as-is boundaries of the Zoey_App.
3. THE Design_Document SHALL contain a table of contents linking to each top-level section.
4. THE Design_Document SHALL contain sections in this order: overview, architecture, chat request flow, hybrid response decision flow, Gemini RAG flow, recommendation pipeline, data model, state management, deployment, security, and roadmap.
5. THE Design_Document SHALL describe the responsibility of each of `app.js`, `mlEngine.js`, `genAiService.js`, `data.js`, `data.json`, `env.js`, `index.html`, and `styles.css`.

### Requirement 2: Required Diagrams

**User Story:** As a Reviewer, I want every required diagram present and renderable, so that I can understand the system visually.

#### Acceptance Criteria

1. THE Design_Document SHALL contain exactly one Mermaid_Diagram for each of these eight subjects: component architecture, chat request flow, hybrid response decision flow, Gemini RAG sequence, TF-IDF recommendation pipeline, entity-relationship data model, session and program state, and roadmap target architecture.
2. THE Design_Document SHALL use a Mermaid `sequenceDiagram` for the Gemini RAG sequence.
3. THE Design_Document SHALL use a Mermaid `erDiagram` for the data model.
4. THE Design_Document SHALL use a Mermaid `stateDiagram-v2` for the session and program state.
5. THE Design_Document SHALL use Mermaid `flowchart` syntax for the component architecture, hybrid response decision flow, TF-IDF recommendation pipeline, and roadmap target architecture diagrams.
6. THE Design_Document SHALL use either a Mermaid `sequenceDiagram` or `flowchart` for the chat request flow diagram.
7. THE Design_Document SHALL place a heading and a one-paragraph explanation immediately before each Mermaid_Diagram.
8. THE Design_Document SHALL use only Mermaid syntax that parses without error in the Mermaid renderer.

### Requirement 3: Architecture and Chat Request Flow

**User Story:** As a Reviewer, I want the architecture and chat request flow documented, so that I can see how the browser-only components interact.

#### Acceptance Criteria

1. THE architecture diagram SHALL show the App_Module, ML_Engine, GenAI_Service, data files, localStorage, and Gemini as distinct nodes.
2. THE architecture diagram SHALL show that all Zoey_App components execute in the browser and that only Gemini is external.
3. THE chat request flow diagram SHALL show the path from user message entry through response rendering and persistence to localStorage.
4. THE Design_Document SHALL name the source file that implements each component in the architecture diagram.

### Requirement 4: Hybrid Response Decision Flow

**User Story:** As a Reviewer, I want the hybrid response decision flow documented, so that I can predict which engine answers a given message.

#### Acceptance Criteria

1. THE hybrid response decision diagram SHALL show the decision order: program guardrail, small talk, ML recommendation, Gemini, fallback.
2. WHEN the student's program is not yet known, THE Hybrid_Decision_Flow diagram SHALL show the program guardrail prompting for the program before recommendations.
3. THE Design_Document SHALL state the condition that routes a message from each decision step to the next.
4. THE Design_Document SHALL state which outcome produces the fallback response.
5. THE Design_Document SHALL state, for each response type, which source file implements it.

### Requirement 5: Gemini RAG Flow

**User Story:** As a Reviewer, I want the Gemini RAG flow documented, so that I can assess grounding and hallucination control.

#### Acceptance Criteria

1. THE Gemini RAG sequence diagram SHALL show the participants App_Module, GenAI_Service, catalog data, Gemini, and the Hallucination_Guard.
2. THE Gemini RAG sequence diagram SHALL show catalog context being added to the prompt before the Gemini request.
3. THE Gemini RAG sequence diagram SHALL show `verifyAndHydrateCourses` processing the Gemini response before rendering.
4. THE Design_Document SHALL describe how the Hallucination_Guard treats a course that does not exist in the catalog.
5. IF the Gemini request fails or no API key is available, THEN THE Design_Document SHALL describe the resulting fallback behavior.

### Requirement 6: Recommendation Pipeline

**User Story:** As a Reviewer, I want the recommendation algorithm documented precisely, so that I can reproduce and tune it.

#### Acceptance Criteria

1. THE TF-IDF recommendation diagram SHALL show the stages: tokenization, field weighting, TF-IDF vector construction, query vectorization, cosine similarity scoring, threshold filtering, and top-K selection.
2. THE Design_Document SHALL state the field weights as tags 3x, title 2x, and description 1x.
3. THE Design_Document SHALL state the cosine similarity threshold as 0.05 and the top K as 3.
4. THE Design_Document SHALL describe Program_Detection using the KeywordTrie and edit-distance matching, including where the edit-distance step is applied.
5. IF no elective scores at or above the cosine threshold, THEN THE Design_Document SHALL state the resulting system behavior.

### Requirement 7: Data Model and State

**User Story:** As a Reviewer, I want the data model and state documented, so that I can understand persistence and lifecycle.

#### Acceptance Criteria

1. THE ER diagram SHALL include the entities programs, electives, session, and messages with their attributes and relationships.
2. THE Design_Document SHALL document the Storage_Keys `chat_history_<id>` and `student_program_<id>` with the data stored under each key.
3. THE state diagram SHALL show session and program states including new session, program unknown, program set, and history restored.
4. THE Design_Document SHALL identify which data comes from `data.js` and which from `data.json`.
5. WHERE a data entity is persisted only in localStorage, THE Design_Document SHALL mark the entity as client-persisted in the data model section.

### Requirement 8: Deployment and Security

**User Story:** As a Reviewer, I want deployment and security documented, so that I can evaluate operational risk.

#### Acceptance Criteria

1. THE Design_Document SHALL contain a deployment section describing static hosting of the Zoey_App with no server-side component.
2. THE Design_Document SHALL contain a security section stating that the Gemini API key is held client-side in `.env` and localStorage.
3. THE Design_Document SHALL describe the exposure risk of the client-side API key and the localStorage data.
4. THE Design_Document SHALL list mitigations for the API key exposure, including key restriction and a backend proxy.
5. THE security section SHALL describe the Hallucination_Guard as a control for response integrity.

### Requirement 9: Roadmap

**User Story:** As a Reviewer, I want a short roadmap, so that I can see how the design is expected to evolve.

#### Acceptance Criteria

1. THE Roadmap section SHALL describe a backend proxy that holds the Gemini API key and forwards requests from the browser.
2. THE roadmap target architecture diagram SHALL show the browser, backend proxy, Gemini, and the secret store as distinct nodes.
3. THE Roadmap section SHALL list no more than five items, each with a one-sentence rationale.
4. THE Roadmap section SHALL distinguish planned items from as-is behavior.

### Requirement 10: Fidelity to Source

**User Story:** As a Reviewer, I want the document to match the code, so that I can trust it.

#### Acceptance Criteria

1. THE Design_Document SHALL describe only behavior that is present in the source files of the as-is Zoey_App, apart from the Roadmap section.
2. WHEN a function, constant, or file is named in the Design_Document, THE Design_Document SHALL use the exact identifier found in the source.
3. THE Design_Document SHALL state each numeric parameter (weights, threshold, top K) with the value found in the source.
4. IF the source contradicts a value given in this requirements document, THEN THE Design_Document SHALL use the source value and note the discrepancy.
