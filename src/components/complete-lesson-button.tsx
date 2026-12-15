"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function CompleteLessonButton({ moduleId }: { moduleId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function complete() {
    setLoading(true);
    try {
      const res = await fetch("/api/lesson/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ moduleId }),
      });
      if (res.ok) {
        setDone(true);
        router.push("/dashboard");
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      className="btn btn-primary mt-6"
      onClick={complete}
      disabled={loading || done}
    >
      {done
        ? "Lección completada"
        : loading
          ? "Guardando..."
          : "Completar lección y programar repaso"}
    </button>
  );
}
