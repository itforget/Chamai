import Link from "next/link";
import { CircleAlert, House } from "lucide-react";
import { PageShell } from "@/components/page-shell";

export default function AuthErrorPage() {
  return (
    <PageShell>
      <div className="ui-panel grid justify-items-center gap-5 py-8 text-center sm:py-10">
        <span className="grid size-16 place-items-center rounded-2xl bg-[#f8e4de] text-action">
          <CircleAlert size={30} aria-hidden="true" />
        </span>
        <h1 className="font-display text-2xl font-extrabold leading-snug sm:text-3xl">
          Não foi possível entrar
        </h1>
        <p className="max-w-md text-base leading-relaxed text-copy">
          O link pode ter expirado, já ter sido utilizado ou o acesso não foi
          concluído. Volte ao Chamaí e tente novamente.
        </p>
        <Link className="ui-button ui-button-primary w-full sm:w-auto" href="/">
          <House size={17} aria-hidden="true" />
          Voltar ao Chamaí
        </Link>
      </div>
    </PageShell>
  );
}
