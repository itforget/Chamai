import Link from "next/link";
import type { ReactNode } from "react";
import { PageShell } from "./page-shell";

export function LegalPage({
  title,
  updatedAt,
  current,
  children,
}: {
  title: string;
  updatedAt: string;
  current: "terms" | "privacy";
  children: ReactNode;
}) {
  return (
    <PageShell wide>
      <article className="overflow-hidden rounded-3xl border border-line bg-paper">
        <header className="bg-forest px-5 py-8 text-white sm:px-10 sm:py-10">
          <h1 className="max-w-2xl font-display text-3xl font-extrabold leading-tight sm:text-4xl">
            {title}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-mint">
            Última atualização: {updatedAt}.
          </p>
        </header>
        <nav
          aria-label="Documentos do Chamaí"
          className="flex flex-wrap gap-2 border-b border-line bg-cream px-5 py-3 sm:px-10"
        >
          <Link
            href="/termos"
            aria-current={current === "terms" ? "page" : undefined}
            className={`ui-text-button ${current === "terms" ? "bg-mint" : ""}`}
          >
            Termos de Uso
          </Link>
          <Link
            href="/privacidade"
            aria-current={current === "privacy" ? "page" : undefined}
            className={`ui-text-button ${current === "privacy" ? "bg-mint" : ""}`}
          >
            Privacidade
          </Link>
        </nav>
        <div className="mx-auto max-w-[75ch] px-5 pb-8 sm:px-10 sm:pb-10">
          {children}
        </div>
      </article>
    </PageShell>
  );
}
