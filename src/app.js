(() => {
  const DATA_ENDPOINT = "./data/data.json"; // Swap to "/api/electives" when connecting a live database
  const ElectiveMLEngine = window.ElectiveMLEngine;
  const ZoeyGenAI = window.ZoeyGenAI;

  const SESSION_ID_KEY = "demo_session_id";
  const THEME_STORAGE_KEY = "zoey-color-scheme";
  const UI_PREFS_KEY = "zoey-ui-prefs-v1";

  // Prefix Trie for fast exact program keyword lookups
  class TrieNode {
    constructor() {
      this.children = Object.create(null);
      this.isEnd = false;
      this.nodeData = null;
    }
  }

  class KeywordTrie {
    constructor() {
      this.root = new TrieNode();
    }

    insert(word, nodeData) {
      const clean = String(word || "").toLowerCase().trim();
      if (!clean) return;
      let curr = this.root;
      for (const ch of clean) {
        if (!curr.children[ch]) {
          curr.children[ch] = new TrieNode();
        }
        curr = curr.children[ch];
      }
      curr.isEnd = true;
      curr.nodeData = nodeData;
    }

    search(word) {
      const clean = String(word || "").toLowerCase().trim();
      if (!clean) return null;
      let curr = this.root;
      for (const ch of clean) {
        if (!curr.children[ch]) return null;
        curr = curr.children[ch];
      }
      return curr.isEnd ? curr.nodeData : null;
    }
  }

  // Levenshtein distance helper + length-based typo thresholds
  function editDistance(a, b) {
    const s = String(a || "");
    const t = String(b || "");
    const m = s.length;
    const n = t.length;
    if (m === 0) return n;
    if (n === 0) return m;

    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;

    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const cost = s[i - 1] === t[j - 1] ? 0 : 1;
        dp[i][j] = Math.min(
          dp[i - 1][j] + 1,
          dp[i][j - 1] + 1,
          dp[i - 1][j - 1] + cost
        );
      }
    }
    return dp[m][n];
  }

  function maxAllowedTypos(len) {
    if (len <= 3) return 0;
    if (len <= 6) return 1;
    return 2;
  }

  function rawWords(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, " ")
      .split(/\s+/)
      .filter(Boolean);
  }

  const programTrie = new KeywordTrie();
  const mlEngine = new ElectiveMLEngine();
  let programsData = [];
  let electivesData = [];
  let kbLoaded = false;

  function initKnowledgeData(data) {
    programsData = data?.programs || [];
    electivesData = data?.electives || [];

    for (const prog of programsData) {
      programTrie.insert(prog.code.toLowerCase(), prog);
      for (const kw of prog.keywords || []) {
        programTrie.insert(kw.toLowerCase(), prog);
      }
    }
    kbLoaded = true;
    renderProjectsDirectory();
  }

  async function loadKnowledgeBase() {
    if (window.location.protocol === "http:" || window.location.protocol === "https:") {
      try {
        const response = await fetch(DATA_ENDPOINT);
        if (response.ok) {
          const data = await response.json();
          initKnowledgeData(data);
          return;
        }
      } catch (err) {
        console.warn("HTTP fetch unavailable; falling back to local ELECTIVE_DB:", err);
      }
    }

    if (window.ELECTIVE_DB) {
      initKnowledgeData(window.ELECTIVE_DB);
    }
  }

  function isGeneralConceptQuery(userText) {
    const trimmed = String(userText || "").trim();
    const conceptStart = /^(what\s+(is|are)|how\s+(do|does|to|can)|why\s+(do|does|is|are)|explain|define|difference\s+between|tell\s+me\s+what)\b/i;
    const courseIntent = /\b(i\s*am|im|i'm|my|study|studying|student|course|courses|elective|electives|subject|subjects|program|degree|major|enrolled|suitable|take|taking|cs-ai|cs-sec|swe\d|csf\d|css\d)\b/i;
    return conceptStart.test(trimmed) && !courseIntent.test(trimmed);
  }

  function detectProgramRaw(userText) {
    const prevBot = [...messages].reverse().find((m) => m.sender === "bot");
    const prevAskedProgram = Boolean(prevBot?.quickReplies?.length);
    if (!prevAskedProgram && isGeneralConceptQuery(userText)) {
      return null;
    }

    const words = rawWords(userText);
    const candidates = [];

    for (let i = 0; i < words.length; i++) {
      candidates.push(words[i]);
      if (i + 1 < words.length) candidates.push(`${words[i]} ${words[i + 1]}`);
      if (i + 2 < words.length) candidates.push(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
    }

    // 1. Exact Prefix Trie lookup
    for (const cand of candidates) {
      const exact = programTrie.search(cand);
      if (exact) return { program: exact, matchedPhrase: cand, viaTypo: false };
    }

    // 2. Typo-tolerant Levenshtein lookup
    let best = null;
    for (const cand of candidates) {
      for (const prog of programsData) {
        const allKeys = [prog.code.toLowerCase(), ...(prog.keywords || []).map((k) => k.toLowerCase())];
        for (const kw of allKeys) {
          const limit = Math.min(maxAllowedTypos(cand.length), maxAllowedTypos(kw.length));
          if (limit === 0) continue;
          const dist = editDistance(cand, kw);
          if (dist > 0 && dist <= limit) {
            if (!best || dist < best.dist) {
              best = { program: prog, matchedPhrase: cand, viaTypo: true, dist };
            }
          }
        }
      }
    }
    return best;
  }

  // Lay keywords (e.g. "website", "apps") can belong to another program. Once a program is set,
  // only switch when the student states it explicitly or sends the program code.
  const SWITCH_INTENT = /\b(switch|change|i\s*am|i'm|im|my\s+(program|degree|major|course)|enrolled|studying|student|major|degree|track|stream)\b/i;

  function detectProgram(userText) {
    const result = detectProgramRaw(userText);
    if (!result || !studentProgram || result.program.code === studentProgram) return result;
    const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
    const isCodeOnly = norm(result.matchedPhrase) === norm(result.program.code);
    return isCodeOnly || SWITCH_INTENT.test(userText) ? result : null;
  }

  // A different program was named but the guard above blocked the switch. Returns that program so
  // getBotResponse can offer the switch instead of failing silently.
  function detectBlockedSwitch(userText) {
    if (!studentProgram) return null;
    const raw = detectProgramRaw(userText);
    if (!raw || raw.program.code === studentProgram) return null;
    return detectProgram(userText) ? null : raw.program;
  }

  // Builds the "switch programs?" reply, or returns null when no other program is named.
  function buildSwitchOffer(userText) {
    // Preset follow-up labels belong to the current program, so never treat them as a switch.
    if (FOLLOW_UP_PRESETS.has(String(userText || "").trim().toLowerCase())) return null;
    const other = detectBlockedSwitch(userText);
    if (!other) return null;
    pendingSwitch = { code: other.code, query: extractInterestQuery(userText, { program: other, matchedPhrase: "" }) };
    return {
      reply: `That sounds like ${other.name} (${other.code}), but you're set to ${studentProgram}. Do you want to switch programs?`,
      method: `Program Switch Offer (${studentProgram} \u2192 ${other.code})`,
      courses: null,
      quickReplies: [`Switch to ${other.code}`, `Stay in ${studentProgram}`]
    };
  }

  const SWITCH_LABEL_RE = /^switch to ([a-z0-9-]+)$/i;
  const STAY_LABEL_RE = /^stay in ([a-z0-9-]+)$/i;
  // Holds the question that triggered a switch offer so it can be answered after the user accepts.
  let pendingSwitch = null;

  // Follow-up question shown when nothing matches. Each label is sent back as the user's message
  // and extractInterestQuery() swaps it for the preset query. Labels must be unique and contain no em dash.
  const SHOW_ALL_LABEL = "Show me all my electives";
  const FOLLOW_UP_OPTIONS = {
    "CS-AI": [
      { label: "Robots, drones and self-driving cars", query: "robot drone autonomous self driving robotics" },
      { label: "Chatbots, voice assistants and translation", query: "chatbot voice assistant translation language nlp" },
      { label: "Faces, photos and cameras", query: "face photo camera image recognition vision" },
      { label: "Predicting things from examples", query: "predict prediction learn examples machine learning recommendation" },
      { label: "Charts and finding patterns in numbers", query: "data charts statistics numbers patterns analytics" }
    ],
    "CS-SEC": [
      { label: "Hacking legally to find weak spots", query: "ethical hacking penetration testing weakness vulnerability" },
      { label: "Investigating cyber crimes", query: "forensics investigation evidence detective crime" },
      { label: "Protecting wifi and company networks", query: "network firewall wifi protect defend attackers" },
      { label: "Secret codes and private chats", query: "encryption secret codes privacy cryptography" },
      { label: "Viruses and ransomware", query: "malware virus ransomware trojan" }
    ],
    SE: [
      { label: "Putting apps online for many users", query: "deploy cloud server online devops scale" },
      { label: "Making phone apps", query: "mobile phone app android ios" },
      { label: "Planning big systems like banks", query: "architecture system design enterprise database api" },
      { label: "Making websites", query: "website web frontend html css javascript" },
      { label: "Making video games", query: "video game unity 3d characters levels" }
    ]
  };
  const FOLLOW_UP_PRESETS = new Map(
    Object.values(FOLLOW_UP_OPTIONS).flat().map((o) => [o.label.toLowerCase(), o.query])
  );

  function extractInterestQuery(userText, detected) {
    const preset = FOLLOW_UP_PRESETS.get(String(userText || "").trim().toLowerCase());
    if (preset) return preset;

    const EXTRA_FILLER = new Set([
      "am", "im", "interested", "looking", "enjoy", "love", "into", "good", "best",
      "recommend", "suggest", "please", "any", "show", "list", "all", "tell",
      "student", "program", "degree", "major", "enrolled"
    ]);
    let tokens = mlEngine.tokenize(userText).filter((t) => !EXTRA_FILLER.has(t));

    // Only strip words that name the program itself. Stripping every program keyword would
    // delete useful interest words such as "website", "hacking" or "robot".
    if (detected) {
      const progStop = new Set([
        ...rawWords(detected.program.code),
        ...rawWords(detected.matchedPhrase),
        ...rawWords(detected.program.name)
      ]);
      tokens = tokens.filter((t) => !progStop.has(t));
    } else if (studentProgram) {
      tokens = tokens.filter((t) => !rawWords(studentProgram).includes(t));
    }

    return tokens.join(" ");
  }

  // Per-session localStorage persistence
  function getOrCreateSessionId() {
    let id = localStorage.getItem(SESSION_ID_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(SESSION_ID_KEY, id);
    }
    return id;
  }

  const getHistoryKey = (id) => `chat_history_${id}`;
  const getProgramKey = (id) => `student_program_${id}`;

  function loadSessionHistory(id) {
    try {
      const parsed = JSON.parse(localStorage.getItem(getHistoryKey(id)) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  const chatStoreApi = window.ZoeyChatStore || null;
  const chatStore = chatStoreApi?.store || null;

  function saveSessionHistory(id, list) {
    try {
      localStorage.setItem(getHistoryKey(id), JSON.stringify(list));
    } catch (_) { }
    chatStore?.upsertFromMessages(id, list, loadStudentProgram(id));
  }

  function loadStudentProgram(id) {
    try {
      return localStorage.getItem(getProgramKey(id)) || null;
    } catch (_) {
      return null;
    }
  }

  function saveStudentProgram(id, code) {
    try {
      if (code) localStorage.setItem(getProgramKey(id), code);
      else localStorage.removeItem(getProgramKey(id));
    } catch (_) { }
    chatStore?.upsertFromMessages(id, loadSessionHistory(id), code || null);
  }

  let sessionId = getOrCreateSessionId();
  chatStore?.migrateLegacy(sessionId);
  let messages = loadSessionHistory(sessionId);
  let studentProgram = loadStudentProgram(sessionId);
  let currentView = messages.length > 0 ? "chat" : "landing";
  // True while the open conversation was reopened from Recents. Such a chat shows no nav indicator;
  // only its Recents row is highlighted.
  let viewingSavedChat = false;
  let selectedModel = "zoey Sonnet";
  let sidebarCollapsed = false;
  let attachedFiles = [];
  let activeTools = new Set(["Code Execution", "Artifacts"]);
  let isThinking = false;
  let thinkingStatusText = "thinking...";
  let thinkingTimers = [];
  let thinkingRunId = 0;
  let activeAbortController = null;
  let activeMinDelayResolve = null;
  let typewriterTimer = null;

  const THINKING_TOTAL_MS = 15000;
  const THINKING_STAGE_MS = 1500;
  const THINKING_STAGES = [
    "thinking...",                          // 0s-1.5s
    "zoey is thinking...",                  // 1.5s-3s
    "zoey think zoey know what is the best", // 3s-4.5s
    "connecting the dots for you...",       // 4.5s-6s
    "sprinkling a little magic dust...",    // 6s-7.5s
    "try to connect all neurons...",       // 7.5s-9s
    "polishing the sweetest answer...",     // 9s-10.5s
    "wrapping it with a tiny bow...",       // 10.5s-12s
    "tasting it for extra yumminess...",    // 12s-13.5s
    "almost ready, hang tight!"             // 13.5s-15s
  ];

  function clearThinkingTimers() {
    thinkingTimers.forEach((id) => clearTimeout(id));
    thinkingTimers = [];
  }

  function updateThinkingStatus(newText) {
    thinkingStatusText = newText;
    const pill = document.getElementById("thinking-status-pill");
    if (!pill) return;
    pill.textContent = newText;
    pill.style.animation = "none";
    void pill.offsetWidth;
    pill.style.animation = "";
  }

  try {
    const prefs = JSON.parse(localStorage.getItem(UI_PREFS_KEY) || "{}");
    if (prefs.selectedModel) selectedModel = prefs.selectedModel;
    if (typeof prefs.sidebarCollapsed === "boolean") sidebarCollapsed = prefs.sidebarCollapsed;
  } catch (_) { }

  function savePrefs() {
    try {
      localStorage.setItem(UI_PREFS_KEY, JSON.stringify({ selectedModel, sidebarCollapsed }));
    } catch (_) { }
  }

  // Existing Zoey AI DOM selectors
  const appShell = document.getElementById("app-shell");
  const sidebarToggle = document.getElementById("sidebar-toggle");
  const sidebarToggleIcon = document.getElementById("sidebar-toggle-icon");
  const mobileSidebarOpen = document.getElementById("mobile-sidebar-open");
  const headerMenuBtn = document.getElementById("header-menu-btn");
  const headerMenuIcon = document.getElementById("header-menu-icon");
  const sidebarBackdrop = document.getElementById("sidebar-backdrop");
  const sidebarEl = document.getElementById("sidebar");
  // Matches the 720px phone breakpoint in styles.css. Drawer state is not persisted.
  const phoneMq = window.matchMedia("(max-width: 720px)");
  let phoneSidebarOpen = false;
  const brandHome = document.getElementById("brand-home");
  const recentsList = document.getElementById("recents-list");
  const topHeader = document.getElementById("top-header");
  const headerTitle = document.getElementById("header-title");
  const shareBtn = document.getElementById("share-btn");
  const exportPdfBtn = document.getElementById("export-pdf-btn");
  const viewportBadge = document.getElementById("viewport-badge");
  const programBadge = document.getElementById("program-badge");

  const views = {
    landing: document.getElementById("view-landing"),
    chat: document.getElementById("view-chat"),
    projects: document.getElementById("view-projects"),
    artifacts: document.getElementById("view-artifacts")
  };

  const landingComposerSlot = document.getElementById("landing-composer-slot");
  const chatComposerSlot = document.getElementById("chat-composer-slot");
  const messagesScroll = document.getElementById("messages-scroll");
  const messagesColumn = document.getElementById("messages-column");
  const projectsGrid = document.getElementById("projects-grid");
  const artifactsGrid = document.getElementById("artifacts-grid");
  const toastEl = document.getElementById("toast");

  const composerTpl = document.getElementById("composer-template");
  landingComposerSlot.appendChild(composerTpl.content.cloneNode(true));

  const chatForm = document.getElementById("chat-form");
  const chatInput = document.getElementById("chat-input");
  const sendBtn = document.getElementById("send-btn");
  const attachBtn = document.getElementById("attach-btn");
  const fileInput = document.getElementById("file-input");
  const composerChips = document.getElementById("composer-chips");
  const modelLabel = document.getElementById("model-label");
  const modelPopover = document.getElementById("model-popover");
  const toolsPopover = document.getElementById("tools-popover");
  const profilePopover = document.getElementById("profile-popover");
  const geminiApiKeyInput = document.getElementById("gemini-api-key-input");
  const saveApiKeyBtn = document.getElementById("save-api-key-btn");
  const clearApiKeyBtn = document.getElementById("clear-api-key-btn");
  const genaiStatusBadge = document.getElementById("genai-status-badge");

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2200);
  }

  function updateViewportBadge() {
    if (viewportBadge) {
      viewportBadge.textContent = `${window.innerWidth} Ã— ${window.innerHeight}`;
    }
  }

  function updateProgramBadge() {
    if (!programBadge) return;
    if (studentProgram) {
      programBadge.textContent = `Program: ${studentProgram}`;
      programBadge.hidden = false;
    } else {
      programBadge.textContent = "";
      programBadge.hidden = true;
    }
  }

  function detectSmallTalk(userText) {
    return window.SmallTalkCache ? window.SmallTalkCache.matchIntent(userText) : null;
  }

  function buildSmallTalkResponse(intent) {
    const cached = window.SmallTalkCache.getReply(intent, { program: studentProgram });
    return {
      reply: cached.reply,
      method: `Small-Talk Cache \u2022 ${intent}`,
      courses: null,
      quickReplies: cached.askProgram ? programsData.map((p) => `${p.code} \u2014 ${p.name}`) : null
    };
  }

  function getBotResponse(userText, preDetected = undefined, preRanked = undefined) {
    // Small talk (greeting, farewell, identity, thanks) never changes the saved program.
    const smallTalk = detectSmallTalk(userText);
    if (smallTalk) return buildSmallTalkResponse(smallTalk);

    const detected = preDetected !== undefined ? preDetected : detectProgram(userText);
    if (detected) {
      studentProgram = detected.program.code;
      saveStudentProgram(sessionId, studentProgram);
      updateProgramBadge();
    }
    // Program Guardrail: ask for degree program first
    if (!studentProgram) {
      return {
        reply: "Which degree program are you enrolled in? Select your program below so I can strictly filter electives you are eligible to take:",
        method: "Program Guardrail",
        courses: null,
        quickReplies: programsData.map((p) => `${p.code} — ${p.name}`)
      };
    }

    const activeProg = programsData.find((p) => p.code === studentProgram);
    const eligible = electivesData.filter(
      (e) => e.allowedProgram.toLowerCase() === studentProgram.toLowerCase()
    );
    const trimmedText = String(userText || "").trim();

    // Any time the text names a different program than the saved one, offer the switch.
    if (!detected) {
      const offer = buildSwitchOffer(userText);
      if (offer) return offer;
    }

    // User declined the switch offer: stay on the current program.
    if (STAY_LABEL_RE.test(trimmedText)) {
      pendingSwitch = null;
      const options = (FOLLOW_UP_OPTIONS[studentProgram] || []).map((o) => o.label);
      return {
        reply: `Okay, staying in ${studentProgram}. What are you interested in?`,
        method: `Follow-up Question (${studentProgram})`,
        courses: null,
        quickReplies: [...options, SHOW_ALL_LABEL]
      };
    }

    let interestQuery = extractInterestQuery(userText, detected);

    // User accepted the switch offer: answer the question that triggered it.
    if (detected && SWITCH_LABEL_RE.test(trimmedText) && pendingSwitch?.code === detected.program.code) {
      interestQuery = pendingSwitch.query;
    }
    if (detected) pendingSwitch = null;

    // Mode 1: General question / program just selected -> list all eligible courses
    if (!interestQuery) {
      return {
        reply: `Here are the eligible electives for ${studentProgram} (${activeProg ? activeProg.name : studentProgram}). Which topics, tools, or career paths do you enjoy most?`,
        method: `Rule Filter (${studentProgram}) â€¢ Eligible Catalog`,
        courses: eligible.map((c) => ({ ...c, matchPercent: null, matchedKeywords: [] })),
        quickReplies: null
      };
    }

    // Mode 2: Interest-based TF-IDF + Cosine Similarity ranking
    const ranked = preRanked !== undefined
      ? preRanked
      : mlEngine.recommend(electivesData, studentProgram, interestQuery, 3);

    if (ranked.length === 0) {
      const options = (FOLLOW_UP_OPTIONS[studentProgram] || []).map((o) => o.label);
      return {
        reply: `I couldn't quite place that one. Which of these sounds most like you? Pick one, or ask me in your own words.`,
        method: `Follow-up Question (${studentProgram})`,
        courses: null,
        quickReplies: [...options, SHOW_ALL_LABEL]
      };
    }

    return {
      reply: `Based on your interest in "${interestQuery}", here are your top ${studentProgram} elective matches:`,
      method: `Rule Filter (${studentProgram}) + TF-IDF Cosine ML`,
      courses: ranked,
      quickReplies: null
    };
  }

  async function resolveHybridBotResponse(userText, signal = null) {
    // Small-talk cache: answer instantly, no Gemini call.
    if (detectSmallTalk(userText)) return getBotResponse(userText);

    const detected = detectProgram(userText);
    if (detected) {
      studentProgram = detected.program.code;
      saveStudentProgram(sessionId, studentProgram);
      updateProgramBadge();
    }

    // Offer the program switch before Gemini or ML so it appears every time.
    if (!detected && studentProgram && buildSwitchOffer(userText)) {
      return getBotResponse(userText, null, []);
    }

    const interestQuery = extractInterestQuery(userText, detected);
    const mlRanked = studentProgram && interestQuery
      ? mlEngine.recommend(electivesData, studentProgram, interestQuery, 3)
      : [];

    if (ZoeyGenAI?.dotEnvReady) {
      await ZoeyGenAI.dotEnvReady;
    }

    if (ZoeyGenAI && ZoeyGenAI.hasApiKey()) {
      try {
        const genResult = await ZoeyGenAI.askAdvisor({
          userText,
          studentProgram,
          programsData,
          allElectives: electivesData,
          mlScoredCourses: mlRanked,
          recentMessages: messages.slice(0, -1),
          signal
        });

        if (genResult) {
          if (genResult.detectedProgram && genResult.detectedProgram !== studentProgram) {
            studentProgram = genResult.detectedProgram;
            saveStudentProgram(sessionId, studentProgram);
            updateProgramBadge();
          }

          let method;
          if (genResult.intent === "general_knowledge") {
            method = "Gemini AI Agent â€¢ General Knowledge";
          } else if (genResult.intent === "greeting_or_chat") {
            method = "Gemini Conversational Agent";
          } else if (!studentProgram || genResult.intent === "ask_program") {
            method = "Gemini Advisor â€¢ Program Guardrail";
          } else {
            const hasTfIdfOverlap = (genResult.courses || []).some(
              (c) => typeof c.matchPercent === "number"
            );
            method = hasTfIdfOverlap
              ? `Gemini RAG + TF-IDF Cosine ML (${studentProgram})`
              : `Gemini Semantic RAG + Rule Filter (${studentProgram})`;
          }

          return {
            reply: genResult.reply,
            method,
            courses: genResult.courses,
            quickReplies: genResult.quickReplies
          };
        }
      } catch (err) {
        if (err?.name === "AbortError" || signal?.aborted) {
          return { aborted: true };
        }
        console.warn("Gemini Semantic RAG failed; falling back to local ML:", err);
        showToast("Gemini API unavailable — used offline ML fallback");
      }
    }

    return getBotResponse(userText, detected, mlRanked);
  }

  function stopActiveResponse() {
    thinkingRunId += 1;
    clearThinkingTimers();
    activeAbortController?.abort();
    activeAbortController = null;
    activeMinDelayResolve?.();
    activeMinDelayResolve = null;
    clearInterval(typewriterTimer);
    typewriterTimer = null;
    isThinking = false;
    thinkingStatusText = THINKING_STAGES[0];
  }

  // Start a fresh chat. The previous chat stays saved (it is in the chat index);
  // only an empty, never-indexed session is cleaned up.
  function resetSessionToNewChat() {
    stopActiveResponse();
    const oldId = localStorage.getItem(SESSION_ID_KEY);
    const oldIsSaved = oldId && chatStore?.listChats().some((c) => c.id === oldId);
    if (oldId && !oldIsSaved) {
      localStorage.removeItem(getHistoryKey(oldId));
      localStorage.removeItem(getProgramKey(oldId));
    }
    localStorage.removeItem(SESSION_ID_KEY);
    sessionId = getOrCreateSessionId();
    messages = [];
    studentProgram = null;
    attachedFiles = [];
    currentView = "landing";
    viewingSavedChat = false;
    chatInput.value = "";
    updateProgramBadge();
    render();
  }

  function openChat(id) {
    const chat = chatStore?.loadChat(id);
    if (!chat) {
      showToast("That chat could not be opened");
      render();
      return;
    }
    viewingSavedChat = true;
    if (id === sessionId && messages.length > 0) {
      currentView = "chat";
      render();
      return;
    }
    stopActiveResponse();
    try {
      localStorage.setItem(SESSION_ID_KEY, id);
    } catch (_) { }
    sessionId = id;
    messages = chat.messages;
    studentProgram = chat.program;
    attachedFiles = [];
    chatInput.value = "";
    currentView = "chat";
    updateProgramBadge();
    render();
  }

  async function deleteChatById(id) {
    const entry = chatStore?.listChats().find((c) => c.id === id);
    const label = entry?.title || "this chat";
    const shortLabel = label.length > 40 ? `${label.slice(0, 39)}…` : label;
    const confirmed = window.ZoeyAlertDialog
      ? await window.ZoeyAlertDialog.confirm({
        title: `Delete "${shortLabel}"?`,
        description: "This permanently removes this conversation from your chat history and cannot be undone.",
        cancelLabel: "Cancel",
        actionLabel: "Delete",
        variant: "destructive"
      })
      : window.confirm(`Delete "${label}"? This cannot be undone.`);
    if (!confirmed) return;
    chatStore?.deleteChat(id);
    if (id === sessionId) {
      resetSessionToNewChat();
    } else {
      render();
    }
    showToast("Chat deleted");
  }

  // The PDF holds the conversation as pretty-printed JSON, in monospace text.
  async function exportChatPdf(id) {
    const jsonText = chatStore?.exportJsonText(id);
    if (!jsonText) {
      showToast("Nothing to export yet");
      return;
    }
    const JsPdf = window.jspdf?.jsPDF;
    if (!JsPdf) {
      showToast("PDF library did not load. Run npm install and reload.");
      return;
    }
    const entry = chatStore.listChats().find((c) => c.id === id);
    if (window.ZoeyAlertDialog) {
      const shortTitle = entry?.title
        ? (entry.title.length > 36 ? `${entry.title.slice(0, 35)}…` : entry.title)
        : "this conversation";
      const confirmed = await window.ZoeyAlertDialog.confirm({
        title: "Export conversation as PDF?",
        description: `Downloads "${shortTitle}" as a formatted PDF file to your device.`,
        cancelLabel: "Cancel",
        actionLabel: "Export PDF",
        variant: "default"
      });
      if (!confirmed) return;
    }
    const doc = new JsPdf({ unit: "pt", format: "a4" });
    const margin = 40;
    const fontSize = 8.5;
    const lineHeight = 11;
    const maxChars = Math.floor((doc.internal.pageSize.getWidth() - margin * 2) / (fontSize * 0.6));
    const linesPerPage = Math.floor((doc.internal.pageSize.getHeight() - margin * 2) / lineHeight);
    const lines = chatStoreApi.wrapLines(jsonText, maxChars);

    doc.setFont("courier", "normal");
    doc.setFontSize(fontSize);
    for (let start = 0; start < lines.length; start += linesPerPage) {
      if (start > 0) doc.addPage();
      doc.text(lines.slice(start, start + linesPerPage), margin, margin + fontSize, { baseline: "alphabetic", lineHeightFactor: lineHeight / fontSize });
    }

    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    doc.save(`zoey-chat-${chatStoreApi.slugify(entry?.title)}-${stamp}.pdf`);
    showToast("Chat exported as PDF");
  }

  function setView(viewName) {
    if (viewName === "new") {
      resetSessionToNewChat();
      return;
    }
    if (viewName === "chats") {
      currentView = messages.length > 0 ? "chat" : "landing";
    } else {
      currentView = viewName;
    }
    render();
  }

  function render() {
    // Phone (<=720px): the sidebar is an off-canvas drawer opened from the header menu button,
    // so the desktop collapsed (rail) state does not apply there.
    const phone = phoneMq.matches;
    if (!phone) phoneSidebarOpen = false;
    const drawerOpen = phone && phoneSidebarOpen;
    appShell.classList.toggle("is-sidebar-collapsed", !phone && Boolean(sidebarCollapsed));
    appShell.classList.toggle("is-sidebar-overlay", drawerOpen);
    if (sidebarBackdrop) sidebarBackdrop.hidden = !drawerOpen;
    headerMenuBtn?.setAttribute("aria-expanded", String(drawerOpen));
    headerMenuBtn?.setAttribute("aria-label", drawerOpen ? "Close sidebar" : "Open sidebar");
    if (headerMenuIcon) headerMenuIcon.textContent = drawerOpen ? "close" : "menu";
    sidebarToggle?.setAttribute("aria-expanded", String(!sidebarCollapsed));
    sidebarToggle?.setAttribute("aria-label", sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar");
    if (sidebarToggleIcon) {
      sidebarToggleIcon.textContent = sidebarCollapsed ? "menu" : "menu_open";
    }
    if (mobileSidebarOpen) mobileSidebarOpen.hidden = !sidebarCollapsed;
    updateProgramBadge();

    document.querySelectorAll(".nav-item").forEach((btn) => {
      // Exactly one nav item is active: the one for the page being displayed.
      // The new-chat screen ("landing") belongs to New; an open conversation belongs to Chats.
      const activeNav = currentView === "landing"
        ? "new"
        : currentView === "chat"
          ? (viewingSavedChat ? null : "chats")
          : currentView;
      const isActivePage = btn.dataset.view === activeNav;
      btn.classList.toggle("is-active", isActivePage);
      if (isActivePage) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });

    Object.entries(views).forEach(([key, el]) => {
      el.hidden = key !== currentView;
    });

    if (currentView === "landing") {
      if (!landingComposerSlot.contains(chatForm)) {
        landingComposerSlot.appendChild(chatForm);
      }
      chatInput.placeholder = "How can I help you today?";
      if (headerTitle) headerTitle.hidden = true;
      topHeader?.classList.remove("has-divider");
    } else if (currentView === "chat") {
      if (!chatComposerSlot.contains(chatForm)) {
        chatComposerSlot.appendChild(chatForm);
      }
      chatInput.placeholder = "Reply to zoey...";
      const firstUser = messages.find((m) => m.sender === "user");
      if (headerTitle) {
        headerTitle.textContent = firstUser ? firstUser.text.slice(0, 60) : "Elective Recommendation";
        headerTitle.hidden = false;
      }
      topHeader?.classList.add("has-divider");
      renderMessages();
    } else {
      if (headerTitle) headerTitle.hidden = true;
      topHeader?.classList.add("has-divider");
      if (currentView === "projects") renderProjectsDirectory();
      if (currentView === "artifacts") renderArtifactsDirectory();
    }

    if (exportPdfBtn) {
      exportPdfBtn.hidden = !(currentView === "chat" && messages.length > 0);
    }

    if (modelLabel) modelLabel.textContent = selectedModel;
    renderRecents();
    renderComposerChips();
    updateSendButtonState();
    syncThemeButtons();
  }

  function renderRecents() {
    recentsList.innerHTML = "";
    const chats = chatStore?.listChats() || [];
    chats.forEach((chat) => {
      // A Recents row is the indicator only for a chat reopened from Recents; a new chat uses the Chats nav item.
      const isActiveChat = currentView === "chat" && viewingSavedChat && chat.id === sessionId;
      const row = document.createElement("div");
      row.className = "recent-row";
      row.setAttribute("role", "listitem");

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "recent-item" + (isActiveChat ? " is-active" : "");
      if (isActiveChat) btn.setAttribute("aria-current", "page");
      const span = document.createElement("span");
      span.className = "recent-title";
      span.textContent = chat.title;
      btn.title = chat.title;
      btn.appendChild(span);
      btn.addEventListener("click", () => openChat(chat.id));

      const del = document.createElement("button");
      del.type = "button";
      del.className = "recent-delete";
      del.ariaLabel = `Delete chat: ${chat.title}`;
      del.title = "Delete chat";
      del.innerHTML = `<span class="material-symbols-outlined">delete</span>`;
      del.addEventListener("click", () => deleteChatById(chat.id));

      row.append(btn, del);
      recentsList.appendChild(row);
    });
  }

  function renderComposerChips() {
    composerChips.innerHTML = "";
    const items = [];
    attachedFiles.forEach((file, idx) => {
      items.push({
        label: file.name,
        icon: "attach_file",
        onRemove: () => {
          attachedFiles.splice(idx, 1);
          renderComposerChips();
          updateSendButtonState();
        }
      });
    });
    if (activeTools.has("Web Search")) {
      items.push({
        label: "Web Search",
        icon: "public",
        onRemove: () => {
          activeTools.delete("Web Search");
          const cb = toolsPopover?.querySelector('input[data-tool="Web Search"]');
          if (cb) cb.checked = false;
          renderComposerChips();
        }
      });
    }

    if (items.length === 0) {
      composerChips.hidden = true;
      return;
    }

    composerChips.hidden = false;
    items.forEach((item) => {
      const chip = document.createElement("span");
      chip.className = "composer-chip";
      chip.innerHTML = `<span class="material-symbols-outlined" style="font-size:14px">${item.icon}</span>`;
      const text = document.createElement("span");
      text.textContent = item.label;
      const rm = document.createElement("button");
      rm.type = "button";
      rm.ariaLabel = `Remove ${item.label}`;
      rm.innerHTML = `<span class="material-symbols-outlined" style="font-size:14px">close</span>`;
      rm.addEventListener("click", item.onRemove);
      chip.append(text, rm);
      composerChips.appendChild(chip);
    });
  }

  function buildCourseCardsElement(courses, animate = false) {
    const wrap = document.createElement("div");
    wrap.style.display = "flex";
    wrap.style.flexDirection = "column";
    wrap.style.gap = "10px";
    wrap.style.marginTop = "12px";

    const supportsSiblingIndex =
      typeof CSS !== "undefined" &&
      typeof CSS.supports === "function" &&
      CSS.supports("transition-delay: calc(sibling-index() * 0.1s)");

    courses.forEach((c, index) => {
      const card = document.createElement("div");
      card.className = animate ? "code-card course-card-fade" : "code-card";
      if (animate && !supportsSiblingIndex) {
        card.style.setProperty("--sibling-index", index + 1);
      }
      card.style.marginTop = "0";

      const header = document.createElement("div");
      header.className = "code-card-header";

      const left = document.createElement("span");
      left.innerHTML = `<strong>${escapeHtml(c.subjectCode)}</strong> &bull; ${escapeHtml(c.credits)} Credits`;
      header.appendChild(left);

      const body = document.createElement("div");
      body.style.padding = "12px 16px";
      body.style.display = "flex";
      body.style.flexDirection = "column";
      body.style.gap = "6px";

      const title = document.createElement("div");
      title.style.fontWeight = "600";
      title.style.fontSize = "15px";
      title.textContent = c.title;

      const desc = document.createElement("div");
      desc.style.fontSize = "13.5px";
      desc.style.color = "var(--text-variant)";
      desc.textContent = c.description;

      body.append(title, desc);

      card.append(header, body);
      wrap.appendChild(card);
    });

    return wrap;
  }

  function renderRichMarkdownInto(container, rawText) {
    const segments = String(rawText || "").split(/```(\w*)\n?([\s\S]*?)```/g);
    for (let i = 0; i < segments.length; i += 3) {
      const prose = segments[i];
      if (prose && prose.trim()) {
        const escaped = escapeHtml(prose);
        const lines = escaped.split(/\r?\n/);
        let html = "";
        let inList = false;

        for (const line of lines) {
          const inline = line
            .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
            .replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');
          const listMatch = inline.match(/^\s*[-*â€¢]\s+(.*)$/);
          if (listMatch) {
            if (!inList) {
              html += "<ul>";
              inList = true;
            }
            html += `<li>${listMatch[1]}</li>`;
          } else {
            if (inList) {
              html += "</ul>";
              inList = false;
            }
            if (inline.trim()) {
              html += `<p>${inline}</p>`;
            }
          }
        }
        if (inList) html += "</ul>";
        const proseDiv = document.createElement("div");
        proseDiv.innerHTML = html;
        while (proseDiv.firstChild) {
          container.appendChild(proseDiv.firstChild);
        }
      }

      if (i + 2 < segments.length) {
        const lang = segments[i + 1] || "code";
        const codeContent = (segments[i + 2] || "").replace(/\n$/, "");
        const card = document.createElement("div");
        card.className = "code-card";
        const hdr = document.createElement("div");
        hdr.className = "code-card-header";
        const lbl = document.createElement("span");
        lbl.textContent = lang;
        const cpBtn = document.createElement("button");
        cpBtn.type = "button";
        cpBtn.className = "copy-code-btn";
        cpBtn.innerHTML = `<span class="material-symbols-outlined">content_copy</span><span>Copy</span>`;
        cpBtn.addEventListener("click", () => {
          navigator.clipboard?.writeText(codeContent);
          cpBtn.querySelector("span:last-child").textContent = "Copied";
          setTimeout(() => {
            cpBtn.querySelector("span:last-child").textContent = "Copy";
          }, 1500);
        });
        hdr.append(lbl, cpBtn);
        const pre = document.createElement("pre");
        const code = document.createElement("code");
        code.textContent = codeContent;
        pre.appendChild(code);
        card.append(hdr, pre);
        container.appendChild(card);
      }
    }
  }

  function getAvatarForProgram(programCode) {
    switch (String(programCode || "").toUpperCase()) {
      case "CS-AI":
        return "./assets/images/ai.png";
      case "SE":
        return "./assets/images/SE.png";
      case "CS-SEC":
        return "./assets/images/cyber.png";
      default:
        return "./assets/images/bot.png";
    }
  }

  function createBotRowElement(msg, isLatest = false, isStreamingPreview = false) {
    const row = document.createElement("div");
    row.className = "msg-ai-row";

    const avatar = document.createElement("div");
    avatar.className = "msg-ai-avatar";
    const avatarSrc = getAvatarForProgram(msg.programCode);
    avatar.innerHTML = `<img src="${avatarSrc}" alt="zoey" class="msg-ai-avatar-img">`;

    const body = document.createElement("div");
    body.className = "msg-ai-body";

    const textEl = document.createElement("div");
    textEl.className = "msg-ai-text";
    if (msg.isCancelled) {
      const cancelP = document.createElement("p");
      cancelP.className = "msg-cancelled-note";
      cancelP.textContent = msg.text;
      textEl.appendChild(cancelP);
      body.appendChild(textEl);
      row.append(avatar, body);
      return { row, p: cancelP };
    }
    let p = null;
    if (isStreamingPreview) {
      p = document.createElement("p");
      p.style.whiteSpace = "pre-wrap";
      p.textContent = msg.text;
      textEl.appendChild(p);
    } else {
      renderRichMarkdownInto(textEl, msg.text);
    }
    body.appendChild(textEl);

    if (Array.isArray(msg.courses) && msg.courses.length > 0) {
      body.appendChild(buildCourseCardsElement(msg.courses, isLatest));
    }

    if (isLatest && Array.isArray(msg.quickReplies) && msg.quickReplies.length > 0) {
      const qrWrap = document.createElement("div");
      qrWrap.className = "quick-replies";
      msg.quickReplies.forEach((label) => {
        const qrBtn = document.createElement("button");
        qrBtn.type = "button";
        qrBtn.className = "quick-reply-btn";
        qrBtn.textContent = label;
        qrBtn.addEventListener("click", () => {
          const codeOnly = label.split("—")[0].trim();
          handleSubmitPrompt(codeOnly);
        });
        qrWrap.appendChild(qrBtn);
      });
      body.appendChild(qrWrap);
    }

    const actions = document.createElement("div");
    actions.className = "msg-actions";
    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "msg-action-btn";
    copyBtn.ariaLabel = "Copy response";
    copyBtn.title = "Copy response";
    copyBtn.innerHTML = `<span class="material-symbols-outlined">content_copy</span>`;
    copyBtn.addEventListener("click", () => {
      const summary = [
        msg.text,
        ...(msg.courses || []).map((c) => `${c.subjectCode} - ${c.title}`)
      ].join("\n");
      navigator.clipboard?.writeText(summary);
      showToast("Response copied");
    });
    actions.appendChild(copyBtn);
    body.appendChild(actions);

    row.append(avatar, body);
    return { row, p };
  }

  function renderMessages() {
    messagesColumn.innerHTML = "";
    messages.forEach((msg, index) => {
      const isLatest = index === messages.length - 1;
      if (msg.sender === "user") {
        const row = document.createElement("div");
        row.className = "msg-user-row";
        const bubble = document.createElement("div");
        bubble.className = "msg-user-bubble";
        bubble.textContent = msg.text;
        row.appendChild(bubble);
        messagesColumn.appendChild(row);
      } else {
        const { row } = createBotRowElement(msg, isLatest);
        messagesColumn.appendChild(row);
      }
    });

    if (isThinking) {
      const thinking = document.createElement("div");
      thinking.className = "thinking-block";
      thinking.innerHTML = `
      <md-loading contained size="30" aria-label="Zoey is thinking"></md-loading>
      <div class="thinking-content">
        <div class="thinking-header">
          <span id="thinking-status-pill" class="thinking-status-pill">${escapeHtml(thinkingStatusText)}</span>
        </div>
        <div class="skeleton-stack" aria-hidden="true">
          <div class="skeleton-line" style="width: 92%;"></div>
          <div class="skeleton-line" style="width: 78%;"></div>
          <div class="skeleton-line" style="width: 54%;"></div>
        </div>
      </div>
    `;
      messagesColumn.appendChild(thinking);
    }

    messagesScroll.scrollTop = messagesScroll.scrollHeight;
  }

  function typewriteBotMessage(fullMsg) {
    const previewMsg = { ...fullMsg, text: "", courses: null, quickReplies: null };
    const { row, p } = createBotRowElement(previewMsg, false, true);
    messagesColumn.appendChild(row);

    let idx = 0;
    const fullText = fullMsg.text;
    clearInterval(typewriterTimer);
    typewriterTimer = setInterval(() => {
      idx += 1;
      p.textContent = fullText.slice(0, idx);
      messagesScroll.scrollTop = messagesScroll.scrollHeight;
      if (idx >= fullText.length) {
        clearInterval(typewriterTimer);
        typewriterTimer = null;
        messages.push(fullMsg);
        saveSessionHistory(sessionId, messages);
        renderMessages();
        updateSendButtonState();
      }
    }, 14);
    updateSendButtonState();
  }

  async function handleSubmitPrompt(rawText) {
    const text = rawText.trim();
    if (!text || isThinking || typewriterTimer) return;

    const userMsg = {
      text,
      sender: "user",
      method: null,
      timestamp: new Date().toISOString()
    };
    messages.push(userMsg);
    saveSessionHistory(sessionId, messages);

    currentView = "chat";
    chatInput.value = "";
    attachedFiles = [];
    clearThinkingTimers();
    const currentRun = ++thinkingRunId;
    isThinking = true;
    thinkingStatusText = THINKING_STAGES[0];
    render();

    if (!kbLoaded) {
      try {
        await kbReadyPromise;
      } catch (_) { }
    }

    if (ZoeyGenAI?.dotEnvReady) {
      try {
        await ZoeyGenAI.dotEnvReady;
      } catch (_) { }
    }

    const hasGemini = Boolean(ZoeyGenAI && ZoeyGenAI.hasApiKey());
    const totalWaitMs = detectSmallTalk(text) ? 800 : hasGemini ? 10000 : THINKING_TOTAL_MS;

    // Schedule cute status updates every 3 seconds within totalWaitMs
    THINKING_STAGES.slice(1).forEach((label, idx) => {
      const delay = (idx + 1) * THINKING_STAGE_MS;
      if (delay >= totalWaitMs) return;
      const timerId = setTimeout(() => {
        if (currentRun === thinkingRunId && isThinking) {
          updateThinkingStatus(label);
        }
      }, delay);
      thinkingTimers.push(timerId);
    });

    const minDelay = new Promise((resolve) => {
      activeMinDelayResolve = resolve;
      const endTimerId = setTimeout(() => {
        activeMinDelayResolve = null;
        resolve();
      }, totalWaitMs);
      thinkingTimers.push(endTimerId);
    });

    activeAbortController = new AbortController();
    let result;
    try {
      const [resolved] = await Promise.all([
        resolveHybridBotResponse(text, activeAbortController.signal),
        minDelay
      ]);
      result = resolved;
    } catch (err) {
      if (err?.name === "AbortError" || currentRun !== thinkingRunId) return;
      console.error("Chat response error:", err);
      result = {
        reply: "Sorry, something went wrong while generating the response. Please try again.",
        method: "Error Fallback",
        courses: null,
        quickReplies: null
      };
    } finally {
      activeAbortController = null;
      activeMinDelayResolve = null;
    }

    if (currentRun !== thinkingRunId || result?.aborted) return;

    const { reply, method, courses, quickReplies } = result;
    const resolvedProgram = studentProgram || detectProgram(text)?.program?.code || null;

    clearThinkingTimers();
    isThinking = false;
    updateProgramBadge();
    renderMessages();
    typewriteBotMessage({
      text: reply,
      sender: "bot",
      programCode: resolvedProgram,
      method,
      courses,
      quickReplies,
      timestamp: new Date().toISOString()
    });
  }

  function renderProjectsDirectory() {
    projectsGrid.innerHTML = "";
    programsData.forEach((prog) => {
      const count = electivesData.filter((e) => e.allowedProgram === prog.code).length;
      const card = document.createElement("button");
      card.type = "button";
      card.className = "dir-card";
      card.innerHTML = `
      <div class="dir-card-title">${escapeHtml(prog.code)} — ${escapeHtml(prog.name)}</div>
      <div class="dir-card-desc">Keywords: ${escapeHtml(prog.keywords.join(", "))}</div>
      <div class="dir-card-meta"><span>${count} eligible electives</span><span>Select</span></div>
    `;
      card.addEventListener("click", () => {
        studentProgram = prog.code;
        saveStudentProgram(sessionId, studentProgram);
        currentView = "landing";
        render();
        chatInput.value = `What electives are suitable for ${prog.code}?`;
        updateSendButtonState();
        chatInput.focus();
      });
      projectsGrid.appendChild(card);
    });
  }

  function renderArtifactsDirectory() {
    artifactsGrid.innerHTML = "";
    const recommended = messages.flatMap((m) => m.courses || []);
    if (recommended.length === 0) {
      artifactsGrid.innerHTML = `<p class="directory-subtitle">Recommended electives from your chat will appear here.</p>`;
      return;
    }
    recommended.forEach((c) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "dir-card";
      card.innerHTML = `
      <div class="dir-card-title">${escapeHtml(c.subjectCode)} — ${escapeHtml(c.title)}</div>
      <div class="dir-card-desc">${escapeHtml(c.description)}</div>
      <div class="dir-card-meta"><span>${escapeHtml(c.allowedProgram)}</span><span>${c.matchPercent ? `${c.matchPercent}% Match` : `${c.credits} Credits`}</span></div>
    `;
      card.addEventListener("click", () => {
        currentView = "chat";
        render();
      });
      artifactsGrid.appendChild(card);
    });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function cancelActiveRequest() {
    if (!isThinking && !typewriterTimer) return;
    thinkingRunId += 1;
    clearThinkingTimers();
    activeAbortController?.abort();
    activeAbortController = null;
    activeMinDelayResolve?.();
    activeMinDelayResolve = null;
    clearInterval(typewriterTimer);
    typewriterTimer = null;
    isThinking = false;
    thinkingStatusText = THINKING_STAGES[0];

    messages.push({
      text: "Request cancelled by user.",
      sender: "bot",
      programCode: studentProgram,
      isCancelled: true,
      method: null,
      courses: null,
      quickReplies: null,
      timestamp: new Date().toISOString()
    });
    saveSessionHistory(sessionId, messages);
    render();
    updateSendButtonState();
  }

  function updateSendButtonState() {
    const isRunning = isThinking || Boolean(typewriterTimer);
    const iconEl = sendBtn.querySelector(".material-symbols-outlined");

    if (isRunning) {
      sendBtn.disabled = false;
      sendBtn.type = "button";
      sendBtn.classList.add("is-stop");
      sendBtn.setAttribute("aria-label", "Stop response");
      sendBtn.title = "Stop generating";
      if (iconEl) iconEl.textContent = "stop";
    } else {
      const hasContent = chatInput.value.trim().length > 0;
      sendBtn.disabled = !hasContent;
      sendBtn.type = "submit";
      sendBtn.classList.remove("is-stop");
      sendBtn.setAttribute("aria-label", "Send message");
      sendBtn.title = "Send message";
      if (iconEl) iconEl.textContent = "arrow_upward";
    }
  }

  sendBtn.addEventListener("click", (event) => {
    if (isThinking || typewriterTimer) {
      event.preventDefault();
      cancelActiveRequest();
    }
  });

  function applyThemeOverride(value) {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (value === "light" || value === "dark") {
      try { localStorage.setItem(THEME_STORAGE_KEY, value); } catch (_) { }
      meta.content = value;
    } else {
      try { localStorage.removeItem(THEME_STORAGE_KEY); } catch (_) { }
      meta.content = "light dark";
    }
    syncThemeButtons();
  }

  function syncThemeButtons() {
    const current = document.querySelector('meta[name="color-scheme"]')?.content || "light dark";
    profilePopover.querySelectorAll(".theme-opt").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.themeValue === current);
    });
  }

  // Event bindings
  sidebarToggle.addEventListener("click", () => {
    sidebarCollapsed = !sidebarCollapsed;
    savePrefs();
    render();
  });

  mobileSidebarOpen?.addEventListener("click", () => {
    sidebarCollapsed = false;
    savePrefs();
    render();
  });

  function setPhoneSidebarOpen(open) {
    if (phoneSidebarOpen === open) return;
    phoneSidebarOpen = open;
    render();
  }

  headerMenuBtn?.addEventListener("click", () => setPhoneSidebarOpen(!phoneSidebarOpen));
  sidebarBackdrop?.addEventListener("click", () => setPhoneSidebarOpen(false));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && phoneSidebarOpen) {
      setPhoneSidebarOpen(false);
      headerMenuBtn?.focus();
    }
  });
  // Choosing a page or a chat in the drawer closes it.
  sidebarEl?.addEventListener("click", (e) => {
    if (phoneSidebarOpen && e.target.closest(".nav-item, .recent-item")) setPhoneSidebarOpen(false);
  });
  phoneMq.addEventListener("change", render);

  brandHome?.addEventListener("click", (e) => {
    e.preventDefault();
    resetSessionToNewChat();
  });

  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => setView(btn.dataset.view));
  });

  document.querySelectorAll(".pill-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      chatInput.value = btn.dataset.prompt || "";
      updateSendButtonState();
      chatInput.focus();
    });
  });

  // IME-safe Enter-to-submit
  chatInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (event.isComposing || event.keyCode === 229) return;
      chatForm.requestSubmit();
    }
  });

  chatInput.addEventListener("input", updateSendButtonState);

  chatForm.addEventListener("submit", (event) => {
    event.preventDefault();
    handleSubmitPrompt(chatInput.value);
  });

  attachBtn?.addEventListener("click", () => fileInput?.click());
  fileInput?.addEventListener("change", () => {
    attachedFiles = [...attachedFiles, ...Array.from(fileInput.files || [])];
    fileInput.value = "";
    renderComposerChips();
    updateSendButtonState();
  });

  toolsPopover?.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
    cb.addEventListener("change", () => {
      const tool = cb.dataset.tool;
      if (cb.checked) activeTools.add(tool);
      else activeTools.delete(tool);
      renderComposerChips();
    });
  });

  modelPopover?.querySelectorAll("[data-model]").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedModel = btn.dataset.model;
      modelPopover.querySelectorAll("[data-model]").forEach((b) =>
        b.classList.toggle("is-selected", b === btn)
      );
      savePrefs();
      render();
      modelPopover.hidePopover?.();
    });
  });

  profilePopover.querySelectorAll(".theme-opt").forEach((btn) => {
    btn.addEventListener("click", () => applyThemeOverride(btn.dataset.themeValue));
  });

  exportPdfBtn?.addEventListener("click", () => exportChatPdf(sessionId));

  shareBtn?.addEventListener("click", () => {
    navigator.clipboard?.writeText(window.location.href);
    showToast("Workspace link copied");
  });

  window.addEventListener("resize", updateViewportBadge);

  function syncGenAiUi() {
    const active = Boolean(ZoeyGenAI && ZoeyGenAI.hasApiKey());
    if (genaiStatusBadge) {
      genaiStatusBadge.textContent = active ? "Connected" : "Offline ML";
    }
    if (geminiApiKeyInput && active && !geminiApiKeyInput.value) {
      geminiApiKeyInput.placeholder = "Gemini API key saved (â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢)";
    } else if (geminiApiKeyInput && !active) {
      geminiApiKeyInput.placeholder = "Paste Google AI Studio key...";
    }
  }

  if (saveApiKeyBtn && geminiApiKeyInput) {
    saveApiKeyBtn.addEventListener("click", () => {
      const val = geminiApiKeyInput.value.trim();
      if (!val) {
        showToast("Please paste a valid Gemini API key");
        return;
      }
      ZoeyGenAI?.setApiKey(val);
      geminiApiKeyInput.value = "";
      syncGenAiUi();
      toolsPopover.hidePopover?.();
      showToast("Gemini Semantic RAG enabled");
    });

    geminiApiKeyInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        if (e.isComposing || e.keyCode === 229) return;
        saveApiKeyBtn.click();
      }
    });
  }

  if (clearApiKeyBtn && geminiApiKeyInput) {
    clearApiKeyBtn.addEventListener("click", () => {
      ZoeyGenAI?.setApiKey("");
      geminiApiKeyInput.value = "";
      syncGenAiUi();
      showToast("Switched to Offline ML mode");
    });
  }

  const kbReadyPromise = loadKnowledgeBase().catch((err) => {
    console.error("Failed to initialize elective knowledge base:", err);
  });
  syncGenAiUi();
  ZoeyGenAI?.dotEnvReady?.then(syncGenAiUi);
  updateViewportBadge();
  render();
})();
