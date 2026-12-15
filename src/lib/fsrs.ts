import {
  createEmptyCard,
  fsrs,
  Rating,
  State,
  type Card,
} from "ts-fsrs";
import type { CardStateKey, RatingKey } from "@/lib/types";

/** Planificador FSRS determinista (sin fuzz) para que los repasos sean auditables. */
const scheduler = fsrs({ enable_fuzz: false });

const RATING_MAP: Record<RatingKey, Rating> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
};

const STATE_TO_KEY: Record<number, CardStateKey> = {
  [State.New]: "new",
  [State.Learning]: "learning",
  [State.Review]: "review",
  [State.Relearning]: "relearning",
};

const KEY_TO_STATE: Record<CardStateKey, State> = {
  new: State.New,
  learning: State.Learning,
  review: State.Review,
  relearning: State.Relearning,
};

/** Fila de `fsrs_cards` tal como vive en la base de datos. */
export interface FsrsCardRow {
  stability: number | null;
  difficulty: number | null;
  reps: number | null;
  lapses: number | null;
  state: string | null;
  due_at: string | null;
  last_review_at: string | null;
}

/** Convierte una fila de BD al modelo Card de ts-fsrs. */
export function rowToCard(row: FsrsCardRow | null, now = new Date()): Card {
  if (!row) return createEmptyCard(now);
  return {
    due: row.due_at ? new Date(row.due_at) : now,
    stability: row.stability ?? 0,
    difficulty: row.difficulty ?? 0,
    elapsed_days: 0,
    scheduled_days: 0,
    reps: row.reps ?? 0,
    lapses: row.lapses ?? 0,
    state: KEY_TO_STATE[(row.state as CardStateKey) ?? "new"] ?? State.New,
    last_review: row.last_review_at ? new Date(row.last_review_at) : undefined,
  };
}

/**
 * Traduce el desempeño del usuario en una calificación FSRS.
 * Rápido y correcto => "easy"; lento y correcto => "hard"; incorrecto => "again".
 */
export function ratingFromAnswer(isCorrect: boolean, latencyMs: number): RatingKey {
  if (!isCorrect) return "again";
  if (latencyMs > 20_000) return "hard";
  if (latencyMs < 6_000) return "easy";
  return "good";
}

export interface ScheduledCard {
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
  state: CardStateKey;
  due_at: string;
  last_review_at: string;
}

/** Aplica FSRS y devuelve los campos listos para persistir. */
export function scheduleCard(
  row: FsrsCardRow | null,
  rating: RatingKey,
  now = new Date(),
): ScheduledCard {
  const card = rowToCard(row, now);
  const previews = scheduler.repeat(card, now) as unknown as Record<
    number,
    { card: Card }
  >;
  const next = previews[RATING_MAP[rating]].card;
  return {
    stability: next.stability,
    difficulty: next.difficulty,
    reps: next.reps,
    lapses: next.lapses,
    state: STATE_TO_KEY[next.state] ?? "new",
    due_at: next.due.toISOString(),
    last_review_at: now.toISOString(),
  };
}

/**
 * Dominio de un conjunto de tarjetas (0..1).
 * Cada tarjeta aporta según su estabilidad: a mayor estabilidad, mayor dominio.
 */
export function masteryFromCards(
  rows: Pick<FsrsCardRow, "stability">[],
): number {
  if (rows.length === 0) return 0;
  const sum = rows.reduce(
    (acc, r) => acc + Math.min((r.stability ?? 0) / 30, 1),
    0,
  );
  return sum / rows.length;
}
