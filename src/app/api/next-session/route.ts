import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getPrimaryTrack } from "@/lib/queries";
import { getSessionState } from "@/lib/gatekeeper";

/** Expone el estado de la sesión diaria y si el avance está bloqueado. */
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

  const state = await getSessionState(supabase, user.id, track.id);
  return NextResponse.json({ track_id: track.id, ...state });
}
