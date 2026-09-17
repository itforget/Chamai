"use client";
import { CircleAlert, RotateCcw } from "lucide-react";
import { PageShell } from "@/components/page-shell";
export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <PageShell>
      <div className="ui-panel grid justify-items-center gap-5 py-8 text-center sm:py-10">
        <span className="grid size-16 place-items-center rounded-2xl bg-[#f8e4de] text-action">
          <CircleAlert size={28} aria-hidden="true" />
        </span>
        <h1 className="font-display text-2xl font-extrabold leading-snug sm:text-3xl">
          Não conseguimos abrir o Chamaí.
        </h1>
        <p className="max-w-md text-base leading-relaxed text-copy">
          Não foi possível carregar esta página. Tente novamente em instantes.
        </p>
        <button
          className="ui-button ui-button-primary w-full sm:w-auto"
          onClick={retry}
        >
          <RotateCcw size={18} aria-hidden="true" /> Tentar novamente
        </button>
      </div>
    </PageShell>
  );
}
