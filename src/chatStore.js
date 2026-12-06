/**
 * Saved-chat storage for Zoey.
 *
 * Keeps one localStorage entry per conversation (chat_history_<id>,
 * student_program_<id>) plus an index (zoey_chat_index_v1) that lists them.
 *
 * API (browser: window.ZoeyChatStore, Node: require):
 *   createChatStore(storage)         -> store bound to a localStorage-like object
 *   store.listChats()                -> index entries, newest first
 *   store.upsertFromMessages(id, messages, program)
 *   store.deleteChat(id)
 *   store.loadChat(id)               -> { id, messages, program } | null
 *   store.migrateLegacy(id)          -> adopts an un-indexed chat_history_<id>
 *   store.buildExport(id)            -> JSON-serialisable export object | null
 *   store.exportJsonText(id)         -> pretty JSON, non-Latin-1 chars escaped
 *   filterChats(list, query, store)  -> entries matching title/program/message text
 */
(function (root) {
  const INDEX_KEY = "zoey_chat_index_v1";
  const HISTORY_PREFIX = "chat_history_";
  const PROGRAM_PREFIX = "student_program_";
  const TITLE_MAX = 60;
  const EXPORT_SCHEMA_VERSION = 1;

  function makeTitle(messages) {
    const firstUser = (messages || []).find((m) => m && m.sender === "user" && m.text);
    if (!firstUser) return "";
    const text = String(firstUser.text).replace(/\s+/g, " ").trim();
    return text.length > TITLE_MAX ? text.slice(0, TITLE_MAX - 1).trimEnd() + "\u2026" : text;
  }

  function hasUserMessage(messages) {
    return Array.isArray(messages) && messages.some((m) => m && m.sender === "user" && m.text);
  }

  function slugify(text) {
    const slug = String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40)
      .replace(/-+$/g, "");
    return slug || "chat";
  }

  // jsPDF's built-in Courier only covers Latin-1, so anything above U+00FF is
  // written as a \uXXXX escape, which is still valid JSON.
  function escapeNonLatin1(text) {
    return String(text).replace(/[\u0100-\uFFFF]/g, (ch) =>
      "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0")
    );
  }

  function wrapLines(text, maxChars) {
    const out = [];
    String(text).split("\n").forEach((line) => {
      if (line.length <= maxChars) {
        out.push(line);
        return;
      }
      for (let i = 0; i < line.length; i += maxChars) out.push(line.slice(i, i + maxChars));
    });
    return out;
  }

  // Course records carry a long internal "tags" list used for ranking. It is
  // noise in an exported conversation, so it is left out.
  function stripCourseTags(course) {
    if (!course || typeof course !== "object") return course;
    const { tags, ...rest } = course;
    return rest;
  }

  function createChatStore(storage) {
    const historyKey = (id) => HISTORY_PREFIX + id;
    const programKey = (id) => PROGRAM_PREFIX + id;

    function readJson(key, fallback) {
      try {
        const raw = storage.getItem(key);
        if (raw == null) return fallback;
        const parsed = JSON.parse(raw);
        return parsed == null ? fallback : parsed;
      } catch (_) {
        return fallback;
      }
    }

    function readIndex() {
      const parsed = readJson(INDEX_KEY, []);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((e) => e && typeof e.id === "string" && e.id);
    }

    function writeIndex(list) {
      try {
        storage.setItem(INDEX_KEY, JSON.stringify(list));
        return true;
      } catch (_) {
        return false;
      }
    }

    function readMessages(id) {
      const parsed = readJson(historyKey(id), []);
      return Array.isArray(parsed) ? parsed : [];
    }

    function readProgram(id) {
      try {
        return storage.getItem(programKey(id)) || null;
      } catch (_) {
        return null;
      }
    }

    function listChats() {
      return readIndex().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    }

    function upsertFromMessages(id, messages, program) {
      if (!id || !hasUserMessage(messages)) return null;
      const list = readIndex();
      const now = new Date().toISOString();
      const idx = list.findIndex((e) => e.id === id);
      const lastStamp = messages[messages.length - 1]?.timestamp;
      const firstStamp = messages[0]?.timestamp;
      const entry = {
        id,
        title: makeTitle(messages),
        program: program || null,
        createdAt: idx >= 0 ? list[idx].createdAt : firstStamp || now,
        updatedAt: lastStamp || now,
        messageCount: messages.length
      };
      if (idx >= 0) list[idx] = entry;
      else list.push(entry);
      writeIndex(list);
      return entry;
    }

    function deleteChat(id) {
      try {
        storage.removeItem(historyKey(id));
        storage.removeItem(programKey(id));
      } catch (_) { }
      writeIndex(readIndex().filter((e) => e.id !== id));
    }

    function loadChat(id) {
      if (!id) return null;
      const messages = readMessages(id);
      if (messages.length === 0) return null;
      return { id, messages, program: readProgram(id) };
    }

    function migrateLegacy(id) {
      if (!id || readIndex().some((e) => e.id === id)) return null;
      return upsertFromMessages(id, readMessages(id), readProgram(id));
    }

    function buildExport(id) {
      const messages = readMessages(id);
      if (messages.length === 0) return null;
      const entry = readIndex().find((e) => e.id === id);
      const program = readProgram(id);
      return {
        schemaVersion: EXPORT_SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        conversation: {
          id,
          title: entry?.title || makeTitle(messages),
          studentProgram: program,
          createdAt: entry?.createdAt || messages[0]?.timestamp || null,
          updatedAt: entry?.updatedAt || messages[messages.length - 1]?.timestamp || null,
          messages: messages.map((m) => {
            const out = {
              role: m.sender === "user" ? "user" : "assistant",
              text: m.text ?? "",
              timestamp: m.timestamp ?? null
            };
            if (m.method) out.method = m.method;
            if (Array.isArray(m.courses) && m.courses.length) out.courses = m.courses.map(stripCourseTags);
            if (Array.isArray(m.quickReplies) && m.quickReplies.length) out.quickReplies = m.quickReplies;
            return out;
          })
        }
      };
    }

    function exportJsonText(id) {
      const data = buildExport(id);
      return data ? escapeNonLatin1(JSON.stringify(data, null, 2)) : null;
    }

    return {
      listChats,
      upsertFromMessages,
      deleteChat,
      loadChat,
      migrateLegacy,
      buildExport,
      exportJsonText,
      readMessages
    };
  }

  function filterChats(list, query, store) {
    const q = String(query || "").toLowerCase().trim();
    if (!q) return list;
    return list.filter((entry) => {
      if (String(entry.title).toLowerCase().includes(q)) return true;
      if (String(entry.program || "").toLowerCase().includes(q)) return true;
      return store.readMessages(entry.id).some((m) => String(m.text || "").toLowerCase().includes(q));
    });
  }

  const api = {
    createChatStore,
    filterChats,
    makeTitle,
    slugify,
    escapeNonLatin1,
    wrapLines,
    INDEX_KEY,
    EXPORT_SCHEMA_VERSION
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) {
    let store = null;
    try {
      store = createChatStore(root.localStorage);
    } catch (_) { }
    root.ZoeyChatStore = Object.assign({}, api, { store });
  }
})(typeof window !== "undefined" ? window : null);
