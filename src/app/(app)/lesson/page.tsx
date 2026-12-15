import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getNextLesson, getPrimaryTrack } from "@/lib/queries";
import { CompleteLessonButton } from "@/components/complete-lesson-button";

interface Block {
  id: string;
  order_idx: number;
  block_type: string;
  payload: Record<string, unknown>;
  lang: string | null;
}

function Card({
  tone,
  title,
  children,
}: {
  tone: string;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className="rounded-lg p-4 text-sm"
      style={{
        border: `1px solid ${tone}`,
        background: `color-mix(in srgb, ${tone} 10%, transparent)`,
      }}
    >
      {title && <strong>{title}: </strong>}
      {children}
    </div>
  );
}

function BlockRenderer({ block }: { block: Block }) {
  const p = block.payload ?? {};
  const text = String(p.text_es ?? p.text ?? "");

  switch (block.block_type) {
    case "objectives": {
      const items = (p.items_es as string[]) ?? [];
      return (
        <div className="surface p-4">
          <h3 className="text-sm font-semibold">Objetivos de la lección</h3>
          <ul className="muted mt-2 flex list-disc flex-col gap-1 pl-5 text-sm">
            {items.map((it, i) => (
              <li key={i}>{it}</li>
            ))}
          </ul>
        </div>
      );
    }

    case "prose":
      return (
        <div className="text-sm leading-relaxed">
          {p.heading_es ? (
            <h3 className="mb-1 text-base font-semibold">
              {String(p.heading_es)}
            </h3>
          ) : null}
          <p>{text}</p>
        </div>
      );

    case "steps": {
      const items = (p.items_es as string[]) ?? [];
      return (
        <div className="surface p-4">
          {p.title_es ? (
            <h3 className="text-sm font-semibold">{String(p.title_es)}</h3>
          ) : null}
          <ol className="mt-3 flex list-decimal flex-col gap-2 pl-5 text-sm">
            {items.map((it, i) => (
              <li key={i}>{it}</li>
            ))}
          </ol>
        </div>
      );
    }

    case "scenario":
      return (
        <Card tone="var(--accent)" title={String(p.title_es ?? "Escenario")}>
          {text}
        </Card>
      );

    case "callout":
      return (
        <Card tone="var(--accent)" title={String(p.title_es ?? "Nota")}>
          {text}
        </Card>
      );

    case "exam_tip":
      return (
        <Card tone="var(--warn)" title="Tip de examen">
          {text}
        </Card>
      );

    case "pitfall":
      return (
        <Card tone="var(--danger)" title="Trampa común">
          {text}
        </Card>
      );

    case "cli":
      return (
        <div>
          {p.caption_es ? (
            <p className="muted mb-1 text-xs">{String(p.caption_es)}</p>
          ) : null}
          <pre
            className="overflow-x-auto rounded-lg p-4 text-xs"
            style={{
              background: "var(--bg)",
              border: "1px solid var(--panel-border)",
            }}
          >
            <code>{String(p.code ?? "")}</code>
          </pre>
        </div>
      );

    case "comparison_table": {
      const headers = (p.headers as string[]) ?? [];
      const rows = (p.rows as string[][]) ?? [];
      return (
        <div className="overflow-x-auto">
          {p.title_es ? (
            <p className="mb-2 text-sm font-semibold">{String(p.title_es)}</p>
          ) : null}
          <table className="w-full text-sm" style={{ borderCollapse: "collapse" }}>
            <thead>
              <tr>
                {headers.map((h, i) => (
                  <th
                    key={i}
                    className="text-left"
                    style={{
                      borderBottom: "1px solid var(--panel-border)",
                      padding: "8px",
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td
                      key={j}
                      style={{
                        borderBottom: "1px solid var(--panel-border)",
                        padding: "8px",
                      }}
                    >
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {p.exam_tip_es ? (
            <p className="muted mt-2 text-xs">{String(p.exam_tip_es)}</p>
          ) : null}
        </div>
      );
    }

    case "diagram":
      return (
        <pre
          className="overflow-x-auto rounded-lg p-4 text-xs"
          style={{
            background: "var(--bg)",
            border: "1px solid var(--panel-border)",
          }}
        >
          <code>{String(p.mermaid ?? p.text ?? "")}</code>
        </pre>
      );

    default:
      return null;
  }
}

export default async function LessonPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const track = await getPrimaryTrack(supabase);
  if (!track) {
    return (
      <div className="surface p-6">
        <p className="muted text-sm">
          Sin contenido cargado. Ejecuta `npm run seed`.
        </p>
      </div>
    );
  }

  const next = await getNextLesson(supabase, user.id, track.id);

  if (!next) {
    return (
      <div className="surface p-6">
        <h1 className="text-lg font-semibold">Sin módulos nuevos</h1>
        <p className="muted mt-2 text-sm">
          Has iniciado todos los módulos disponibles. Continúa con los repasos.
        </p>
        <Link href="/dashboard" className="btn mt-5">
          Volver al panel
        </Link>
      </div>
    );
  }

  const blocks = (next.blocks as Block[]).sort((a, b) => a.order_idx - b.order_idx);

  return (
    <article className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <span className="pill">Lección del día</span>
        <span className="pill">{blocks.length} bloques</span>
      </div>

      <div className="surface flex flex-col gap-5 p-6">
        <h1 className="text-xl font-bold">{next.module.title_es}</h1>

        {blocks.map((b) => (
          <BlockRenderer key={b.id} block={b} />
        ))}

        <CompleteLessonButton moduleId={next.module.id} />
      </div>
    </article>
  );
}
