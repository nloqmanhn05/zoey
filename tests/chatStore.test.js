const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createChatStore, filterChats, makeTitle, slugify, escapeNonLatin1, wrapLines, INDEX_KEY
} = require("../src/chatStore.js");

function fakeStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    has: (k) => map.has(k)
  };
}

const msg = (sender, text, extra = {}) => ({ sender, text, timestamp: "2025-01-01T10:00:00.000Z", ...extra });

function seed(storage, store, id, messages, program) {
  storage.setItem("chat_history_" + id, JSON.stringify(messages));
  if (program) storage.setItem("student_program_" + id, program);
  return store.upsertFromMessages(id, messages, program);
}

test("chat with a user message is indexed with a title", () => {
  const s = fakeStorage();
  const store = createChatStore(s);
  const entry = seed(s, store, "a", [msg("user", "I like hacking"), msg("bot", "ok")], "CS-SEC");
  assert.equal(entry.title, "I like hacking");
  assert.equal(entry.messageCount, 2);
  assert.equal(store.listChats().length, 1);
  assert.equal(store.listChats()[0].program, "CS-SEC");
});

test("chats without a user message are not indexed", () => {
  const s = fakeStorage();
  const store = createChatStore(s);
  assert.equal(store.upsertFromMessages("a", [], null), null);
  assert.equal(store.upsertFromMessages("a", [msg("bot", "hi")], null), null);
  assert.equal(store.listChats().length, 0);
});

test("long titles are truncated to 60 chars", () => {
  const title = makeTitle([msg("user", "x".repeat(200))]);
  assert.equal(title.length, 60);
  assert.ok(title.endsWith("\u2026"));
});

test("upserting the same id updates instead of duplicating, keeps createdAt", () => {
  const s = fakeStorage();
  const store = createChatStore(s);
  const first = seed(s, store, "a", [msg("user", "one")]);
  const second = store.upsertFromMessages("a", [msg("user", "one"), msg("bot", "two")], null);
  assert.equal(store.listChats().length, 1);
  assert.equal(second.createdAt, first.createdAt);
  assert.equal(second.messageCount, 2);
});

test("switching to a new chat id keeps the old chat listed and loadable", () => {
  const s = fakeStorage();
  const store = createChatStore(s);
  seed(s, store, "old", [msg("user", "first chat")], "SE");
  seed(s, store, "new", [msg("user", "second chat")]);
  assert.equal(store.listChats().length, 2);
  const old = store.loadChat("old");
  assert.equal(old.messages[0].text, "first chat");
  assert.equal(old.program, "SE");
});

test("listChats is newest first", () => {
  const s = fakeStorage();
  const store = createChatStore(s);
  store.upsertFromMessages("a", [{ ...msg("user", "a"), timestamp: "2025-01-01T00:00:00Z" }], null);
  store.upsertFromMessages("b", [{ ...msg("user", "b"), timestamp: "2025-02-01T00:00:00Z" }], null);
  assert.deepEqual(store.listChats().map((e) => e.id), ["b", "a"]);
});

test("deleteChat removes history, program and index entry", () => {
  const s = fakeStorage();
  const store = createChatStore(s);
  seed(s, store, "a", [msg("user", "hi")], "CS-AI");
  seed(s, store, "b", [msg("user", "yo")]);
  store.deleteChat("a");
  assert.equal(s.has("chat_history_a"), false);
  assert.equal(s.has("student_program_a"), false);
  assert.deepEqual(store.listChats().map((e) => e.id), ["b"]);
  assert.equal(store.loadChat("a"), null);
});

test("migrateLegacy adopts an un-indexed chat once", () => {
  const s = fakeStorage();
  const store = createChatStore(s);
  s.setItem("chat_history_legacy", JSON.stringify([msg("user", "old data")]));
  s.setItem("student_program_legacy", "CS-AI");
  assert.ok(store.migrateLegacy("legacy"));
  assert.equal(store.listChats()[0].program, "CS-AI");
  assert.equal(store.migrateLegacy("legacy"), null);
  assert.equal(store.listChats().length, 1);
});

test("corrupt storage does not throw", () => {
  const s = fakeStorage();
  const store = createChatStore(s);
  s.setItem(INDEX_KEY, "{not json");
  s.setItem("chat_history_x", "{not json");
  assert.deepEqual(store.listChats(), []);
  assert.equal(store.loadChat("x"), null);
  assert.equal(store.buildExport("x"), null);
  s.setItem(INDEX_KEY, JSON.stringify({ not: "an array" }));
  assert.deepEqual(store.listChats(), []);
});

test("export maps sender to role and keeps courses / quickReplies", () => {
  const s = fakeStorage();
  const store = createChatStore(s);
  const courses = [{ subjectCode: "SEC301", title: "Forensics", credits: 3, matchPercent: 82 }];
  const storedCourses = [{ ...courses[0], tags: ["hack", "crime", "forensics"] }];
  seed(s, store, "a", [
    msg("user", "I like hacking"),
    msg("bot", "Try this", { method: "TF-IDF", courses: storedCourses, quickReplies: ["More"] })
  ], "CS-SEC");
  const out = store.buildExport("a");
  assert.equal(out.schemaVersion, 1);
  assert.equal(out.conversation.studentProgram, "CS-SEC");
  assert.equal(out.conversation.title, "I like hacking");
  assert.deepEqual(out.conversation.messages.map((m) => m.role), ["user", "assistant"]);
  assert.equal(out.conversation.messages[0].courses, undefined);
  assert.deepEqual(out.conversation.messages[1].courses, courses);
  assert.equal("tags" in out.conversation.messages[1].courses[0], false);
  assert.ok(store.exportJsonText("a").indexOf("forensics\"") === -1);
  assert.deepEqual(out.conversation.messages[1].quickReplies, ["More"]);
  assert.equal(out.conversation.messages[1].method, "TF-IDF");
  assert.equal(typeof out.exportedAt, "string");
});

test("exportJsonText is valid JSON and escapes non-Latin-1 characters", () => {
  const s = fakeStorage();
  const store = createChatStore(s);
  seed(s, store, "a", [msg("user", "caf\u00e9 \u4f60\u597d \ud83d\ude00")]);
  const text = store.exportJsonText("a");
  assert.ok(text.includes("caf\u00e9"));
  assert.equal(/[\u0100-\uFFFF]/.test(text), false);
  assert.equal(JSON.parse(text).conversation.messages[0].text, "caf\u00e9 \u4f60\u597d \ud83d\ude00");
  assert.ok(text.includes("\n  \"conversation\""));
});

test("exportJsonText returns null for an unknown chat", () => {
  assert.equal(createChatStore(fakeStorage()).exportJsonText("nope"), null);
});

test("filterChats matches title, program and message text", () => {
  const s = fakeStorage();
  const store = createChatStore(s);
  seed(s, store, "a", [msg("user", "I like hacking"), msg("bot", "Try digital forensics")], "CS-SEC");
  seed(s, store, "b", [msg("user", "websites please")], "SE");
  const all = store.listChats();
  assert.equal(filterChats(all, "", store).length, 2);
  assert.deepEqual(filterChats(all, "HACK", store).map((e) => e.id), ["a"]);
  assert.deepEqual(filterChats(all, "forensics", store).map((e) => e.id), ["a"]);
  assert.deepEqual(filterChats(all, "sec", store).map((e) => e.id), ["a"]);
  assert.equal(filterChats(all, "zzz", store).length, 0);
});

test("slugify and wrapLines", () => {
  assert.equal(slugify("I like Hacking!! & stuff"), "i-like-hacking-stuff");
  assert.equal(slugify("???"), "chat");
  assert.deepEqual(wrapLines("abcdef\nxy", 4), ["abcd", "ef", "xy"]);
  assert.deepEqual(wrapLines("", 4), [""]);
});
