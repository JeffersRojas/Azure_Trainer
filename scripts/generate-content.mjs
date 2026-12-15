// Pipeline de generación de contenido con Google Gemini.
//
// Uso:
//   npm run generate                 -> genera todos los módulos del outline y los inserta en Supabase
//   npm run generate -- --only 301   -> genera solo el módulo n=301
//   npm run generate -- --dry-run    -> genera y guarda el JSON en scripts/content/generated/ sin tocar la BD
//
// Requiere GOOGLE_API_KEY (o GEMINI_API_KEY) en .env.local.
// El contenido generado sigue el MISMO esquema de bloques que az104.mjs, así que
// el renderizador de lecciones y el seed lo consumen sin cambios.
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { OUTLINE, ID_RANGES } from "./content/outline.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const GENERATED_DIR = join(__dirname, "content", "generated");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const apiKey = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
// Si el modelo principal está saturado (503) se prueban estos en orden.
const FALLBACK_MODELS = ["gemini-3.5-flash", "gemini-2.5-flash"];

// --- Argumentos de línea de comandos ---------------------------------------
const argv = process.argv.slice(2);
const dryRun = argv.includes("--dry-run");
const onlyIdx = argv.indexOf("--only");
const only = onlyIdx >= 0 ? Number(argv[onlyIdx + 1]) : null;

const BLOCK_TYPES = [
  "objectives",
  "prose",
  "steps",
  "scenario",
  "callout",
  "exam_tip",
  "pitfall",
  "cli",
  "comparison_table",
  "diagram",
];

const SYSTEM_PROMPT = `Eres un instructor senior certificado en Microsoft Azure que redacta material de estudio en español neutro y técnico para el examen AZ-104 (Administrator).

REGLAS OBLIGATORIAS:
1. Mantén los términos oficiales de Azure en inglés dentro del texto en español: RBAC, NSG, VNet Peering, SLA, SKU, RPO/RTO, LRS, ZRS, GRS, RA-GRS, Private Endpoint, SSPR, MFA, ExpressRoute.
2. Nada de relleno ni frases motivacionales. Explicaciones densas y verificables.
3. Cubre TODOS los puntos del temario recibido, con casos de uso y cifras concretas cuando apliquen.
4. Incluye al menos una trampa de examen (pitfall) y un tip de examen (exam_tip) con errores reales frecuentes.
5. No inventes límites, precios ni SLA: si citas un valor numérico, debe ser el oficial y conocido.

Devuelve EXCLUSIVAMENTE un objeto JSON con esta forma:
{
  "title": "título del módulo en español",
  "blocks": [
    { "type": "objectives", "payload": { "items_es": ["objetivo 1", "objetivo 2"] } },
    { "type": "prose", "payload": { "heading_es": "1. Título de sección", "text_es": "párrafo denso de 90 a 160 palabras" } },
    { "type": "comparison_table", "payload": { "title_es": "título", "headers": ["A","B","C"], "rows": [["a","b","c"]], "exam_tip_es": "..." } },
    { "type": "steps", "payload": { "title_es": "título", "items_es": ["paso 1", "paso 2"] } },
    { "type": "cli", "lang": "bash", "payload": { "caption_es": "qué hace este comando", "code": "az ..." } },
    { "type": "diagram", "payload": { "mermaid": "diagrama en texto con \\n para saltos de línea" } },
    { "type": "scenario", "payload": { "title_es": "Escenario", "text_es": "caso práctico" } },
    { "type": "callout", "payload": { "title_es": "Nota", "text_es": "..." } },
    { "type": "exam_tip", "payload": { "text_es": "..." } },
    { "type": "pitfall", "payload": { "text_es": "..." } }
  ],
  "questions": [
    { "type": "mcq", "stem": "enunciado", "options": [["a","opción A"],["b","opción B"],["c","opción C"],["d","opción D"]], "correct": ["b"], "explanation": "por qué es correcta y por qué las otras no" },
    { "type": "multi", "stem": "selecciona dos", "options": [["a","..."],["b","..."],["c","..."]], "correct": ["a","c"], "explanation": "..." }
  ]
}

Requisitos de volumen: entre 10 y 16 bloques (mínimo 4 "prose") y entre 4 y 6 preguntas. Los "prose" deben sumar suficiente detalle para una sesión de estudio de ~1 hora sobre el módulo.`;

function buildUserPrompt(entry) {
  const domainName = {
    101: "Administrar identidades y gobernanza",
    102: "Implementar y administrar almacenamiento",
    103: "Implementar y administrar cómputo",
    104: "Implementar y administrar redes virtuales",
    105: "Supervisar y mantener recursos de Azure",
  }[entry.domain];
  return `Módulo: "${entry.title}"
Dominio del examen: ${domainName}

Temario obligatorio a cubrir:
${entry.outline_es.map((t) => `- ${t}`).join("\n")}

Genera el objeto JSON.`;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Una llamada concreta a generateContent para un modelo dado. */
async function requestGemini(model, userPrompt) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: "user", parts: [{ text: userPrompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.5,
        maxOutputTokens: 32768,
      },
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    const err = new Error(`Gemini respondió ${res.status}: ${body.slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  const parts = data?.candidates?.[0]?.content?.parts ?? [];
  // Los modelos con "thinking" devuelven partes de razonamiento (thought: true)
  // antes del JSON; nos quedamos solo con las de texto real.
  const text = parts
    .filter((part) => !part.thought && typeof part.text === "string")
    .map((part) => part.text)
    .join("")
    .trim();
  if (!text) throw new Error("Gemini devolvió una respuesta vacía");
  return JSON.parse(stripFences(text));
}

/**
 * Intenta el modelo principal y luego los de respaldo. Reintenta con backoff
 * ante errores transitorios (503 alta demanda / 429 cuota).
 */
async function callGemini(userPrompt) {
  const models = [MODEL, ...FALLBACK_MODELS];
  let lastErr;
  for (const model of models) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        return await requestGemini(model, userPrompt);
      } catch (e) {
        lastErr = e;
        if (e.status !== 503 && e.status !== 429) break;
        await sleep(2000 * attempt);
      }
    }
    if (lastErr?.status === 503 || lastErr?.status === 429) {
      console.warn(`\n  ${model} saturado; probando modelo de respaldo...`);
    }
  }
  throw lastErr;
}

/** Algunos modelos envuelven el JSON en bloques ```json ... ```. */
function stripFences(text) {
  const t = text.trim();
  if (t.startsWith("```")) {
    return t.replace(/^```[a-z]*\n?/i, "").replace(/```$/i, "").trim();
  }
  return t;
}

/** Valida y normaliza la respuesta del modelo al esquema del renderizador. */
function normalize(entry, raw) {
  if (!Array.isArray(raw?.blocks) || !raw.blocks.length) {
    throw new Error("El modelo no devolvió bloques válidos");
  }
  const blocks = [];
  for (const b of raw.blocks) {
    if (!BLOCK_TYPES.includes(b?.type) || typeof b.payload !== "object") continue;
    blocks.push({ type: b.type, payload: b.payload, lang: b.lang ?? null });
  }
  if (!blocks.some((b) => b.type === "prose")) {
    throw new Error("El modelo no generó bloques 'prose'");
  }

  const questions = [];
  let qn = 0;
  for (const q of raw.questions ?? []) {
    if (!["mcq", "multi"].includes(q?.type)) continue;
    if (!Array.isArray(q.options) || q.options.length < 2) continue;
    const ids = q.options.map((o) => o[0]);
    const correct = (q.correct ?? []).filter((c) => ids.includes(c));
    if (!correct.length) continue;
    questions.push({
      n: 0,
      type: q.type,
      stem: String(q.stem ?? "").trim(),
      options: q.options.map(([oid, text]) => [oid, String(text)]),
      correct,
      explanation: String(q.explanation ?? "").trim(),
      _qn: ++qn,
    });
  }
  if (questions.length < 3) {
    throw new Error(`Solo ${questions.length} preguntas válidas (mínimo 3)`);
  }

  return { title: String(raw.title || entry.title).trim(), blocks, questions };
}

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

async function main() {
  if (!apiKey) {
    console.error("Falta GOOGLE_API_KEY (o GEMINI_API_KEY) en el entorno.");
    process.exit(1);
  }
  const targets = only ? OUTLINE.filter((e) => e.n === only) : OUTLINE;
  if (!targets.length) {
    console.error(`No hay módulo en el outline con n=${only}`);
    process.exit(1);
  }

  const db =
    !dryRun && url && serviceKey
      ? createClient(url, serviceKey, { auth: { persistSession: false } })
      : null;
  if (!dryRun && !db) {
    console.error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY (usa --dry-run).");
    process.exit(1);
  }

  await mkdir(GENERATED_DIR, { recursive: true });
  const snapshot = [];

  for (const entry of targets) {
    process.stdout.write(`Generando "${entry.title}" con ${MODEL}... `);
    const raw = await callGemini(buildUserPrompt(entry));
    const mod = normalize(entry, raw);
    console.log(`OK (${mod.blocks.length} bloques, ${mod.questions.length} preguntas)`);
    snapshot.push({ n: entry.n, domain: entry.domain, order: entry.order, ...mod });

    if (!db) continue;

    await db.from("tracks").upsert(
      { id: "az104", exam_code: "AZ-104", title_es: "Administrador de Azure (AZ-104)", pass_score: 700 },
      { onConflict: "id" },
    );
    await db.from("modules").upsert(
      {
        id: id(entry.n),
        domain_id: id(entry.domain),
        order_idx: entry.order,
        title_es: mod.title,
        content_version: 1,
        translation_status: "ai_generated",
        sources: [{ repo: "generated", note: `Gemini ${MODEL}` }],
      },
      { onConflict: "id" },
    );

    await db.from("lesson_blocks").delete().eq("module_id", id(entry.n));
    for (let i = 0; i < mod.blocks.length; i++) {
      const b = mod.blocks[i];
      const { error } = await db.from("lesson_blocks").upsert(
        {
          id: id(ID_RANGES.blockBase + entry.n * 100 + i),
          module_id: id(entry.n),
          order_idx: i + 1,
          block_type: b.type,
          payload: b.payload,
          lang: b.lang,
        },
        { onConflict: "id" },
      );
      if (error) throw new Error(`Bloque ${b.type} del módulo ${entry.n}: ${error.message}`);
    }

    for (let i = 0; i < mod.questions.length; i++) {
      const q = mod.questions[i];
      const { error } = await db.from("questions").upsert(
        {
          id: id(ID_RANGES.questionBase + entry.n * 100 + i),
          module_id: id(entry.n),
          q_type: q.type,
          stem_es: q.stem,
          options: q.options.map(([oid, text]) => ({
            id: oid,
            text_es: text,
            is_correct: q.correct.includes(oid),
          })),
          answer_key: { correctIds: q.correct },
          explanation_es: q.explanation,
          difficulty: 3,
        },
        { onConflict: "id" },
      );
      if (error) throw new Error(`Pregunta ${entry.n}/${q._qn}: ${error.message}`);
    }
  }

  const file = join(GENERATED_DIR, only ? `az104-${only}.json` : "az104-extension.json");
  await writeFile(file, JSON.stringify(snapshot, null, 2), "utf8");
  console.log(`\n${dryRun ? "Simulación" : "Insertado"} en Supabase. Snapshot: ${file}`);
}

main().catch((e) => {
  console.error("\nError en la generación:", e.message);
  process.exit(1);
});
