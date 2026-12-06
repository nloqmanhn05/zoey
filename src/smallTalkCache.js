/**
 * Small-talk "semantic cache" for Zoey.
 *
 * Recognises greetings, farewells, "who are you" questions, "how are you" and
 * thanks (English + Bahasa Melayu, with typos and slang) and answers them with
 * pre-written English replies. No Gemini call, so it is instant and works offline.
 *
 * API:
 *   matchIntent(text)            -> "greeting" | "farewell" | "identity" | "howAreYou" | "thanks" | null
 *   getReply(intent, { program })-> { reply, askProgram }
 */
(function (root) {
  const MAX_WORDS = 6;

  // Phrases are stored in normalized form: lowercase, letters and spaces only
  // (apostrophes removed, so "what's up" is "whats up").
  const LEXICON = {
    greeting: [
      "hi", "hii", "hello", "hallo", "helo", "hey", "heyy", "hye", "hai", "haii", "hiya", "howdy",
      "yo", "sup", "wassup", "oi", "ello", "greetings",
      "good morning", "good afternoon", "good evening", "morning", "afternoon", "evening",
      "selamat pagi", "selamat tengah hari", "selamat petang", "selamat malam",
      "selamat datang", "assalamualaikum", "assalamu alaikum", "salam", "salam sejahtera",
      "waalaikumsalam", "waalaikum salam", "hai semua", "hello semua", "hi semua"
    ],
    howAreYou: [
      "how are you", "how are u", "how r u", "how do you do", "hows it going", "hows everything",
      "whats up", "what is up", "how have you been", "you good", "are you ok", "are you okay",
      "apa khabar", "apa kabar", "khabar baik", "macam mana", "awak sihat", "kamu sihat",
      "apa cerita", "ok tak", "okay tak", "sihat tak"
    ],
    farewell: [
      "bye", "bye bye", "byebye", "goodbye", "good bye", "see you", "see ya", "see u", "cya", "cu",
      "later", "laters", "talk later", "talk to you later", "ttyl", "gtg", "got to go", "gotta go",
      "take care", "good night", "goodnight", "night", "have a nice day", "have a good day",
      "catch you later", "i am leaving", "i am going now", "ok bye", "okay bye", "alright bye",
      "selamat tinggal", "jumpa lagi", "jumpa lagi nanti", "jumpa esok", "jumpa lain kali",
      "berjumpa lagi", "saya pergi dulu", "aku pergi dulu", "pergi dulu", "balik dulu",
      "saya balik dulu", "bai", "baibai", "ok bai", "selamat jalan", "jaga diri"
    ],
    identity: [
      "who are you", "who are u", "who r u", "who is this", "who is zoey", "who am i talking to",
      "what are you", "what is zoey", "whats your name", "what is your name", "your name",
      "may i know your name", "can i know your name", "tell me your name",
      "introduce yourself", "tell me about yourself", "about you", "what can you do",
      "what do you do", "what are you for", "how can you help", "how can you help me",
      "are you ai", "are you an ai", "are you a bot", "are you a robot", "are you real",
      "are you human", "are you a person", "are you chatgpt", "are you gemini",
      "siapa awak", "siapa kamu", "siapa anda", "siapa kau", "awak ni siapa", "kamu ni siapa",
      "siapa nama awak", "siapa nama kamu", "apa nama awak", "apa nama kamu", "nama awak siapa",
      "nama kamu siapa", "awak siapa", "kamu siapa", "apa itu zoey", "siapa zoey",
      "perkenalkan diri", "perkenalkan diri awak", "terangkan tentang diri awak",
      "apa yang awak boleh buat", "apa yang kamu boleh buat", "awak boleh buat apa",
      "kamu boleh buat apa", "awak robot ke", "awak ai ke", "awak manusia ke", "awak bot ke"
    ],
    thanks: [
      "thanks", "thank you", "thank u", "thanks a lot", "thanks so much", "thank you so much",
      "thx", "thnx", "ty", "tysm", "much appreciated", "appreciate it", "cheers",
      "terima kasih", "terima kasih banyak", "terima kasih banyak banyak", "terimakasih",
      "tq", "tqvm", "tq so much", "thanks ya", "thank you ya", "makasih", "ok thanks",
      "okay thanks", "ok thank you"
    ]
  };

  // Ordering matters when a message mixes intents ("hi, who are you").
  const PRIORITY = ["identity", "farewell", "howAreYou", "thanks", "greeting"];

  // Words that carry no intent and are dropped before matching.
  const FILLER = new Set([
    "zoey", "zoe", "please", "pls", "plz", "lah", "la", "je", "ya", "yah", "dear", "there",
    "again", "kak", "bro", "sis"
  ]);

  const REPLIES = {
    greeting: {
      unknown: [
        "Hey there! I'm Zoey, your AI elective assistant. Which degree program are you in? Then I can show you electives that fit.",
        "Hi! Zoey here. Tell me your degree program and I'll help you find electives you can take."
      ],
      known: [
        "Hey, welcome back! You're on {program}. Want to look at electives, or got a topic you're into?",
        "Hi again! Ready to find a {program} elective? Tell me what you enjoy."
      ]
    },
    howAreYou: {
      unknown: [
        "Doing great, thanks for asking! Which degree program are you in? Then we can look at electives.",
        "I'm good! Tell me your degree program and I'll help you pick an elective."
      ],
      known: [
        "Doing great, thanks for asking! Want help picking a {program} elective?",
        "I'm good! Ready when you are. What are you into lately?"
      ]
    },
    farewell: {
      unknown: [
        "See you! Good luck with your electives.",
        "Bye for now! Come back anytime you want to explore courses.",
        "Take care! I'll be here when you're ready to pick."
      ],
      known: [
        "See you! Good luck with your {program} electives.",
        "Bye for now! Come back anytime you want to explore more courses.",
        "Take care! I'll be here when you're ready to pick."
      ]
    },
    identity: {
      unknown: [
        "{identity} Which degree program are you in?"
      ],
      known: [
        "{identity} Right now I'm checking electives for {program}."
      ]
    },
    thanks: {
      unknown: [
        "You're welcome! Shout if you want to look at electives.",
        "Anytime! Tell me your degree program whenever you're ready."
      ],
      known: [
        "You're welcome! Shout if you want to look at more {program} electives.",
        "Anytime! Good luck with your picks."
      ]
    }
  };

  const DEFAULT_IDENTITY =
    "I'm Zoey, your AI elective assistant! I help you find electives that fit your degree program, " +
    "compare courses, and answer general tech and study questions too.";

  function normalize(text) {
    const words = String(text || "")
      .toLowerCase()
      .replace(/['\u2019`]/g, "")
      .replace(/[^a-z\s]/g, " ")
      .replace(/(.)\1{2,}/g, "$1") // "hiii" -> "hi", "byeee" -> "bye"
      .split(/\s+/)
      .filter((w) => w && !FILLER.has(w));
    return words.join(" ");
  }

  function editDistance(s, t) {
    const m = s.length;
    const n = t.length;
    if (m === 0) return n;
    if (n === 0) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) {
        const cost = s[i - 1] === t[j - 1] ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      prev = cur;
    }
    return prev[n];
  }

  function maxTypos(len) {
    if (len <= 4) return 0;
    if (len <= 8) return 1;
    return 2;
  }

  // phrase -> intent. First definition wins on conflicts.
  const PHRASE_INDEX = new Map();
  for (const intent of PRIORITY) {
    for (const phrase of LEXICON[intent]) {
      const key = normalize(phrase);
      if (key && !PHRASE_INDEX.has(key)) PHRASE_INDEX.set(key, intent);
    }
  }

  function matchNormalized(norm) {
    if (!norm) return null;
    if (PHRASE_INDEX.has(norm)) return PHRASE_INDEX.get(norm);

    let best = null;
    for (const [phrase, intent] of PHRASE_INDEX) {
      const limit = Math.min(maxTypos(norm.length), maxTypos(phrase.length));
      if (limit === 0) continue;
      if (Math.abs(norm.length - phrase.length) > limit) continue;
      const dist = editDistance(norm, phrase);
      if (dist > 0 && dist <= limit && (!best || dist < best.dist)) best = { intent, dist };
    }
    return best ? best.intent : null;
  }

  function pickByPriority(intents) {
    for (const intent of PRIORITY) {
      if (intents.includes(intent)) return intent;
    }
    return null;
  }

  /**
   * Returns the small-talk intent for a whole message, or null when the message
   * contains anything beyond small talk (so real questions still reach Gemini / ML).
   */
  function matchIntent(text) {
    const raw = String(text || "").trim();
    if (!raw) return null;

    const whole = normalize(raw);
    if (!whole) return null;
    if (whole.split(" ").length > MAX_WORDS) return null;

    const direct = matchNormalized(whole);
    if (direct) return direct;

    // "hello, how are you" / "ok thanks. bye": every segment must be small talk.
    const segments = raw.split(/[,.!?;:\n]+/).map(normalize).filter(Boolean);
    if (segments.length > 1) {
      const intents = segments.map(matchNormalized);
      if (intents.every(Boolean)) return pickByPriority(intents);
    }

    // "hi zoey who are you": leading greeting word(s) followed by another small-talk phrase.
    const words = whole.split(" ");
    for (let k = 1; k <= 2 && k < words.length; k++) {
      const head = matchNormalized(words.slice(0, k).join(" "));
      if (head !== "greeting") continue;
      const tail = matchNormalized(words.slice(k).join(" "));
      if (tail) return pickByPriority([head, tail]);
    }

    return null;
  }

  const lastIndex = {};

  function getReply(intent, { program = null, identityReply = null } = {}) {
    const bank = REPLIES[intent];
    if (!bank) return null;
    const list = program ? bank.known : bank.unknown;
    const key = `${intent}:${program ? "known" : "unknown"}`;
    let idx = Math.floor(Math.random() * list.length);
    if (list.length > 1 && idx === lastIndex[key]) idx = (idx + 1) % list.length;
    lastIndex[key] = idx;

    const identity =
      identityReply || root?.ZoeyGenAI?.PERSONA?.identityReply || DEFAULT_IDENTITY;
    const reply = list[idx]
      .replace("{identity}", identity)
      .replace(/\{program\}/g, program || "");

    return { reply, askProgram: !program && intent !== "farewell" && intent !== "thanks" };
  }

  const SmallTalkCache = { matchIntent, getReply, normalize, LEXICON };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = SmallTalkCache;
  }
  if (root) {
    root.SmallTalkCache = SmallTalkCache;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
