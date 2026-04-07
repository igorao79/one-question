import { NextRequest, NextResponse } from "next/server";
import { getPublicAnswers, initDB } from "@/lib/db";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const questionId = searchParams.get("questionId");

  if (!questionId) {
    return NextResponse.json({ error: "questionId обязателен" }, { status: 400 });
  }

  try {
    await initDB();
    const answers = await getPublicAnswers(Number(questionId), 10);
    return NextResponse.json({ answers });
  } catch (error) {
    console.error("Failed to get public answers:", error);
    return NextResponse.json({ error: "Не удалось получить ответы" }, { status: 500 });
  }
}
