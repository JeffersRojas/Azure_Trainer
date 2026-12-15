import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getDomainsWithMastery,
  getDueCount,
  getOrCreateTodaySession,
} from "@/lib/queries";
import type { SessionState } from "@/lib/types";

/** Umbral mínimo de dominio exigido en el checkpoint para desbloquear la lección. */
export const REVIEW_THRESHOLD = 0.75;

/**
 * Estado de la sesión diaria: si el checkpoint bloquea el avance y el
 * dominio actual ponderado por peso del examen.
 */
export async function getSessionState(
  supabase: SupabaseClient,
  userId: string,
  trackId: string,
): Promise<SessionState> {
  const session = await getOrCreateTodaySession(supabase, userId);
  const [dueCount, domains] = await Promise.all([
    getDueCount(supabase, userId, trackId),
    getDomainsWithMastery(supabase, userId, trackId),
  ]);

  const totalWeight =
    domains.reduce((acc, d) => acc + Number(d.weight_pct), 0) || 1;
  const currentMastery =
    domains.reduce((acc, d) => acc + Number(d.weight_pct) * d.mastery, 0) /
    totalWeight;

  const locked = dueCount > 0 && !session.gate_passed;
  let stage = session.stage as SessionState["stage"];
  if (session.gate_passed && stage === "checkpoint") stage = "lesson";

  return {
    locked,
    reason: locked ? "review_threshold" : "ready",
    due_count: dueCount,
    required_mastery: REVIEW_THRESHOLD,
    current_mastery: Number(currentMastery.toFixed(4)),
    gate_passed: session.gate_passed,
    stage,
  };
}

/** Actualiza la racha diaria del usuario. */
async function bumpStreak(supabase: SupabaseClient, userId: string) {
  const today = new Date().toISOString().slice(0, 10);
  const { data } = await supabase
    .from("streaks")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (!data) {
    const { error } = await supabase
      .from("streaks")
      .insert({ user_id: userId, current: 1, longest: 1, last_day: today });
    // Ignora la carrera si otra petición ya creó la racha del usuario.
    if (error && error.code !== "23505") throw error;
    return;
  }
  if (data.last_day === today) return;

  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const current = data.last_day === yesterday ? data.current + 1 : 1;
  await supabase
    .from("streaks")
    .update({
      current,
      longest: Math.max(current, data.longest),
      last_day: today,
    })
    .eq("user_id", userId);
}

/**
 * Cierra el checkpoint a partir de los intentos registrados hoy.
 * Si el dominio >= umbral, desbloquea la lección y actualiza la racha.
 */
export async function finalizeCheckpoint(
  supabase: SupabaseClient,
  userId: string,
) {
  const startOfDay = `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`;
  const session = await getOrCreateTodaySession(supabase, userId);

  const { data: attempts } = await supabase
    .from("review_attempts")
    .select("is_correct")
    .eq("user_id", userId)
    .gte("created_at", startOfDay);

  const total = attempts?.length ?? 0;
  const correct = (attempts ?? []).filter((a) => a.is_correct).length;
  const mastery = total > 0 ? correct / total : 1;
  const passed = mastery >= REVIEW_THRESHOLD;

  await supabase
    .from("daily_sessions")
    .update({
      review_mastery: mastery,
      gate_passed: passed,
      stage: passed ? "lesson" : "checkpoint",
    })
    .eq("id", session.id)
    .eq("user_id", userId);

  if (passed) await bumpStreak(supabase, userId);

  return { mastery: Number(mastery.toFixed(4)), passed, total, correct };
}
