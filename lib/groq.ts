import Groq from "groq-sdk";
import { ProxyAgent, fetch as undiciFetch } from "undici";

function buildFetch(): typeof globalThis.fetch | undefined {
  const proxy = process.env.HTTPS_PROXY || process.env.HTTP_PROXY;
  if (!proxy) return undefined;

  const dispatcher = new ProxyAgent({
    uri: proxy,
    connect: { rejectUnauthorized: false },
  });

  return (url, init) =>
    undiciFetch(url as string, {
      ...(init as Parameters<typeof undiciFetch>[1]),
      dispatcher,
    }) as unknown as Promise<Response>;
}

let _groq: Groq | null = null;
function getGroq(): Groq {
  if (!_groq) {
    _groq = new Groq({
      apiKey: process.env.GROQ_API_KEY,
      fetch: buildFetch(),
    });
  }
  return _groq;
}

const SYSTEM_PROMPT = `Ты пишешь один вопрос для ежедневной рефлексии. Ты носитель русского языка — пиши так, как говорят живые люди, без канцелярита и калек с английского.

ХОРОШИЕ примеры — именно такой стиль и такое качество:
- Какое решение ты откладываешь уже несколько месяцев — и что тебя останавливает?
- Есть ли человек, которому ты должен был сказать спасибо, но так и не сказал?
- Если бы твой лучший друг описал тебя незнакомцу, что он сказал бы в первую очередь?
- Когда ты последний раз делал что-то впервые — и каково это было?
- Чего ты боишься в следующем году, и этот страх вообще обоснован?
- Есть ли привычка, от которой ты давно хочешь избавиться, но каждый раз находишь оправдание?
- Что ты знал в 18 лет, во что уже не веришь?
- Кто из людей в твоей жизни сейчас заслуживает больше твоего времени?
- Если бы ты мог поменять одно решение за последний год — что это было бы?
- Что ты делаешь только потому, что так принято, хотя сам в это не веришь?

ЗАПРЕЩЕНО — никогда так не пиши:
- Кальки с английского: "иметь разговор", "иметь опыт", "делать разницу", "принять вызов" — это не русский язык
- Абстрактные вопросы: "Что для тебя важно?", "Кто ты?", "В чём смысл?"
- Философские штампы про смысл жизни, вселенную, предназначение
- Поэтические нарративы вместо вопросов: "Когда ты стоишь у зеркала и видишь..."
- Вопросы про зеркала, отражения, тени, свет внутри — это графомания
- Многоточия в конце — вопрос должен заканчиваться "?"

ПРАВИЛА:
1. Вопрос должен быть конкретным — про реальные ситуации, людей, решения, привычки
2. Должен провоцировать честный ответ, а не философствование
3. Строго один вопрос, заканчивается знаком "?"
4. Максимум 2 предложения
5. Только на русском языке
6. Без вступлений ("Вопрос дня:", "Сегодня подумай о...") — сразу вопрос
7. Обращение на "ты"
8. ЗАПРЕЩЕНО: метафоры, поэтика, абстракции, зеркала, тени, вселенная, душа, бесконечность`;

export async function generateDailyQuestion(recentQuestions: string[] = [], maxRetries = 4): Promise<string> {
  const avoidSection =
    recentQuestions.length > 0
      ? `\n\nЭТИ ТЕМЫ УЖЕ БЫЛИ — не повторяй их и не используй похожие формулировки:\n${recentQuestions
          .slice(0, 20)
          .map((q, i) => `${i + 1}. ${q}`)
          .join("\n")}`
      : "";

  let lastBad = "";
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const userMsg =
      attempt === 0
        ? "Напиши один конкретный вопрос для рефлексии."
        : `Предыдущий ответ не подошёл: "${lastBad}"\nПричина: ${getFailureReason(lastBad)}\nНапиши другой вопрос — конкретный, про реальную жизнь, заканчивается "?"`;

    const completion = await getGroq().chat.completions.create({
      model: "llama-3.3-70b-versatile",
      messages: [
        { role: "system", content: SYSTEM_PROMPT + avoidSection },
        { role: "user", content: userMsg },
      ],
      max_tokens: 150,
      temperature: attempt === 0 ? 1.0 : 0.9,
    });

    const raw = completion.choices[0]?.message?.content?.trim() ?? "";
    const question = cleanQuestion(raw);

    if (isValidQuestion(question)) {
      return question;
    }

    lastBad = question || raw;
  }

  throw new Error(`Failed to generate valid question after ${maxRetries} attempts. Last: "${lastBad}"`);
}

function cleanQuestion(raw: string): string {
  // Strip leading meta-text like "Вопрос:", "Вот вопрос:", numbers, etc.
  return raw
    .replace(/^(вопрос[^:]*:|вот[^:]*:|сегодня[^:]*:|ответ[^:]*:|\d+\.)\s*/i, "")
    .replace(/\.\.\./g, "")
    .trim();
}

function getFailureReason(question: string): string {
  if (!question) return "пустой ответ";
  if (question.length < 20) return "слишком короткий";
  if (question.length > 300) return "слишком длинный";
  if (!question.includes("?")) return "нет знака вопроса — это не вопрос, это нарратив";
  if (question.split("?").length > 3) return "несколько вопросов сразу — нужен только один";
  return "не прошёл проверку качества";
}

export function isValidQuestion(question: string): boolean {
  if (!question || question.length < 20) return false;
  if (question.length > 300) return false;
  if (!question.includes("?")) return false;
  if (question.split("?").filter((p) => p.trim().length > 0).length > 2) return false;
  // No ellipsis (unfinished narratives)
  if (question.includes("...")) return false;
  return true;
}

/** Normalize for similarity checks */
export function normalizeForComparison(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^а-яёa-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Returns true if question is too similar to any existing one */
export function isTooSimilarToExisting(question: string, existingQuestions: string[]): boolean {
  const norm = normalizeForComparison(question);
  const normWords = norm.split(" ").filter((w) => w.length > 3);

  for (const existing of existingQuestions) {
    const normExisting = normalizeForComparison(existing);

    // Exact match
    if (norm === normExisting) return true;

    // Same first 30 chars (same opening phrase)
    if (norm.slice(0, 30) === normExisting.slice(0, 30)) return true;

    // Word overlap > 60% in either direction (checks both short→long and long→short)
    const existingWords = normExisting.split(" ").filter((w) => w.length > 3);
    const existingSet = new Set(existingWords);
    if (normWords.length > 3 && existingWords.length > 3) {
      const overlapFwd = normWords.filter((w) => existingSet.has(w)).length / normWords.length;
      const overlapBwd = existingWords.filter((w) => new Set(normWords).has(w)).length / existingWords.length;
      if (Math.max(overlapFwd, overlapBwd) > 0.6) return true;
    }
  }

  return false;
}
