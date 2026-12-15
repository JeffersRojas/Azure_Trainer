import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { ResetPasswordForm } from "@/components/reset-password-form";
import { ThemeToggle } from "@/components/theme-toggle";

export default async function ResetPasswordPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="surface w-full max-w-md p-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">Nueva contraseña</h1>
            <p className="muted text-sm">Define tu nueva clave de acceso</p>
          </div>
          <ThemeToggle />
        </div>

        {user ? (
          <ResetPasswordForm />
        ) : (
          <div className="flex flex-col gap-4">
            <p className="text-sm" style={{ color: "var(--danger)" }}>
              El enlace es inválido o ha expirado. Solicita uno nuevo para
              continuar.
            </p>
            <Link className="btn btn-primary text-center" href="/forgot-password">
              Solicitar nuevo enlace
            </Link>
            <Link
              className="muted text-center text-sm hover:underline"
              href="/login"
            >
              Volver a iniciar sesión
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
