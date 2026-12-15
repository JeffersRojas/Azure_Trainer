import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "bAzure Trainer · AZ-104 & AZ-305",
  description:
    "Plataforma de estudio con repaso espaciado, evaluación estricta y flujo diario para AZ-104 y AZ-305.",
};

/** Inicializa el tema antes del render para evitar parpadeo (FOUC). */
const themeScript = `try{const t=localStorage.getItem('theme');const d=t?t==='dark':true;document.documentElement.classList.toggle('dark',d);}catch(e){}`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
