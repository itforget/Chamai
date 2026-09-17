import Link from "next/link";
import { House, MapPin } from "lucide-react";
import { PageShell } from "@/components/page-shell";

export default function NotFound() {
  return (
    <PageShell>
      <div className="ui-panel grid justify-items-center gap-5 py-8 text-center sm:py-10">
        <span className="grid size-16 place-items-center rounded-2xl bg-mint text-forest">
          <MapPin size={28} aria-hidden="true" />
        </span>
        <h1 className="font-display text-2xl font-extrabold leading-snug text-forest sm:text-3xl">
          Esta página não foi encontrada
        </h1>
        <p className="max-w-md text-base leading-relaxed text-copy">
          O endereço pode ter mudado ou estar incompleto. Volte ao início para
          encontrar profissionais e serviços.
        </p>
        <Link href="/" className="ui-button ui-button-primary w-full sm:w-auto">
          <House size={18} aria-hidden="true" /> Voltar ao Chamaí
        </Link>
      </div>
    </PageShell>
  );
}
