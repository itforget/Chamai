import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";

export const metadata: Metadata = {
  title: "Política de Privacidade | Chamaí",
  description:
    "Saiba como o Chamaí coleta, usa, protege e compartilha dados pessoais.",
};

export default function PrivacyPage() {
  return (
    <main
      id="main-content"
      className="min-h-screen bg-cream px-5 py-8 sm:py-12"
    >
      <article className="mx-auto max-w-3xl rounded-2xl border border-line bg-paper p-6 shadow-card sm:p-10">
        <Link href="/" className="mb-8 inline-flex items-center">
          <Image
            src="/chamai_logo_color_vectorized.svg"
            alt="Chamaí"
            width={2172}
            height={724}
            className="h-9 w-auto"
          />
        </Link>
        <span className="text-xs font-extrabold tracking-[.14em] text-coral-dark">
          DOCUMENTO DE PRIVACIDADE
        </span>
        <h1 className="mt-3 font-display text-3xl font-bold text-forest">
          Política de Privacidade
        </h1>
        <p className="mt-3 text-muted">
          Última atualização: 14 de setembro de 2026.
        </p>

        <div className="mt-8 grid gap-7 text-[0.97rem] leading-7 text-ink">
          <section>
            <h2 className="font-display text-xl font-bold text-forest">
              1. Quem somos
            </h2>
            <p className="mt-2">
              O Chamaí é uma plataforma que conecta pessoas em Brasília–DF a
              profissionais que realizam serviços em domicílio. Esta política
              explica como tratamos dados pessoais quando você usa o site, cria
              uma conta, agenda um serviço ou oferece seus serviços.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl font-bold text-forest">
              2. Dados que tratamos
            </h2>
            <p className="mt-2">Podemos tratar os seguintes dados:</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>nome, e-mail e dados de acesso à conta;</li>
              <li>
                data, horário, endereço, região administrativa e observações
                informadas em um agendamento;
              </li>
              <li>
                localização aproximada ou precisa do dispositivo, somente quando
                você autoriza o navegador, para posicionar o mapa e identificar
                o endereço escolhido;
              </li>
              <li>avaliações, cancelamentos e histórico de atendimentos;</li>
              <li>
                para profissionais: nome, sobrenome, CPF, data de nascimento,
                celular, nome profissional, regiões atendidas e serviços
                oferecidos;
              </li>
              <li>
                dados básicos enviados pelo Google quando você escolhe entrar
                com essa conta, como nome e e-mail.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-xl font-bold text-forest">
              3. Como usamos os dados
            </h2>
            <p className="mt-2">
              Usamos os dados para criar e proteger contas, mostrar
              profissionais disponíveis, confirmar e acompanhar agendamentos,
              permitir avaliações, prevenir fraudes, atender solicitações e
              melhorar a plataforma. A localização é usada para preencher o
              endereço e a Região Administrativa do atendimento. O Chamaí
              armazena o endereço selecionado no pedido, mas não grava as
              coordenadas no agendamento. Um cache temporário pode ser usado
              para reduzir consultas repetidas ao serviço de endereço. O CPF, a
              data de nascimento e o celular do profissional são dados privados
              e não aparecem para clientes.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl font-bold text-forest">
              4. Compartilhamento
            </h2>
            <p className="mt-2">
              Quando um agendamento é confirmado, compartilhamos com o
              profissional selecionado as informações necessárias para realizar
              o atendimento, como data, horário, endereço, região e observações
              do pedido. Usamos OpenFreeMap e dados do OpenStreetMap para exibir
              o mapa, além do serviço Nominatim para converter o ponto escolhido
              em endereço. Esses serviços recebem os dados técnicos e de
              localização necessários para executar essa função, conforme a{" "}
              <a
                className="font-bold text-forest underline underline-offset-4 hover:text-coral-dark"
                href="https://osmfoundation.org/wiki/Privacy_Policy"
                rel="noreferrer"
                target="_blank"
              >
                Política de Privacidade da OpenStreetMap Foundation
              </a>
              {" e a "}
              <a
                className="font-bold text-forest underline underline-offset-4 hover:text-coral-dark"
                href="https://openfreemap.org/privacy/"
                rel="noreferrer"
                target="_blank"
              >
                Política de Privacidade do OpenFreeMap
              </a>
              . Também utilizamos fornecedores de infraestrutura, autenticação,
              e-mail e hospedagem para operar o Chamaí, sempre para as
              finalidades descritas nesta política.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl font-bold text-forest">
              5. Base legal e retenção
            </h2>
            <p className="mt-2">
              Tratamos os dados para executar os serviços solicitados, cumprir
              obrigações legais, proteger a plataforma e, quando necessário, com
              seu consentimento. Mantemos os dados pelo período necessário para
              essas finalidades e pelos prazos exigidos em lei.
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl font-bold text-forest">
              6. Segurança e seus direitos
            </h2>
            <p className="mt-2">
              Adotamos medidas técnicas e organizacionais para proteger os
              dados. Nos termos da LGPD, você pode solicitar confirmação de
              tratamento, acesso, correção, anonimização, eliminação,
              portabilidade e informações sobre compartilhamento, quando
              aplicável.
            </p>
            <p className="mt-2">
              Para exercer seus direitos ou tirar dúvidas, escreva para{" "}
              <a
                className="font-bold text-forest underline underline-offset-4 hover:text-coral-dark"
                href="mailto:privacidade@chamaibr.com.br"
              >
                privacidade@chamaibr.com.br
              </a>
              .
            </p>
          </section>

          <section>
            <h2 className="font-display text-xl font-bold text-forest">
              7. Atualizações desta política
            </h2>
            <p className="mt-2">
              Podemos atualizar esta política para refletir mudanças no Chamaí
              ou na legislação. A versão vigente estará sempre disponível nesta
              página.
            </p>
          </section>
        </div>

        <div className="mt-10 flex flex-wrap gap-4 border-t border-line pt-6 text-sm font-bold text-forest">
          <Link href="/">Voltar ao Chamaí</Link>
          <Link href="/termos">Termos de Uso</Link>
        </div>
      </article>
    </main>
  );
}
