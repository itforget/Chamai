import Image from "next/image";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

export function PageShell({
  children,
  wide = false,
}: {
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <main
      id="main-content"
      className="min-h-dvh bg-cream px-4 py-6 sm:px-6 sm:py-10"
    >
      <div className={`mx-auto ${wide ? "max-w-4xl" : "max-w-lg"}`}>
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3 sm:mb-8">
          <Link
            href="/"
            aria-label="Chamaí — página inicial"
            className="inline-flex min-h-11 items-center rounded-lg"
          >
            <Image
              src="/chamai_logo_color_vectorized.svg"
              alt="Chamaí"
              width={2172}
              height={724}
              className="h-9 w-auto sm:h-10"
            />
          </Link>
          <Link href="/" className="ui-text-button">
            <ArrowLeft size={16} aria-hidden="true" /> Voltar ao início
          </Link>
        </header>
        {children}
        <footer className="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-copy sm:mt-8">
          <Link
            className="inline-flex min-h-11 items-center rounded-lg underline-offset-4 hover:underline"
            href="/termos"
          >
            Termos de Uso
          </Link>
          <Link
            className="inline-flex min-h-11 items-center rounded-lg underline-offset-4 hover:underline"
            href="/privacidade"
          >
            Privacidade
          </Link>
          <Link
            className="inline-flex min-h-11 items-center rounded-lg underline-offset-4 hover:underline"
            href="/exclusao-de-dados"
          >
            Exclusão de dados
          </Link>
        </footer>
      </div>
    </main>
  );
}
