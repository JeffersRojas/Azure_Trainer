"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { ReviewQuestion, ReviewSubmitResult } from "@/lib/types";

type Phase = "loading" | "review" | "done" | "empty" | "error";

interface FinalizeResult {
  mastery: number;
  passed: boolean;
  total: number;
  correct: number;
}

export default function ReviewPage() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [questions, setQuestions] = useState<ReviewQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [result, setResult] = useState<ReviewSubmitResult | null>(null);
  const [final, setFinal] = useState<FinalizeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shownAt = useRef<number>(Date.now());

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/review/queue");
        if (!res.ok) throw new Error((await res.json()).error ?? "Error");
        const data = (await res.json()) as { questions: ReviewQuestion[] };
        setQuestions(data.questions);
        setPhase(data.questions.length ? "review" : "empty");
        shownAt.current = Date.now();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error");
        setPhase("error");
      }
    })();
  }, []);

  const question = questions[index];

  function toggleOption(id: string) {
    if (result) return;
    if (question.q_type === "multi") {
      setSelected((prev) =>
        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
      );
    } else {
      setSelected([id]);
    }
  }

  async function submit() {
    if (!question || selected.length === 0) return;
    const latencyMs = Date.now() - shownAt.current;
    const res = await fetch("/api/review/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId: question.id, selectedIds: selected, latencyMs }),
    });
    if (!res.ok) {
      setError((await res.json()).error ?? "Error");
      return;
    }
    setResult((await res.json()) as ReviewSubmitResult);
  }

  async function next() {
    if (index + 1 < questions.length) {
      setIndex(index + 1);
      setSelected([]);
      setResult(null);
      shownAt.current = Date.now();
      return;
    }
    const res = await fetch("/api/review/finalize", { method: "POST" });
    if (!res.ok) {
      setError((await res.json()).error ?? "Error");
      return;
    }
    setFinal((await res.json()) as FinalizeResult);
    setPhase("done");
  }

  if (phase === "loading") {
    return <p className="muted">Cargando checkpoint...</p>;
  }

  if (phase === "error") {
    return (
      <div className="surface p-6" style={{ borderColor: "var(--danger)" }}>
        <p style={{ color: "var(--danger)" }}>{error}</p>
      </div>
    );
  }

  if (phase === "empty") {
    return <EmptyState />;
  }

  if (phase === "done" && final) {
    return (
      <div
        className="surface p-6"
        style={{ borderColor: final.passed ? "var(--ok)" : "var(--danger)" }}
      >
        <h1 className="text-xl font-bold">
          {final.passed ? "Checkpoint superado" : "Checkpoint no superado"}
        </h1>
        <p className="muted mt-2 text-sm">
          Dominio obtenido: {(final.mastery * 100).toFixed(1)}% ·{" "}
          {final.correct}/{final.total} correctas.
        </p>
        <p className="muted mt-1 text-sm">
          {final.passed
            ? "Se desbloqueó el contenido nuevo."
            : "Se generará refuerzo sobre los puntos fallados. El avance sigue bloqueado."}
        </p>
        <div className="mt-5 flex gap-3">
          <Link href="/dashboard" className="btn btn-primary">
            Volver al panel
          </Link>
          {!final.passed && (
            <button className="btn" onClick={() => location.reload()}>
              Repetir repaso
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!question) return null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <span className="pill">
          Pregunta {index + 1} de {questions.length}
        </span>
        <span className="pill">{question.module_title}</span>
      </div>

      <div className="surface p-6">
        <p className="text-base font-medium">{question.stem_es}</p>

        <div className="mt-5 flex flex-col gap-3">
          {question.options.map((o) => {
            let state: string | undefined;
            if (result) {
              if (result.correct_ids.includes(o.id)) state = "correct";
              else if (selected.includes(o.id)) state = "wrong";
            } else if (selected.includes(o.id)) {
              state = "selected";
            }
            return (
              <button
                key={o.id}
                className="option"
                data-state={state}
                onClick={() => toggleOption(o.id)}
              >
                <span className="muted">{o.id.toUpperCase()}.</span>
                <span>{o.text_es}</span>
              </button>
            );
          })}
        </div>

        {result && (
          <div
            className="mt-5 rounded-lg p-4 text-sm"
            style={{
              border: `1px solid ${result.correct ? "var(--ok)" : "var(--danger)"}`,
              background: `color-mix(in srgb, ${
                result.correct ? "var(--ok)" : "var(--danger)"
              } 10%, transparent)`,
            }}
          >
            <p className="font-semibold">
              {result.correct ? "Correcto" : "Incorrecto"}
            </p>
            {result.explanation_es && (
              <p className="muted mt-1">{result.explanation_es}</p>
            )}
          </div>
        )}

        <div className="mt-6 flex justify-end gap-3">
          {!result ? (
            <button
              className="btn btn-primary"
              onClick={submit}
              disabled={selected.length === 0}
            >
              Responder
            </button>
          ) : (
            <button className="btn btn-primary" onClick={next}>
              {index + 1 < questions.length ? "Siguiente" : "Ver resultado"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="surface p-6" style={{ borderColor: "var(--ok)" }}>
      <h1 className="text-xl font-bold">Sin repasos pendientes</h1>
      <p className="muted mt-2 text-sm">
        No hay preguntas vencidas. El checkpoint se considera superado.
      </p>
      <Link href="/dashboard" className="btn btn-primary mt-5">
        Volver al panel
      </Link>
    </div>
  );
}
