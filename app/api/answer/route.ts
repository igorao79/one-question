import { NextRequest, NextResponse } from "next/server";
import { getAnswer, saveAnswer, initDB } from "@/lib/db";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const token = searchParams.get("token");
  const questionId = searchParams.get("questionId");

  if (!token || !questionId) {
    return NextResponse.json({ error: "token и questionId обязательны" }, { status: 400 });
  }

  try {
    await initDB();
    const answer = await getAnswer(Number(questionId), token);
    return NextResponse.json({ answer });
  } catch (error) {
    console.error("Failed to get answer:", error);
    return NextResponse.json({ error: "Не удалось получить ответ" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { token, questionId, answer } = body;

    if (!token || !questionId || !answer?.trim()) {
      return NextResponse.json({ error: "token, questionId и answer обязательны" }, { status: 400 });
    }

    if (answer.trim().length < 2) {
      return NextResponse.json({ error: "Ответ слишком короткий" }, { status: 400 });
    }

    if (answer.trim().length > 2000) {
      return NextResponse.json({ error: "Ответ слишком длинный" }, { status: 400 });
    }

    await initDB();
    await saveAnswer(Number(questionId), token, answer.trim());
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to save answer:", error);
    return NextResponse.json({ error: "Не удалось сохранить ответ" }, { status: 500 });
  }
}
