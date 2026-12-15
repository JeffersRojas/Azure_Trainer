import { redirect } from "next/navigation";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function Home({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const pick = (key: string) => {
    const value = params[key];
    return typeof value === "string" ? value : undefined;
  };

  const code = pick("code");
  const tokenHash = pick("token_hash");
  const type = pick("type");

  // Los enlaces de correo (recuperación de contraseña, confirmación) pueden
  // caer aquí si Supabase usa el Site URL. Retomamos el flujo hacia el canje.
  if (code || (tokenHash && type)) {
    const query = new URLSearchParams({ next: "/reset-password" });
    if (code) query.set("code", code);
    if (tokenHash) query.set("token_hash", tokenHash);
    if (type) query.set("type", type);
    redirect(`/auth/callback?${query.toString()}`);
  }

  redirect("/dashboard");
}
