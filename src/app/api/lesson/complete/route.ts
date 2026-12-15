import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ensureCardsForModule } from "@/lib/queries";

/** Marca una lección como completada: genera las tarjetas para el próximo repaso. */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const { moduleId } = (await request.json()) as { moduleId?: string };
  if (!moduleId) {
    return NextResponse.json({ error: "Falta moduleId" }, { status: 400 });
  }

  const created = await ensureCardsForModule(supabase, user.id, moduleId);
  return NextResponse.json({ created_cards: created });
}
