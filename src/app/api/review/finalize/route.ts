import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { finalizeCheckpoint } from "@/lib/gatekeeper";

/** Cierra el checkpoint: calcula dominio y desbloquea (o no) la lección. */
export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const result = await finalizeCheckpoint(supabase, user.id);
  return NextResponse.json(result);
}
