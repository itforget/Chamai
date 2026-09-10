import Link from "next/link";
import { CircleAlert, House } from "lucide-react";

export default function AuthErrorPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-cream p-6">
      <div className="grid w-full max-w-[470px] justify-items-center gap-4 rounded-[18px] border border-line bg-paper p-10 text-center shadow-card">
        <span className="grid size-16 place-items-center rounded-full bg-[#f8e4de] text-coral-dark">
          <CircleAlert size={30} />
        </span>
        <span className="text-[.69rem] font-extrabold tracking-[.14em] text-coral-dark">
          Acesso não concluído
        </span>
        <h1 className="m-0 font-display text-2xl font-bold">
          Não foi possível entrar
        </h1>
        <p className="m-0 leading-relaxed text-muted">
          O login com Google não foi concluído. Volte ao Chamaí e tente
          novamente. Se o problema continuar, verifique se o provedor Google
          está habilitado no Supabase.
        </p>
        <Link
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-coral px-5 py-2.5 font-bold text-white transition hover:-translate-y-px hover:bg-coral-dark"
          href="/"
        >
          <House size={17} />
          Voltar ao Chamaí
        </Link>
      </div>
    </main>
  );
}
