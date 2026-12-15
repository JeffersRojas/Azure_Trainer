"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ThemeToggle } from "@/components/theme-toggle";

const NAV = [
  { href: "/dashboard", label: "Panel diario" },
  { href: "/review", label: "Repaso" },
  { href: "/lesson", label: "Lección" },
  { href: "/lab", label: "Laboratorio" },
];

export function AppShell({
  email,
  streak,
  trackLabel,
  children,
}: {
  email: string;
  streak: number;
  trackLabel: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [supabase] = useState(() => createClient());

  async function logout() {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen">
      <header
        className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b px-4 py-3"
        style={{
          background: "var(--panel)",
          borderColor: "var(--panel-border)",
        }}
      >
        <Link href="/dashboard" className="font-bold">
          bAzure Trainer
        </Link>
        <span className="pill">{trackLabel}</span>
        <span className="pill">Racha: {streak}</span>

        <nav className="flex gap-2">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="pill"
              style={
                pathname === item.href
                  ? { borderColor: "var(--accent-strong)", color: "var(--accent)" }
                  : undefined
              }
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          <span className="muted hidden text-xs sm:inline">{email}</span>
          <button className="pill" onClick={logout}>
            Salir
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-4 py-6">{children}</main>
    </div>
  );
}
