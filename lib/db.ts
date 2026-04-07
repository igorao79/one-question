import { createClient } from "@libsql/client";

export const db = createClient({
  url: process.env.TURSO_DATABASE_URL!,
  authToken: process.env.TURSO_AUTH_TOKEN!,
});

export async function initDB() {
  await db.batch(
    [
      `CREATE TABLE IF NOT EXISTS questions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        date TEXT NOT NULL UNIQUE,
        question TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS answers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        question_id INTEGER NOT NULL,
        user_token TEXT NOT NULL,
        answer TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(question_id, user_token)
      )`,
    ],
    "write"
  );
}

export function getTodayDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function getTodayQuestion(): Promise<{ id: number; question: string } | null> {
  const date = getTodayDate();
  const rs = await db.execute({
    sql: "SELECT id, question FROM questions WHERE date = ?",
    args: [date],
  });
  if (rs.rows.length === 0) return null;
  return { id: Number(rs.rows[0].id), question: String(rs.rows[0].question) };
}

export async function saveQuestion(question: string): Promise<{ id: number; question: string }> {
  const date = getTodayDate();
  const rs = await db.execute({
    sql: "INSERT OR REPLACE INTO questions (date, question) VALUES (?, ?)",
    args: [date, question],
  });
  const inserted = await db.execute({
    sql: "SELECT id, question FROM questions WHERE date = ?",
    args: [date],
  });
  return { id: Number(inserted.rows[0].id), question: String(inserted.rows[0].question) };
}

export async function getAnswer(questionId: number, userToken: string): Promise<string | null> {
  const rs = await db.execute({
    sql: "SELECT answer FROM answers WHERE question_id = ? AND user_token = ?",
    args: [questionId, userToken],
  });
  if (rs.rows.length === 0) return null;
  return String(rs.rows[0].answer);
}

export async function saveAnswer(questionId: number, userToken: string, answer: string): Promise<void> {
  await db.execute({
    sql: "INSERT OR REPLACE INTO answers (question_id, user_token, answer) VALUES (?, ?, ?)",
    args: [questionId, userToken, answer],
  });
}

export async function getPublicAnswers(
  questionId: number,
  limit = 10
): Promise<{ text: string; count: number }[]> {
  const rs = await db.execute({
    sql: "SELECT answer FROM answers WHERE question_id = ? ORDER BY created_at ASC",
    args: [questionId],
  });

  // Count duplicates (case-insensitive trim)
  const counts = new Map<string, { text: string; count: number }>();
  for (const row of rs.rows) {
    const raw = String(row.answer).trim();
    const key = raw.toLowerCase();
    if (counts.has(key)) {
      counts.get(key)!.count++;
    } else {
      counts.set(key, { text: raw, count: 1 });
    }
  }

  return Array.from(counts.values()).slice(0, limit);
}

export async function getRecentQuestions(limit = 30): Promise<string[]> {
  const rs = await db.execute({
    sql: "SELECT question FROM questions ORDER BY date DESC LIMIT ?",
    args: [limit],
  });
  return rs.rows.map((r) => String(r.question));
}
