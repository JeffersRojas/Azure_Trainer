// Seed de contenido en español (AZ-104) — lecciones profundas.
// Idempotente: usa IDs deterministas y upsert (onConflict).
// Requiere que las tablas existan (migración 0001_init.sql aplicada).
import { createClient } from "@supabase/supabase-js";
import { TRACK, DOMAINS, MODULES } from "./content/az104.mjs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const db = createClient(url, key, {
  auth: { autoRefreshToken: false, persistSession: false },
});

/** UUID determinista para poder re-ejecutar el seed sin duplicar. */
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

async function main() {
  console.log(`Sembrando contenido ${TRACK.exam_code}...`);

  await db.from("tracks").upsert(TRACK, { onConflict: "id" });

  for (const d of DOMAINS) {
    await db.from("domains").upsert(
      { id: id(d.n), track_id: TRACK.id, code: d.code, name_es: d.name_es, weight_pct: d.weight },
      { onConflict: "id" },
    );
  }

  let blockCounter = 30000;
  let questionCount = 0;

  for (const m of MODULES) {
    await db.from("modules").upsert(
      {
        id: id(m.n),
        domain_id: id(m.domain),
        order_idx: m.order,
        title_es: m.title,
        content_version: 1,
        translation_status: "reviewed",
        sources: [
          { repo: "MicrosoftLearning/AZ-104-MicrosoftAzureAdministrator", note: "adaptado al español" },
          { repo: "undergroundwires/Azure-in-bullet-points", note: "referencia técnica" },
        ],
      },
      { onConflict: "id" },
    );

    // Reemplaza los bloques del módulo para reflejar el contenido actual.
    await db.from("lesson_blocks").delete().eq("module_id", id(m.n));
    for (let i = 0; i < m.blocks.length; i++) {
      const b = m.blocks[i];
      const { error } = await db.from("lesson_blocks").upsert(
        {
          id: id(++blockCounter),
          module_id: id(m.n),
          order_idx: i + 1,
          block_type: b.type,
          payload: b.payload,
          lang: b.lang ?? null,
        },
        { onConflict: "id" },
      );
      if (error) throw new Error(`Bloque ${b.type} del módulo ${m.n}: ${error.message}`);
    }

    for (const q of m.questions) {
      const { error } = await db.from("questions").upsert(
        {
          id: id(q.n),
          module_id: id(m.n),
          q_type: q.type,
          stem_es: q.stem,
          options: q.options.map(([oid, text]) => ({
            id: oid,
            text_es: text,
            is_correct: q.correct.includes(oid),
          })),
          answer_key: { correctIds: q.correct },
          explanation_es: q.explanation,
          difficulty: 2,
        },
        { onConflict: "id" },
      );
      if (error) throw new Error(`Pregunta ${q.n}: ${error.message}`);
      questionCount++;
    }
  }

  const totalBlocks = MODULES.reduce((a, m) => a + m.blocks.length, 0);
  console.log(
    `Listo: ${DOMAINS.length} dominios, ${MODULES.length} módulos, ${totalBlocks} bloques, ${questionCount} preguntas.`,
  );
}

main().catch((e) => {
  console.error("Error en el seed:", e.message);
  process.exit(1);
});
