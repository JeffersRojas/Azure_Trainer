import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import {
  getDomainsWithMastery,
  getNextLesson,
  getPrimaryTrack,
  getStreak,
} from "@/lib/queries";
import { getSessionState } from "@/lib/gatekeeper";

const STAGES = [
  { key: "checkpoint", label: "Repaso bloqueante" },
  { key: "lesson", label: "Lección" },
  { key: "practice", label: "Práctica" },
  { key: "feynman", label: "Explícalo tú" },
  { key: "closed", label: "Cierre" },
] as const;

const pct = (n: number) => `${(n * 100).toFixed(0)}%`;

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const track = await getPrimaryTrack(supabase);
  if (!track) {
    return (
      <div className="surface p-6">
        <h2 className="text-lg font-semibold">Sin contenido cargado</h2>
        <p className="muted mt-2 text-sm">
          Ejecuta el seed para cargar los módulos de AZ-104:
          <br />
          <code>npm run seed</code>
        </p>
      </div>
    );
  }

  const [state, domains, nextLesson, streak] = await Promise.all([
    getSessionState(supabase, user.id, track.id),
    getDomainsWithMastery(supabase, user.id, track.id),
    getNextLesson(supabase, user.id, track.id),
    getStreak(supabase, user.id),
  ]);

  const currentStageIndex = Math.max(
    STAGES.findIndex((s) => s.key === (state.gate_passed ? "lesson" : "checkpoint")),
    0,
  );

  const weightSum = domains.reduce((a, d) => a + Number(d.weight_pct ?? 0), 0);
  const overallMastery =
    weightSum > 0
      ? domains.reduce((a, d) => a + d.mastery * Number(d.weight_pct ?? 0), 0) / weightSum
      : 0;

  return (
    <div className="flex flex-col gap-6">
      {/* HERO: título + stepper de etapas del día */}
      <section className="surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold">{track.title_es}</h1>
            <p className="muted text-sm">Sesión diaria · etapa actual: {state.stage}</p>
          </div>
          <span className="pill">Umbral de repaso: {pct(state.required_mastery)}</span>
        </div>

        <ol className="stepper mt-5">
          {STAGES.map((s, i) => {
            const st =
              i < currentStageIndex ? "done" : i === currentStageIndex ? "current" : "pending";
            return (
              <li key={s.key} className="step" data-state={st}>
                <span className="step-dot">{st === "done" ? "✓" : i + 1}</span>
                {s.label}
              </li>
            );
          })}
        </ol>
      </section>

      {/* MÉTRICAS */}
      <section className="stat-grid">
        <div className="stat">
          <span className="stat-value">{streak.current}</span>
          <span className="stat-label">Racha actual (días)</span>
        </div>
        <div className="stat">
          <span className="stat-value">{streak.longest}</span>
          <span className="stat-label">Racha más larga</span>
        </div>
        <div className="stat">
          <span
            className="stat-value"
            style={{ color: state.locked ? "var(--warn)" : "var(--ok)" }}
          >
            {state.due_count}
          </span>
          <span className="stat-label">Preguntas por repasar</span>
        </div>
        <div className="stat">
          <span className="stat-value">{pct(overallMastery)}</span>
          <span className="stat-label">Dominio global ponderado</span>
        </div>
      </section>

      {/* GATEKEEPER: repaso bloqueante vs desbloqueado */}
      {state.locked ? (
        <section className="surface p-6" style={{ borderColor: "var(--warn)" }}>
          <div className="flex items-center gap-2">
            <span className="pill" style={{ borderColor: "var(--warn)", color: "var(--warn)" }}>
              Bloqueado
            </span>
            <h2 className="text-lg font-semibold">Checkpoint de repaso bloqueante</h2>
          </div>
          <p className="muted mt-2 text-sm">
            Tienes {state.due_count} pregunta(s) vencida(s). Alcanza el umbral para
            desbloquear contenido nuevo.
          </p>
          <div className="mt-4 flex items-center gap-3">
            <div className="bar bar-lg flex-1">
              <span style={{ width: `${Math.min(state.current_mastery * 100, 100)}%` }} />
            </div>
            <span className="muted text-sm" style={{ whiteSpace: "nowrap" }}>
              {(state.current_mastery * 100).toFixed(1)}% / {pct(state.required_mastery)}
            </span>
          </div>
          <Link href="/review" className="btn btn-primary mt-5">
            Iniciar repaso obligatorio
          </Link>
        </section>
      ) : (
        <section className="surface p-6" style={{ borderColor: "var(--ok)" }}>
          <div className="flex items-center gap-2">
            <span className="pill" style={{ borderColor: "var(--ok)", color: "var(--ok)" }}>
              Desbloqueado
            </span>
            <h2 className="text-lg font-semibold">Contenido desbloqueado</h2>
          </div>
          <p className="muted mt-2 text-sm">
            Checkpoint superado. Continúa con la lección del día.
          </p>
          {nextLesson ? (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Link href="/lesson" className="btn btn-primary">
                Ir a la lección
              </Link>
              <span className="muted text-sm">{nextLesson.module.title_es}</span>
            </div>
          ) : (
            <p className="muted mt-4 text-sm">
              No hay módulos nuevos pendientes. Repasa o espera el próximo ciclo.
            </p>
          )}
        </section>
      )}

      {/* MAPA DE DOMINIO */}
      <section className="surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Mapa de dominio del examen</h2>
          <span className="muted text-sm">
            Dominio global: {pct(overallMastery)}
          </span>
        </div>

        <div className="domain-grid mt-4">
          {domains.length === 0 && (
            <p className="muted text-sm">Aún no hay dominios cargados.</p>
          )}
          {domains.map((d) => {
            const m = Math.min(d.mastery * 100, 100);
            const tone =
              d.mastery >= 0.75 ? "var(--ok)" : d.mastery >= 0.4 ? "var(--warn)" : "var(--accent)";
            return (
              <div key={d.id} className="domain-card">
                <div className="domain-head">
                  <div>
                    <div className="domain-name">{d.name_es}</div>
                    <div className="domain-meta">
                      {d.card_count} tarjeta(s) · peso {pct(Number(d.weight_pct))}
                    </div>
                  </div>
                  <span className="domain-mastery" style={{ color: tone }}>
                    {m.toFixed(0)}%
                  </span>
                </div>
                <div className="bar bar-lg">
                  <span style={{ width: `${m}%`, background: tone }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
