// Verifica conexión y existencia de las tablas del esquema.
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const db = createClient(url, key, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const TABLES = [
  "tracks",
  "domains",
  "modules",
  "lesson_blocks",
  "questions",
  "fsrs_cards",
  "review_attempts",
  "case_studies",
  "case_tabs",
  "case_questions",
  "sla_exercises",
  "feynman_challenges",
  "evaluations",
  "user_progress",
  "daily_sessions",
  "streaks",
];

let missing = 0;
for (const t of TABLES) {
  const { error } = await db.from(t).select("*", { count: "exact", head: true });
  if (error) {
    missing++;
    console.log(`FALTA  ${t}  -> ${error.message}`);
  } else {
    console.log(`OK     ${t}`);
  }
}

console.log(missing === 0 ? "\nTODAS LAS TABLAS EXISTEN" : `\nFALTAN ${missing} TABLA(S)`);
process.exit(0);
