import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getPrimaryTrack, getStreak } from "@/lib/queries";
import { AppShell } from "@/components/app-shell";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const track = await getPrimaryTrack(supabase);
  const streak = await getStreak(supabase, user.id);
  const trackLabel = track
    ? `${track.exam_code}`
    : "Sin contenido";

  return (
    <AppShell
      email={user.email ?? ""}
      streak={streak.current ?? 0}
      trackLabel={trackLabel}
    >
      {children}
    </AppShell>
  );
}
