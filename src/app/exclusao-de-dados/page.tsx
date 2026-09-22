import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/page-shell";

export const metadata: Metadata = {
  title: "Exclusão de dados | Chamaí",
  description: "Saiba como excluir sua conta e seus dados do Chamaí.",
};

export default function DataDeletionPage() {
  return (
    <PageShell wide>
      <article className="overflow-hidden rounded-3xl border border-line bg-paper">
        <header className="bg-forest px-5 py-8 text-white sm:px-10 sm:py-10">
          <h1 className="font-display text-3xl font-extrabold sm:text-4xl">
            Exclusão de dados da conta
          </h1>
          <p className="mt-3 max-w-2xl text-mint">
            Você pode solicitar a exclusão dos dados associados à sua conta no
            Chamaí, inclusive se usou uma conta de outra plataforma para entrar.
          </p>
        </header>
        <div className="mx-auto grid max-w-[75ch] gap-7 px-5 py-8 leading-7 text-copy sm:px-10">
          <section>
            <h2 className="font-display text-xl font-bold text-forest">
              Como excluir sua conta
            </h2>
            <ol className="mt-3 list-decimal space-y-2 pl-6">
              <li>Entre na sua conta no Chamaí.</li>
              <li>
                Abra o menu da conta e escolha <strong>Excluir conta</strong>.
                Profissionais também encontram essa opção em{" "}
                <strong>Editar perfil</strong>.
              </li>
              <li>
                Cancele ou conclua os agendamentos em aberto, digite EXCLUIR e
                confirme.
              </li>
            </ol>
            <p className="mt-3">
              A exclusão remove a conta, o perfil, os endereços salvos, os
              agendamentos, as avaliações e as fotos vinculados a ela. Uma
              assinatura profissional ativa também é cancelada.
            </p>
          </section>
          <section>
            <h2 className="font-display text-xl font-bold text-forest">
              Se você não consegue entrar
            </h2>
            <p className="mt-2">
              Escreva para{" "}
              <a
                className="font-bold text-forest underline"
                href="mailto:privacidade@chamaibr.com.br"
              >
                privacidade@chamaibr.com.br
              </a>{" "}
              usando o e-mail da conta. Confirmaremos sua identidade antes de
              atender ao pedido. Dados que precisem ser conservados por
              obrigação legal seguem os prazos da{" "}
              <Link
                className="font-bold text-forest underline"
                href="/privacidade"
              >
                Política de Privacidade
              </Link>
              .
            </p>
          </section>
        </div>
      </article>
    </PageShell>
  );
}
