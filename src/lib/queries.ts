import type { SupabaseClient } from "@supabase/supabase-js";
import { masteryFromCards } from "@/lib/fsrs";
import type {
  DomainWithMastery,
  ReviewQuestion,
} from "@/lib/types";

const PUBLIC_COLUMNS = "id, module_id, q_type, stem_es, options, difficulty";

type RawOption = { id: string; text_es: string; is_correct?: boolean };
type RawQuestion = {
  id: string;
  module_id: string;
  q_type: string;
  stem_es: string;
  options: RawOption[] | null;
  difficulty: number;
};

/** Quita la respuesta correcta antes de enviar la pregunta al cliente. */
export function sanitizeQuestion(
  q: RawQuestion,
  moduleTitle: string,
): ReviewQuestion {
  return {
    id: q.id,
    module_title: moduleTitle,
    q_type: q.q_type as ReviewQuestion["q_type"],
    stem_es: q.stem_es,
    difficulty: q.difficulty,
    options: (q.options ?? []).map((o) => ({ id: o.id, text_es: o.text_es })),
  };
}

export async function getPrimaryTrack(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from("tracks")
    .select("*")
    .order("id")
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Dominios del track con su dominio calculado a partir de las tarjetas. */
export async function getDomainsWithMastery(
  supabase: SupabaseClient,
  userId: string,
  trackId: string,
): Promise<DomainWithMastery[]> {
  const { data: domains, error } = await supabase
    .from("domains")
    .select("*")
    .eq("track_id", trackId)
    .order("code");
  if (error) throw error;
  if (!domains?.length) return [];

  const { data: modules } = await supabase
    .from("modules")
    .select("id, domain_id")
    .in("domain_id", domains.map((d) => d.id));
  const moduleToDomain = new Map(
    (modules ?? []).map((m) => [m.id, m.domain_id as string]),
  );
  const moduleIds = (modules ?? []).map((m) => m.id);

  const { data: questions } = moduleIds.length
    ? await supabase.from("questions").select("id, module_id").in("module_id", moduleIds)
    : { data: [] as { id: string; module_id: string }[] };
  const questionToDomain = new Map(
    (questions ?? []).map((q) => [q.id, moduleToDomain.get(q.module_id)]),
  );

  const { data: cards } = await supabase
    .from("fsrs_cards")
    .select("question_id, stability")
    .eq("user_id", userId);

  const byDomain = new Map<string, { stability: number | null }[]>();
  for (const c of cards ?? []) {
    const dom = questionToDomain.get(c.question_id);
    if (!dom) continue;
    const list = byDomain.get(dom) ?? [];
    list.push({ stability: c.stability });
    byDomain.set(dom, list);
  }

  return domains.map((d) => {
    const rows = byDomain.get(d.id) ?? [];
    return {
      ...d,
      mastery: masteryFromCards(rows),
      card_count: rows.length,
    } as DomainWithMastery;
  });
}

/** Preguntas vencidas del track, sanitizadas y listas para el checkpoint. */
export async function getDueQuestions(
  supabase: SupabaseClient,
  userId: string,
  trackId: string,
  limit = 20,
): Promise<ReviewQuestion[]> {
  const { data: modules } = await supabase
    .from("modules")
    .select("id, title_es, domains!inner(track_id)")
    .eq("domains.track_id", trackId);
  const moduleTitle = new Map((modules ?? []).map((m) => [m.id, m.title_es as string]));
  const moduleIds = (modules ?? []).map((m) => m.id);
  if (!moduleIds.length) return [];

  const { data: questions } = await supabase
    .from("questions")
    .select(PUBLIC_COLUMNS)
    .in("module_id", moduleIds);
  const qById = new Map((questions ?? []).map((q) => [q.id, q as RawQuestion]));

  const { data: cards } = await supabase
    .from("fsrs_cards")
    .select("question_id, due_at")
    .eq("user_id", userId)
    .lte("due_at", new Date().toISOString())
    .order("due_at")
    .limit(limit);

  const result: ReviewQuestion[] = [];
  for (const c of cards ?? []) {
    const q = qById.get(c.question_id);
    if (!q) continue;
    result.push(sanitizeQuestion(q, moduleTitle.get(q.module_id) ?? ""));
  }
  return result;
}

export async function getDueCount(
  supabase: SupabaseClient,
  userId: string,
  trackId: string,
): Promise<number> {
  const due = await getDueQuestions(supabase, userId, trackId, 200);
  return due.length;
}

/** Sesión diaria del usuario (se crea si no existe). */
export async function getOrCreateTodaySession(
  supabase: SupabaseClient,
  userId: string,
) {
  const today = new Date().toISOString().slice(0, 10);

  // Bucle lectura/inserción: en dev (doble render de React Strict Mode) dos
  // peticiones intentan crear la misma fila; la perdedora recibe 23505 y
  // reintenta la lectura tras un breve retraso, cuando la fila ya es visible.
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: existing, error: readError } = await supabase
      .from("daily_sessions")
      .select("*")
      .eq("user_id", userId)
      .eq("session_date", today)
      .maybeSingle();
    if (readError) throw readError;
    if (existing) return existing;

    const { data, error } = await supabase
      .from("daily_sessions")
      .insert({ user_id: userId, session_date: today, stage: "checkpoint" })
      .select("*")
      .single();
    if (!error) return data;
    if (error.code !== "23505") throw error;

    await new Promise((r) => setTimeout(r, 80));
  }

  throw new Error("No se pudo obtener ni crear la sesión diaria");
}

export async function getStreak(supabase: SupabaseClient, userId: string) {
  const { data } = await supabase
    .from("streaks")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  return data ?? { user_id: userId, current: 0, longest: 0, last_day: null };
}

/**
 * Devuelve el siguiente módulo aún no iniciado (sin tarjetas) junto a su lección.
 * Ordena por dominio (código) y luego por order_idx.
 */
export async function getNextLesson(
  supabase: SupabaseClient,
  userId: string,
  trackId: string,
) {
  const { data: domains } = await supabase
    .from("domains")
    .select("id, code, name_es")
    .eq("track_id", trackId)
    .order("code");
  if (!domains?.length) return null;

  const { data: modules } = await supabase
    .from("modules")
    .select("id, domain_id, order_idx, title_es")
    .in("domain_id", domains.map((d) => d.id));
  if (!modules?.length) return null;

  const domainCode = new Map(domains.map((d) => [d.id, d.code]));
  const ordered = [...modules].sort((a, b) => {
    const dc = (domainCode.get(a.domain_id) ?? "").localeCompare(
      domainCode.get(b.domain_id) ?? "",
    );
    return dc !== 0 ? dc : a.order_idx - b.order_idx;
  });

  const { data: cards } = await supabase
    .from("fsrs_cards")
    .select("question_id, questions!inner(module_id)")
    .eq("user_id", userId);
  const startedModules = new Set(
    (cards ?? []).map(
      (c) => (c.questions as unknown as { module_id: string }).module_id,
    ),
  );

  const next = ordered.find((m) => !startedModules.has(m.id));
  if (!next) return null;

  const { data: blocks } = await supabase
    .from("lesson_blocks")
    .select("*")
    .eq("module_id", next.id)
    .order("order_idx");

  return { module: next, blocks: blocks ?? [] };
}

/** Crea tarjetas FSRS (nuevas, vencidas ya) para todas las preguntas del módulo. */
export async function ensureCardsForModule(
  supabase: SupabaseClient,
  userId: string,
  moduleId: string,
) {
  const { data: questions } = await supabase
    .from("questions")
    .select("id")
    .eq("module_id", moduleId);
  if (!questions?.length) return 0;

  const { data: existing } = await supabase
    .from("fsrs_cards")
    .select("question_id")
    .eq("user_id", userId)
    .in("question_id", questions.map((q) => q.id));
  const have = new Set((existing ?? []).map((e) => e.question_id));

  const toInsert = questions
    .filter((q) => !have.has(q.id))
    .map((q) => ({
      user_id: userId,
      question_id: q.id,
      state: "new",
      due_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    }));
  if (!toInsert.length) return 0;

  const { error } = await supabase.from("fsrs_cards").insert(toInsert);
  if (error) throw error;
  return toInsert.length;
}
