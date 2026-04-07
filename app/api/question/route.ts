import { NextResponse } from "next/server";
import { getTodayQuestion, saveQuestion, getRecentQuestions, initDB } from "@/lib/db";
import { generateDailyQuestion, isTooSimilarToExisting } from "@/lib/groq";

const MAX_DEDUP_ATTEMPTS = 5;

async function generateUniqueQuestion(): Promise<string> {
  const recent = await getRecentQuestions(60);

  for (let i = 0; i < MAX_DEDUP_ATTEMPTS; i++) {
    const question = await generateDailyQuestion(recent);

    if (!isTooSimilarToExisting(question, recent)) {
      return question;
    }

    console.warn(`[question] Attempt ${i + 1}: too similar, regenerating. Q: "${question}"`);
  }

  throw new Error("Could not generate a unique question after multiple attempts");
}

export async function GET() {
  try {
    await initDB();
    let question = await getTodayQuestion();

    if (!question) {
      const generated = await generateUniqueQuestion();
      question = await saveQuestion(generated);
    }

    return NextResponse.json(question);
  } catch (error) {
    console.error("Failed to get question:", error);
    return NextResponse.json({ error: "Не удалось получить вопрос" }, { status: 500 });
  }
}

export async function POST() {
  try {
    await initDB();
    const generated = await generateUniqueQuestion();
    const question = await saveQuestion(generated);
    return NextResponse.json(question);
  } catch (error) {
    console.error("Failed to generate question:", error);
    return NextResponse.json({ error: "Не удалось сгенерировать вопрос" }, { status: 500 });
  }
}
