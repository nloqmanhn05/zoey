# Implementation Plan: System Design Document

## Overview

`docs/system-design.md` already exists with 11 sections and 8 Mermaid diagrams. These tasks verify each section and diagram against `requirements.md` and the source code, check that every Mermaid block parses, and fix gaps by editing only `docs/system-design.md`. No source code files are modified.

## Tasks

- [ ] 1. Verify document structure and file responsibilities
  - [ ] 1.1 Check title, table of contents, and section order
    - Confirm the 11 sections appear in the required order and each has a working TOC anchor
    - Confirm the overview states purpose, scope, and as-is boundaries
    - Fix gaps in `docs/system-design.md`
    - _Requirements: 1.1, 1.2, 1.3, 1.4_

  - [ ] 1.2 Check file responsibility coverage
    - Confirm `app.js`, `mlEngine.js`, `genAiService.js`, `data.js`, `data.json`, `env.js`, `index.html`, and `styles.css` each have a described responsibility
    - Add any missing entries in `docs/system-design.md`
    - _Requirements: 1.5_

- [ ] 2. Verify diagram inventory and Mermaid syntax
  - [ ] 2.1 Check diagram count, types, and lead-in text
    - Confirm exactly one diagram per subject: architecture, chat flow, hybrid decision, RAG, TF-IDF, ER, state, roadmap
    - Confirm types: `sequenceDiagram` (RAG), `erDiagram` (data model), `stateDiagram-v2` (state), `flowchart` (architecture, hybrid decision, TF-IDF, roadmap), `flowchart` or `sequenceDiagram` (chat flow)
    - Confirm each diagram has a heading and a one-paragraph explanation immediately before it
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_

  - [ ] 2.2 Check that every Mermaid block parses
    - Extract each fenced `mermaid` block and parse it with the Mermaid CLI or parser, for example `npx @mermaid-js/mermaid-cli` run on a temporary copy of the blocks, or the Mermaid live editor
    - Fix syntax errors (unquoted special characters, reserved words, bad arrows) in `docs/system-design.md`
    - Delete any temporary files created for the check
    - _Requirements: 2.8_

- [ ] 3. Verify architecture, chat flow, and hybrid decision sections
  - [ ] 3.1 Check Sections 2 and 3 against `app.js`
    - Confirm the architecture diagram shows `app.js`, `mlEngine.js`, `genAiService.js`, data files, localStorage, and Gemini as distinct nodes, with only Gemini outside the browser
    - Confirm each component names its source file
    - Confirm the chat flow runs from message entry through rendering to localStorage persistence, matching `handleSubmitPrompt` and `typewriteBotMessage`
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 10.1, 10.2_

  - [ ] 3.2 Check Section 4 against `resolveHybridBotResponse` and `getBotResponse`
    - Confirm the order: program guardrail, small talk, ML recommendation, Gemini, fallback
    - Confirm the guardrail prompts for the program when it is unknown
    - Confirm each transition condition, the fallback outcome, and the source file per response type are stated
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 10.1, 10.2_

- [ ] 4. Verify Gemini RAG and recommendation sections
  - [ ] 4.1 Check Section 5 against `genAiService.js`
    - Confirm the sequence shows App_Module, GenAI_Service, catalog data, Gemini, and the Hallucination_Guard
    - Confirm catalog context is added to the prompt before the request and `verifyAndHydrateCourses` runs before rendering
    - Confirm the text describes handling of courses missing from the catalog, request failure, and missing API key
    - Confirm the model names in the document match the source constants
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 10.2, 10.3_

  - [ ] 4.2 Check Section 6 against `mlEngine.js`
    - Confirm the pipeline stages: tokenization, field weighting, TF-IDF vectors, query vectorization, cosine scoring, threshold filter, top-K
    - Confirm weights (tags 3x, title 2x, description 1x), threshold (strict `> 0.05`, noted as a discrepancy from "at or above"), and top K of 3 match the source
    - Confirm `KeywordTrie` and edit-distance Program_Detection are described, including where edit distance is applied
    - Confirm the empty-result behavior matches `getBotResponse`
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 10.3, 10.4_

- [ ] 5. Checkpoint - Review structure and flow sections
  - Ensure all checks so far pass, ask the user if questions arise.

- [ ] 6. Verify data model, state, deployment, and security sections
  - [ ] 6.1 Check Sections 7 and 8 against `data.js`, `data.json`, and `app.js`
    - Confirm the ER diagram has programs, electives, session, and messages with attributes and relationships, and that attributes match the data files
    - Confirm `chat_history_<id>` and `student_program_<id>` contents are documented, and that localStorage-only entities are marked client-persisted
    - Confirm which data comes from `data.js` and which from `data.json`
    - Confirm the state diagram has new session, program unknown, program set, and history restored, matching `getOrCreateSessionId`, `loadSessionHistory`, `loadStudentProgram`, and `resetSessionToNewChat`
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 10.2_

  - [ ] 6.2 Check Sections 9 and 10 against `index.html`, `env.js`, and `genAiService.js`
    - Confirm deployment describes static hosting with no server component and the `file://` versus `http(s)` data loading branch in `loadKnowledgeBase`
    - Confirm security states the key is held client-side in `.env` and localStorage, describes the exposure risks, and lists mitigations including key restriction and a backend proxy
    - Confirm the Hallucination_Guard is described as an integrity control
    - Confirm the `env.js` discrepancy (`window.ENV` never set) is stated accurately and consistent with the key resolution order
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 10.4_

- [ ] 7. Verify roadmap and source fidelity
  - [ ] 7.1 Check Section 11 roadmap
    - Confirm the backend proxy item is described and the diagram shows browser, backend proxy, Gemini, and secret store as distinct nodes
    - Confirm there are at most five items, each with a one-sentence rationale
    - Confirm planned items are clearly separated from as-is behavior
    - _Requirements: 9.1, 9.2, 9.3, 9.4_

  - [ ] 7.2 Check identifiers and numeric values against source
    - Search each backticked function, constant, and file name in `docs/system-design.md` and confirm it exists with the same spelling in the source
    - Confirm all numeric parameters (weights, threshold, top K, 45-second timeout) match the source
    - Confirm each discrepancy (model names, strict threshold, broken `env.js`) is noted in the document
    - Fix any mismatch in `docs/system-design.md` only
    - _Requirements: 10.1, 10.2, 10.3, 10.4_

- [ ] 8. Final checkpoint - Confirm document is complete
  - Re-run the Mermaid parse check after all edits and confirm no source files were changed (`git status` shows only `docs/system-design.md` and spec files). Ensure all checks pass, ask the user if questions arise.

## Notes

- This plan edits only `docs/system-design.md`. Source code files must not be modified.
- The design has no Correctness Properties section, so no property-based tests are included.
- Each task references the requirement clauses it verifies.
- Every task may edit `docs/system-design.md`, so the dependency graph runs them one per wave to avoid write conflicts.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2"] },
    { "id": 2, "tasks": ["2.1"] },
    { "id": 3, "tasks": ["2.2"] },
    { "id": 4, "tasks": ["3.1"] },
    { "id": 5, "tasks": ["3.2"] },
    { "id": 6, "tasks": ["4.1"] },
    { "id": 7, "tasks": ["4.2"] },
    { "id": 8, "tasks": ["5"] },
    { "id": 9, "tasks": ["6.1"] },
    { "id": 10, "tasks": ["6.2"] },
    { "id": 11, "tasks": ["7.1"] },
    { "id": 12, "tasks": ["7.2"] },
    { "id": 13, "tasks": ["8"] }
  ]
}
```
