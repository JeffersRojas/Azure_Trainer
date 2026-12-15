"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { ThemeToggle } from "@/components/theme-toggle";

export default function LoginPage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("error") === "enlace_invalido") {
      setError(
        "El enlace de recuperación no es válido o ya expiró. Solicita uno nuevo.",
      );
    }
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        router.push("/dashboard");
        router.refresh();
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        if (data.session) {
          router.push("/dashboard");
          router.refresh();
        } else {
          setNotice(
            "Cuenta creada. Confirma tu correo para activarla (o desactiva la confirmación por email en Supabase → Authentication → Providers → Email).",
          );
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error inesperado");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="surface w-full max-w-md p-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">bAzure Trainer</h1>
            <p className="muted text-sm">AZ-104 · AZ-305</p>
          </div>
          <ThemeToggle />
        </div>

        <div className="mb-6 flex gap-2">
          <button
            className={`btn flex-1 ${mode === "signin" ? "btn-primary" : ""}`}
            onClick={() => setMode("signin")}
            type="button"
          >
            Iniciar sesión
          </button>
          <button
            className={`btn flex-1 ${mode === "signup" ? "btn-primary" : ""}`}
            onClick={() => setMode("signup")}
            type="button"
          >
            Crear cuenta
          </button>
        </div>

        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label className="muted text-sm" htmlFor="email">
              Correo
            </label>
            <input
              id="email"
              className="input"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tu@correo.com"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="muted text-sm" htmlFor="password">
              Contraseña
            </label>
            <input
              id="password"
              className="input"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
            />
          </div>

          {error && (
            <p className="text-sm" style={{ color: "var(--danger)" }}>
              {error}
            </p>
          )}
          {notice && (
            <p className="text-sm" style={{ color: "var(--warn)" }}>
              {notice}
            </p>
          )}

          <button className="btn btn-primary" type="submit" disabled={loading}>
            {loading
              ? "Procesando..."
              : mode === "signin"
                ? "Entrar"
                : "Crear cuenta"}
          </button>

          {mode === "signin" && (
            <Link
              className="muted text-center text-sm hover:underline"
              href="/forgot-password"
            >
              ¿Olvidaste tu contraseña?
            </Link>
          )}
        </form>
      </div>
    </main>
  );
}
