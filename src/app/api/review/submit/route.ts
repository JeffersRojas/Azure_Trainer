import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ratingFromAnswer, scheduleCard, type FsrsCardRow } from "@/lib/fsrs";

interface SubmitBody {
  questionId?: string;
  selectedIds?: string[];
  latencyMs?: number;
}

/** Califica una respuesta, actualiza la tarjeta FSRS y registra el intento. */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const body = (await request.json()) as SubmitBody;
  const { questionId, selectedIds = [], latencyMs = 0 } = body;
  if (!questionId) {
    return NextResponse.json({ error: "Falta questionId" }, { status: 400 });
  }

  const { data: question, error: qErr } = await supabase
    .from("questions")
    .select("id, answer_key, explanation_es")
    .eq("id", questionId)
    .single();
  if (qErr || !question) {
    return NextResponse.json({ error: "Pregunta no encontrada" }, { status: 404 });
  }

  const correctIds: string[] = question.answer_key?.correctIds ?? [];
  const expected = new Set(correctIds);
  const given = new Set(selectedIds);
  const correct =
    expected.size === given.size &&
    [...expected].every((id) => given.has(id));

  const rating = ratingFromAnswer(correct, latencyMs);
  const now = new Date();

  const { data: existing } = await supabase
    .from("fsrs_cards")
    .select("*")
    .eq("user_id", user.id)
    .eq("question_id", questionId)
    .maybeSingle();

  const scheduled = scheduleCard((existing as FsrsCardRow) ?? null, rating, now);

  if (existing) {
    await supabase
      .from("fsrs_cards")
      .update(scheduled)
      .eq("user_id", user.id)
      .eq("question_id", questionId);
  } else {
    // upsert: tolera doble envío concurrente sobre el índice único (user_id, question_id).
    await supabase.from("fsrs_cards").upsert(
      {
        user_id: user.id,
        question_id: questionId,
        ...scheduled,
      },
      { onConflict: "user_id,question_id" },
    );
  }

  await supabase.from("review_attempts").insert({
    user_id: user.id,
    question_id: questionId,
    is_correct: correct,
    rating,
    latency_ms: latencyMs,
  });

  return NextResponse.json({
    correct,
    correct_ids: correctIds,
    explanation_es: question.explanation_es,
    rating,
  });
}
