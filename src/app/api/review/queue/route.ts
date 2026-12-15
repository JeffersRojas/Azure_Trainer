import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getDueQuestions, getPrimaryTrack } from "@/lib/queries";

/** Devuelve las preguntas vencidas (sanitizadas) para el checkpoint. */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const track = await getPrimaryTrack(supabase);
  if (!track) {
    return NextResponse.json({ error: "Sin contenido cargado" }, { status: 404 });
  }

  const questions = await getDueQuestions(supabase, user.id, track.id);
  return NextResponse.json({ questions });
}
