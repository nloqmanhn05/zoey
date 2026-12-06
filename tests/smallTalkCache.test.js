const test = require("node:test");
const assert = require("node:assert/strict");
const { matchIntent, getReply } = require("../src/smallTalkCache.js");

const POSITIVE = {
  greeting: ["hi", "Hello!", "hai", "hai zoey!!", "helo", "hiii", "heyyy", "yo", "good morning",
    "selamat pagi", "selamat petang", "assalamualaikum", "salam", "hi zoey", "morning"],
  howAreYou: ["how are you", "how r u?", "what's up", "apa khabar", "apa kabar?", "hows it going"],
  farewell: ["bye", "byeee", "goodbye", "see you", "see ya!", "cya", "take care", "good night",
    "ok bye", "selamat tinggal", "jumpa lagi", "jumpa lagi nanti", "saya pergi dulu", "bai", "gtg"],
  identity: ["who are you", "Who r u?", "what's your name", "what is your name", "what can you do",
    "introduce yourself", "are you a bot", "siapa awak", "siapa kamu", "awak ni siapa",
    "siapa nama awak", "apa nama awak", "apa yang awak boleh buat", "awak robot ke", "who are you zoey"],
  thanks: ["thanks", "thank you", "thx", "tq", "terima kasih", "terimakasih", "ok thanks", "tqvm"]
};

for (const [intent, phrases] of Object.entries(POSITIVE)) {
  for (const phrase of phrases) {
    test(`"${phrase}" -> ${intent}`, () => assert.equal(matchIntent(phrase), intent));
  }
}

test("typos still match", () => {
  assert.equal(matchIntent("helllo"), "greeting");
  assert.equal(matchIntent("goodbyee"), "farewell");
  assert.equal(matchIntent("siapa awk"), "identity");
  assert.equal(matchIntent("terima kasi"), "thanks");
});

test("mixed small talk picks the most specific intent", () => {
  assert.equal(matchIntent("hello, who are you?"), "identity");
  assert.equal(matchIntent("hi zoey who are you"), "identity");
  assert.equal(matchIntent("thanks, bye!"), "farewell");
});

for (const text of [
  "hi, recommend me an AI elective",
  "bye the way, what is NLP",
  "who are the lecturers for NLP",
  "what electives can I take",
  "I want to learn machine learning",
  "CS-AI",
  "tell me about computer vision",
  "",
  "   "
]) {
  test(`"${text}" is not small talk`, () => assert.equal(matchIntent(text), null));
}

test("every intent has English replies with and without a program", () => {
  for (const intent of Object.keys(POSITIVE)) {
    for (const program of [null, "CS-AI"]) {
      for (let i = 0; i < 6; i++) {
        const out = getReply(intent, { program });
        assert.ok(out.reply.length > 0);
        assert.ok(!out.reply.includes("{"), `unfilled placeholder: ${out.reply}`);
        assert.ok(!/[^\x00-\x7F]/.test(out.reply), "reply should be plain English");
      }
    }
  }
});

test("program name appears when known and program prompt appears when unknown", () => {
  const known = getReply("identity", { program: "CS-AI" });
  assert.match(known.reply, /CS-AI/);
  assert.equal(known.askProgram, false);
  const unknown = getReply("greeting", { program: null });
  assert.equal(unknown.askProgram, true);
});

test("farewell and thanks never force a program prompt", () => {
  assert.equal(getReply("farewell", { program: null }).askProgram, false);
  assert.equal(getReply("thanks", { program: null }).askProgram, false);
});

test("replies rotate without repeating back to back", () => {
  let prev = getReply("farewell", { program: null }).reply;
  for (let i = 0; i < 20; i++) {
    const next = getReply("farewell", { program: null }).reply;
    assert.notEqual(next, prev);
    prev = next;
  }
});
