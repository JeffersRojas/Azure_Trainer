/** Tipos compartidos del dominio bAzure Trainer. */

export type TrackId = "az104" | "az305" | "combined";

export type LessonBlockType =
  | "prose"
  | "diagram"
  | "cli"
  | "comparison_table"
  | "callout"
  | "exam_tip";

export type QuestionType = "mcq" | "multi" | "ordering" | "open";

export type RatingKey = "again" | "hard" | "good" | "easy";
export type CardStateKey = "new" | "learning" | "review" | "relearning";

export interface Domain {
  id: string;
  track_id: string;
  code: string;
  name_es: string;
  weight_pct: number;
}

export interface DomainWithMastery extends Domain {
  mastery: number;
  card_count: number;
}

export interface SessionState {
  locked: boolean;
  reason: "review_threshold" | "ready";
  due_count: number;
  required_mastery: number;
  current_mastery: number;
  gate_passed: boolean;
  stage: SessionStage;
}

export type SessionStage =
  | "checkpoint"
  | "lesson"
  | "practice"
  | "feynman"
  | "closed";

/** Pregunta sanitizada (sin la respuesta correcta) para enviar al cliente. */
export interface ReviewQuestion {
  id: string;
  module_title: string;
  q_type: QuestionType;
  stem_es: string;
  options: { id: string; text_es: string }[];
  difficulty: number;
}

export interface ReviewSubmitResult {
  correct: boolean;
  correct_ids: string[];
  explanation_es: string | null;
  rating: RatingKey;
}
