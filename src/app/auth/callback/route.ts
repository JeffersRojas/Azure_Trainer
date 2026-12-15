import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Punto de retorno de los enlaces por email de Supabase (recuperación de
 * contraseña, confirmación de cuenta, magic link).
 *
 * Supabase redirige aquí con `?code=` (flujo PKCE) o con `?token_hash=&type=`.
 * Canjea el código por una sesión y envía al usuario a `next`.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const next = searchParams.get("next") ?? "/reset-password";

  const supabase = await createClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      type: type as "recovery",
      token_hash: tokenHash,
    });
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }

  const failure = new URL("/login", origin);
  failure.searchParams.set("error", "enlace_invalido");
  return NextResponse.redirect(failure);
}
