"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto my-6 flex min-h-[310px] w-[min(1180px,calc(100%-40px))] flex-col items-center justify-center gap-3 rounded-[18px] border border-dashed border-[#c9cec8] bg-white/45 p-10 text-center">
      <h1 className="font-display text-2xl font-bold">
        Não conseguimos abrir o Chamaí.
      </h1>
      <p className="max-w-xl text-muted">
        Confira sua conexão e a configuração do projeto, depois tente novamente.
      </p>
      <button
        className="inline-flex min-h-11 items-center justify-center rounded-lg bg-coral px-5 py-2.5 font-bold text-white transition hover:-translate-y-px hover:bg-coral-dark"
        onClick={reset}
      >
        Tentar novamente
      </button>
    </main>
  );
}
