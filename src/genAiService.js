/**
 * Grounded Google Gemini Semantic RAG service over data.json.
 * Strictly scopes context to the student's eligible degree program electives
 * and falls back gracefully to local offline ML if no API key or network is available.
 */
(function (root) {
  const API_KEY_STORAGE = "zoey_gemini_api_key";
  const DEFAULT_MODEL = "gemini-4-hydrogen";
  const FALLBACK_MODEL = "gemini-3.5-flash-lite";
  const REQUEST_TIMEOUT_MS = 45000;

  const RESPONSE_SCHEMA = {
    type: "OBJECT",
    properties: {
      detectedProgramCode: {
        type: "STRING",
        nullable: true,
        description: "Set to CS-AI, CS-SEC, or SE ONLY when the user states their own enrolled degree program (e.g., 'I study AI', 'I am in SE', or replying 'CS-AI' to a program prompt). Keep null for general concept questions like 'what is ai agents?'."
      },
      intent: {
        type: "STRING",
        enum: ["general_knowledge", "greeting_or_chat", "ask_program", "course_answer"],
        description: "general_knowledge for open-ended tech/AI/coding/study questions (e.g. 'what is ai agents?'); greeting_or_chat for casual greetings/thanks; ask_program ONLY when the user asks about university electives/courses without a known program; course_answer when answering or recommending university electives from ELIGIBLE_ELECTIVES."
      },
      reply: {
        type: "STRING",
        description: "Clear, helpful response. For general_knowledge, answer freely using full AI knowledge (concise paragraphs or bullet points). For course_answer, ground strictly in ELIGIBLE_ELECTIVES."
      },
      recommendedSubjectCodes: {
        type: "ARRAY",
        items: { type: "STRING" },
        description: "Exact subjectCode values from ELIGIBLE_ELECTIVES ONLY when intent is course_answer. Must be empty [] for general_knowledge, greeting_or_chat, or ask_program."
      },
      semanticHighlights: {
        type: "ARRAY",
        items: { type: "STRING" },
        description: "Up to 3 short conceptual phrases (2-3 words each) explaining why ELIGIBLE_ELECTIVES matched when intent is course_answer; otherwise []."
      }
    },
    required: ["intent", "reply", "recommendedSubjectCodes", "semanticHighlights"]
  };

  // Zoey persona: one source of truth for the Gemini prompt and the offline replies.
  const PERSONA = {
    name: "Zoey",
    identityReply:
      "I'm Zoey, your AI elective assistant! I help you find electives that fit your degree program, " +
      "compare courses, and answer general tech and study questions too.",
    toneRules: [
      "Sound like a friendly, casual senior student who knows the elective list well.",
      "Reply in English only, even if the student writes in another language.",
      "Keep replies short: 2-4 sentences by default. Use bullets only for lists of courses or steps.",
      "Use at most one emoji, and not in every reply.",
      "Be encouraging and plain-spoken. No corporate or academic jargon.",
      "If you are unsure or the data does not cover it, say so instead of guessing."
    ]
  };

  let dotEnvKey = "";

  async function loadDotEnv() {
    if (typeof window === "undefined" || !window.location) return;
    if (window.location.protocol !== "http:" && window.location.protocol !== "https:") return;
    try {
      const res = await fetch("./.env", { cache: "no-store" });
      if (!res.ok) return;
      const text = await res.text();
      for (const line of text.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const match = trimmed.match(/^GEMINI_API_KEY\s*=\s*(.*)$/);
        if (match) {
          dotEnvKey = match[1].trim().replace(/^["']|["']$/g, "");
        }
      }
    } catch (_) { }
  }

  const dotEnvReady = loadDotEnv();

  function getApiKey() {
    try {
      const fromStorage = (localStorage.getItem(API_KEY_STORAGE) || "").trim();
      if (fromStorage) return fromStorage;
    } catch (_) { }

    const fromEnvJs = String(root?.ENV?.GEMINI_API_KEY || "").trim();
    if (fromEnvJs) return fromEnvJs;

    return dotEnvKey;
  }

  function setApiKey(key) {
    try {
      const clean = String(key || "").trim();
      if (clean) localStorage.setItem(API_KEY_STORAGE, clean);
      else localStorage.removeItem(API_KEY_STORAGE);
      return clean;
    } catch (_) {
      return "";
    }
  }

  function hasApiKey() {
    return getApiKey().length > 0;
  }

  /**
   * Build the strictly grounded Gemini request payload.
   * IMPORTANT: Only electives where allowedProgram === studentProgram are ever included.
   */
  function buildPayload({
    userText,
    studentProgram,
    programsData,
    allElectives,
    mlScoredCourses,
    recentMessages
  }) {
    const validCodes = (programsData || []).map((p) => p.code);
    const activeProgramObj = (programsData || []).find(
      (p) => p.code.toLowerCase() === String(studentProgram || "").toLowerCase()
    ) || null;

    // Hard Pre-Filter: Gemini NEVER sees electives belonging to other degree programs
    const eligibleElectives = activeProgramObj
      ? (allElectives || []).filter(
        (e) => String(e.allowedProgram || "").toLowerCase() === activeProgramObj.code.toLowerCase()
      )
      : [];

    const mlHints = (mlScoredCourses || []).map((c) => ({
      subjectCode: c.subjectCode,
      tfIdfMatchPercent: c.matchPercent,
      matchedKeywords: c.matchedKeywords
    }));

    const systemPrompt = [
      "You are Zoey, a smart AI assistant AND University Elective Course Advisor.",
      "IDENTITY: Your name is Zoey. You are an AI elective assistant. If the user asks who you are, what you are, your name, or what you can do, set intent='greeting_or_chat', keep recommendedSubjectCodes as [], and answer in this spirit: \"" + PERSONA.identityReply + "\"",
      "Do not name any AI company, model, or vendor. If asked what model you run on, say you are Zoey, an AI elective assistant, and that you don't have details about the underlying model.",
      "TONE AND STYLE:",
      ...PERSONA.toneRules.map((r) => `- ${r}`),
      "DUAL-MODE OPERATING RULES:",
      "1. FREE GENERAL KNOWLEDGE MODE (intent = 'general_knowledge' or 'greeting_or_chat'):",
      "   - When the user asks general CS, AI, programming, career, or everyday questions (e.g., 'what is ai agents?', 'explain docker vs kubernetes', 'how do neural networks work?', or casual chat like 'hai'), answer FREELY, accurately, and helpfully using your full AI knowledge.",
      "   - You may use short paragraphs, **bold** terms, bullet points (- item), or inline `code`.",
      "   - Do NOT ask them to pick a degree program for general questions, and keep recommendedSubjectCodes as [].",
      "   - Do NOT set detectedProgramCode just because a general question mentions words like 'AI', 'security', or 'software' (only set detectedProgramCode if the user says THEY study/take that degree).",
      "2. STRICT UNIVERSITY ELECTIVE ADVISOR MODE (intent = 'ask_program' or 'course_answer'):",
      "   - Trigger this mode ONLY when the user asks about university electives, suitable subjects for their course, credit hours, syllabus details, or course recommendations.",
      "   - NEVER invent university subject codes, credit hours, or courses outside ELIGIBLE_ELECTIVES (sourced from data.json).",
      "   - Every degree program has strictly isolated electives; students CANNOT take electives from another degree program.",
      activeProgramObj
        ? `   - Active student program: ${activeProgramObj.code} (${activeProgramObj.name}). For university elective questions, ONLY recommend or cite courses in ELIGIBLE_ELECTIVES. If they ask to take an elective topic belonging to another program, politely explain it is restricted under ${activeProgramObj.code} and show what ${activeProgramObj.code} offers instead.`
        : `   - Active student program: NONE (valid codes: ${validCodes.join(", ")}). ONLY if the user asks about university electives/courses without stating their program, set intent='ask_program' and ask which degree program they are enrolled in.`,
      "   - Map everyday student wording semantically to ELIGIBLE_ELECTIVES (e.g., 'phone camera face unlock' -> Computer Vision) and return matching subjectCode(s) in recommendedSubjectCodes without repeating full card descriptions verbatim.",
      "",
      `DEGREE_PROGRAMS: ${JSON.stringify(programsData || [])}`,
      `ACTIVE_STUDENT_PROGRAM: ${activeProgramObj ? activeProgramObj.code : "NONE"}`,
      `ELIGIBLE_ELECTIVES: ${JSON.stringify(eligibleElectives)}`,
      `LOCAL_TFIDF_HINTS: ${JSON.stringify(mlHints)}`
    ].join("\n");

    const historyTurns = (recentMessages || []).slice(-6).map((m) => ({
      role: m.sender === "user" ? "user" : "model",
      parts: [{ text: String(m.text || "") }]
    }));

    const contents = [
      ...historyTurns,
      { role: "user", parts: [{ text: String(userText || "") }] }
    ];

    return {
      eligibleElectives,
      body: {
        systemInstruction: {
          parts: [{ text: systemPrompt }]
        },
        contents,
        generationConfig: {
          temperature: 0.25,
          responseMimeType: "application/json",
          responseSchema: RESPONSE_SCHEMA
        }
      }
    };
  }

  /**
   * Hard Post-Filter: Verify every recommended subjectCode belongs to eligibleElectives.
   */
  function verifyAndHydrateCourses(recommendedCodes, eligibleElectives, mlScoredCourses, semanticHighlights) {
    if (!Array.isArray(recommendedCodes) || recommendedCodes.length === 0) return [];

    const eligibleByCode = new Map(
      (eligibleElectives || []).map((e) => [e.subjectCode.toUpperCase(), e])
    );
    const mlByCode = new Map(
      (mlScoredCourses || []).map((c) => [c.subjectCode.toUpperCase(), c])
    );

    const verified = [];
    const seen = new Set();

    for (const rawCode of recommendedCodes) {
      const code = String(rawCode || "").trim().toUpperCase();
      if (!code || seen.has(code)) continue;
      const course = eligibleByCode.get(code);
      if (!course) continue; // Strips any hallucinated or cross-program code
      seen.add(code);

      const mlMatch = mlByCode.get(code);
      verified.push({
        ...course,
        matchPercent: mlMatch ? mlMatch.matchPercent : null,
        semanticMatch: !mlMatch,
        matchedKeywords: mlMatch?.matchedKeywords?.length
          ? mlMatch.matchedKeywords
          : (semanticHighlights || []).slice(0, 3)
      });
    }

    return verified;
  }

  async function callGemini(body, apiKey, model = DEFAULT_MODEL, externalSignal = null) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) controller.abort();
      else externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
    try {
      const payload = structuredClone(body);
      if (model.startsWith("gemini-4")) {
        payload.generationConfig = {
          ...payload.generationConfig,
          thinkingConfig: { thinkingLevel: "LOW" }
        };
      }

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal
      });

      if (res.status === 404 && model !== FALLBACK_MODEL) {
        clearTimeout(timer);
        return callGemini(body, apiKey, FALLBACK_MODEL, externalSignal);
      }

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(`Gemini HTTP ${res.status}: ${errText.slice(0, 180)}`);
      }

      const data = await res.json();
      const parts = data?.candidates?.[0]?.content?.parts || [];
      const answerPart = [...parts].reverse().find((p) => !p.thought && typeof p.text === "string");
      const rawText = answerPart?.text;
      if (!rawText) throw new Error("Empty Gemini candidate response");
      return JSON.parse(rawText);
    } finally {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
    }
  }

  /**
   * Main entry point for hybrid Semantic RAG over data.json.
   */
  async function askAdvisor({
    userText,
    studentProgram,
    programsData,
    allElectives,
    mlScoredCourses,
    recentMessages,
    signal = null
  }) {
    await dotEnvReady;
    const apiKey = getApiKey();
    if (!apiKey) return null;

    const validProgramCodes = new Set((programsData || []).map((p) => p.code.toUpperCase()));
    let resolvedProgram = studentProgram || null;

    let { eligibleElectives, body } = buildPayload({
      userText,
      studentProgram: resolvedProgram,
      programsData,
      allElectives,
      mlScoredCourses,
      recentMessages
    });

    let parsed = await callGemini(body, apiKey, DEFAULT_MODEL, signal);

    // If studentProgram was unknown and Gemini semantically detected it in the message,
    // lock in the program and re-run once with that program's eligible electives if needed.
    const detectedCode = String(parsed?.detectedProgramCode || "").trim().toUpperCase();
    if (!resolvedProgram && validProgramCodes.has(detectedCode)) {
      resolvedProgram = detectedCode;
      const secondPass = buildPayload({
        userText,
        studentProgram: resolvedProgram,
        programsData,
        allElectives,
        mlScoredCourses: [],
        recentMessages
      });
      eligibleElectives = secondPass.eligibleElectives;
      parsed = await callGemini(secondPass.body, apiKey, DEFAULT_MODEL, signal);
    } else if (validProgramCodes.has(detectedCode) && detectedCode !== String(resolvedProgram || "").toUpperCase()) {
      // Allow explicit program switch detected semantically
      resolvedProgram = detectedCode;
      const switchedPass = buildPayload({
        userText,
        studentProgram: resolvedProgram,
        programsData,
        allElectives,
        mlScoredCourses: [],
        recentMessages
      });
      eligibleElectives = switchedPass.eligibleElectives;
      parsed = await callGemini(switchedPass.body, apiKey, DEFAULT_MODEL, signal);
    }

    const courses =
      resolvedProgram && parsed.intent === "course_answer"
        ? verifyAndHydrateCourses(
          parsed.recommendedSubjectCodes,
          eligibleElectives,
          mlScoredCourses,
          parsed.semanticHighlights
        )
        : [];

    const needsProgramPills = parsed.intent === "ask_program" && !resolvedProgram;

    return {
      detectedProgram: resolvedProgram,
      intent: parsed.intent,
      reply: parsed.reply,
      courses: courses.length > 0 ? courses : null,
      quickReplies: needsProgramPills && !resolvedProgram
        ? (programsData || []).map((p) => `${p.code} — ${p.name}`)
        : null
    };
  }

  const ZoeyGenAI = {
    PERSONA,
    dotEnvReady,
    getApiKey,
    setApiKey,
    hasApiKey,
    buildPayload,
    verifyAndHydrateCourses,
    askAdvisor
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = ZoeyGenAI;
  }
  if (root) {
    root.ZoeyGenAI = ZoeyGenAI;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
