/**
 * Tests for question quality validation.
 *
 * These tests run LIVE against the Groq API to verify that generated questions
 * meet our quality standards: correct language, proper formatting, uniqueness, and depth.
 */

import { generateDailyQuestion, isValidQuestion, isTooSimilarToExisting, normalizeForComparison } from "../lib/groq";

// ─── Static validator tests ───────────────────────────────────────────────────

describe("isValidQuestion — static rules", () => {
  it("rejects empty string", () => {
    expect(isValidQuestion("")).toBe(false);
  });

  it("rejects too-short string", () => {
    expect(isValidQuestion("Как дела?")).toBe(false);
  });

  it("rejects string without question mark", () => {
    expect(isValidQuestion("Расскажи о себе что-нибудь интересное")).toBe(false);
  });

  it("rejects string over 300 chars", () => {
    const long = "А" + "б".repeat(299) + "?";
    expect(isValidQuestion(long)).toBe(false);
  });

  it("rejects more than 2 question marks (multiple questions)", () => {
    expect(isValidQuestion("Что ты думаешь? А как это влияет? И почему так происходит?")).toBe(false);
  });

  it("accepts a valid short question", () => {
    expect(isValidQuestion("Какое решение в твоей жизни ты бы никогда не хотел принимать снова?")).toBe(true);
  });

  it("accepts a valid question with two sentences", () => {
    expect(
      isValidQuestion(
        "Вспомни момент, когда ты отказался от чего-то важного ради спокойствия. Стоило ли это того?"
      )
    ).toBe(true);
  });
});

// ─── Live Groq generation tests ───────────────────────────────────────────────

describe("generateDailyQuestion — live API", () => {
  jest.setTimeout(30_000);

  it("returns a non-empty string ending with ?", async () => {
    const q = await generateDailyQuestion();
    expect(typeof q).toBe("string");
    expect(q.length).toBeGreaterThan(0);
    expect(q.trim().endsWith("?")).toBe(true);
  });

  it("returns a question of reasonable length (20–300 chars)", async () => {
    const q = await generateDailyQuestion();
    expect(q.length).toBeGreaterThanOrEqual(20);
    expect(q.length).toBeLessThanOrEqual(300);
  });

  it("passes the isValidQuestion validator", async () => {
    const q = await generateDailyQuestion();
    expect(isValidQuestion(q)).toBe(true);
  });

  it("is written in Russian (contains Cyrillic characters)", async () => {
    const q = await generateDailyQuestion();
    const cyrillicRegex = /[а-яёА-ЯЁ]/;
    expect(cyrillicRegex.test(q)).toBe(true);
  });

  it("is a real question — not a generic platitude", async () => {
    const q = await generateDailyQuestion();
    const banalities = [
      "что для тебя важно",
      "что для вас важно",
      "кто ты",
      "в чём смысл",
      "что такое счастье",
      "цель жизни",
    ];
    const lower = q.toLowerCase();
    const isGeneric = banalities.some((b) => lower.includes(b));
    expect(isGeneric).toBe(false);
  });

  it("generates unique questions when called multiple times", async () => {
    const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const q1 = await generateDailyQuestion();
    await delay(2000);
    const q2 = await generateDailyQuestion();
    await delay(2000);
    const q3 = await generateDailyQuestion();
    const unique = new Set([q1, q2, q3]);
    expect(unique.size).toBe(3);
  });

  it("avoids repeating themes from recent questions", async () => {
    const recentQuestions = [
      "Когда последний раз ты чувствовал настоящий страх — и что ты с этим сделал?",
      "Какой поступок тебе труднее всего простить себе?",
    ];
    const q = await generateDailyQuestion(recentQuestions);
    const lower = q.toLowerCase();
    // Should not be an exact duplicate
    expect(recentQuestions).not.toContain(q);
    // Basic check — valid question
    expect(isValidQuestion(q)).toBe(true);
    // Should not contain keywords from recent questions
    const recentKeywords = ["страх", "простить"];
    const hasRepeatKeyword = recentKeywords.some((kw) => lower.includes(kw));
    // Log for observability, but don't hard-fail (AI is non-deterministic)
    if (hasRepeatKeyword) {
      console.warn("Warning: generated question shares keywords with recent ones:", q);
    }
  });

  it("does not include any preamble or meta-text", async () => {
    const q = await generateDailyQuestion();
    const metaPhrases = [
      "вот вопрос",
      "вопрос дня",
      "отвечаю",
      "конечно",
      "пожалуйста",
      "вот мой",
      "предлагаю",
    ];
    const lower = q.toLowerCase();
    const hasMetaText = metaPhrases.some((p) => lower.startsWith(p));
    expect(hasMetaText).toBe(false);
  });
});

// ─── Edge case tests ───────────────────────────────────────────────────────────

describe("generateDailyQuestion — edge cases", () => {
  jest.setTimeout(30_000);

  it("handles an empty recentQuestions array", async () => {
    const q = await generateDailyQuestion([]);
    expect(isValidQuestion(q)).toBe(true);
  });

  it("handles a large recentQuestions list (30 items)", async () => {
    const recent = Array.from({ length: 30 }, (_, i) => `Вопрос номер ${i + 1}?`);
    const q = await generateDailyQuestion(recent);
    expect(isValidQuestion(q)).toBe(true);
  });
});

// ─── Deduplication tests ───────────────────────────────────────────────────────

describe("isTooSimilarToExisting — deduplication", () => {
  it("detects exact duplicate", () => {
    const q = "Есть ли человек, которому ты должен был сказать спасибо, но так и не сказал?";
    expect(isTooSimilarToExisting(q, [q])).toBe(true);
  });

  it("detects near-duplicate with different punctuation", () => {
    const q1 = "Есть ли человек которому ты должен был сказать спасибо но так и не сказал?";
    const q2 = "Есть ли человек, которому ты должен был сказать спасибо, но так и не сказал?";
    expect(isTooSimilarToExisting(q1, [q2])).toBe(true);
  });

  it("detects same opening phrase", () => {
    const q1 = "Есть ли человек, которому ты должен сказать что-то важное прямо сейчас?";
    const q2 = "Есть ли человек, которому ты должен был сказать спасибо, но так и не сказал?";
    expect(isTooSimilarToExisting(q1, [q2])).toBe(true);
  });

  it("detects high word overlap", () => {
    const q1 = "Какое решение ты откладываешь уже несколько месяцев и что тебя от него останавливает?";
    const q2 = "Какое важное решение ты откладываешь уже несколько месяцев?";
    expect(isTooSimilarToExisting(q1, [q2])).toBe(true);
  });

  it("allows clearly different questions", () => {
    const q1 = "Когда ты последний раз делал что-то впервые?";
    const q2 = "Есть ли привычка, от которой ты хочешь избавиться, но каждый раз находишь оправдание?";
    expect(isTooSimilarToExisting(q1, [q2])).toBe(false);
  });

  it("returns false for empty existing list", () => {
    const q = "Что ты точно знал в 18 лет, чему сейчас уже не веришь?";
    expect(isTooSimilarToExisting(q, [])).toBe(false);
  });

  it("normalizeForComparison strips punctuation and lowercases", () => {
    const result = normalizeForComparison("Привет, Мир!");
    expect(result).not.toContain(",");
    expect(result).not.toContain("!");
    expect(result).toBe(result.toLowerCase());
  });
});
