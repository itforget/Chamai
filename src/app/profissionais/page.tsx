import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck2,
  Check,
  Clock3,
  MapPin,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";

export const metadata: Metadata = {
  title: "Seja profissional no Chamaí | Divulgue seus serviços no DF",
  description:
    "Cadastre seus serviços, defina preços e horários e organize seus pedidos no Chamaí. Comece gratuitamente e atenda clientes em Brasília–DF.",
  openGraph: {
    title: "Divulgue seus serviços no Chamaí",
    description:
      "Crie seu perfil profissional, mostre seu trabalho e organize sua agenda para atender clientes no Distrito Federal.",
    type: "website",
    locale: "pt_BR",
  },
};

const benefits = [
  {
    icon: UserRound,
    title: "Mostre o seu trabalho",
    text: "Crie um perfil com seus serviços, preços, regiões atendidas e fotos do seu portfólio.",
  },
  {
    icon: Clock3,
    title: "Você controla a sua agenda",
    text: "Defina os dias e horários em que aceita pedidos e preserve o tempo que precisa para se organizar.",
  },
  {
    icon: CalendarCheck2,
    title: "Pedidos mais organizados",
    text: "Acompanhe solicitações e confirme os atendimentos em um painel feito para a sua rotina.",
  },
];

const steps = [
  [
    "Crie seu perfil",
    "Informe seus dados profissionais e como os clientes devem encontrar você.",
  ],
  [
    "Cadastre seus serviços",
    "Escolha as regiões, horários, preços, descrição e fotos de cada serviço.",
  ],
  [
    "Acompanhe os pedidos",
    "Receba solicitações, confirme os horários e conduza o atendimento pelo Chamaí.",
  ],
];

const faqs = [
  [
    "Quanto custa?",
    "O primeiro mês para divulgar seus serviços é gratuito. Depois, o plano profissional custa R$ 80 por mês. Nenhuma cobrança é feita no cadastro.",
  ],
  [
    "Preciso atender todo o Distrito Federal?",
    "Não. Você escolhe as Regiões Administrativas e os horários em que quer atender.",
  ],
  [
    "O Chamaí recebe o pagamento do serviço?",
    "Ainda não. Nesta versão, o pagamento e detalhes como materiais são combinados diretamente entre cliente e profissional.",
  ],
  [
    "Posso cancelar?",
    "Sim. Você pode gerenciar sua assinatura pelo painel profissional. Consulte os Termos de Uso para as condições completas.",
  ],
];

export default function ProfessionalsPage() {
  return (
    <main className="min-h-dvh bg-cream text-ink">
      <header className="border-b border-line bg-paper">
        <div className="mx-auto flex min-h-18.5 w-[min(1120px,calc(100%-40px))] items-center justify-between gap-4">
          <Link
            href="/"
            aria-label="Voltar para o Chamaí"
            className="inline-flex min-h-11 items-center rounded-lg"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/chamai_logo_color_vectorized.svg"
              alt="Chamaí"
              className="h-8 w-auto"
            />
          </Link>
          <Link href="/" className="ui-text-button">
            Encontrar serviços <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </header>

      <section className="bg-forest px-5 py-14 text-white sm:py-20">
        <div className="mx-auto grid w-[min(1120px,100%)] gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:gap-16">
          <div>
            <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-mint px-3 py-1.5 text-sm font-bold text-forest">
              <MapPin size={15} aria-hidden="true" /> Rede de profissionais do
              Distrito Federal
            </p>
            <h1 className="max-w-3xl font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-balance sm:text-6xl">
              Coloque seu serviço na agenda de quem precisa.
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-white/85 sm:text-xl">
              Crie seu perfil no Chamaí, mostre o que você faz e organize seus
              horários para atender clientes em Brasília e nas regiões que você
              escolher.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link
                href="/?professional=1"
                className="ui-button ui-button-primary min-h-13 justify-center bg-coral text-forest hover:bg-coral/90 sm:w-auto"
              >
                Começar meu cadastro gratuito{" "}
                <ArrowRight size={19} aria-hidden="true" />
              </Link>
              <span className="text-sm text-white/75">
                30 dias para experimentar · depois R$ 80/mês
              </span>
            </div>
          </div>
          <div className="rounded-3xl border border-white/15 bg-white/10 p-6 backdrop-blur sm:p-8">
            <div className="mb-6 flex items-center gap-3">
              <span className="grid size-12 place-items-center rounded-2xl bg-mint text-forest">
                <Sparkles size={23} aria-hidden="true" />
              </span>
              <div>
                <p className="font-display text-xl font-extrabold">
                  Seu espaço profissional
                </p>
                <p className="text-sm text-white/70">
                  Mais clareza para sua rotina
                </p>
              </div>
            </div>
            <ul className="grid gap-4 text-sm leading-relaxed text-white/85">
              {[
                "Defina preço, duração e o que está incluído",
                "Escolha onde e quando você atende",
                "Apresente fotos e detalhes do seu trabalho",
                "Receba pedidos e confirme apenas o que puder realizar",
              ].map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <Check
                    className="mt-0.5 shrink-0 text-mint"
                    size={18}
                    aria-hidden="true"
                  />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="mx-auto grid w-[min(1120px,calc(100%-40px))] gap-5 py-14 sm:grid-cols-3 sm:py-20">
        {benefits.map(({ icon: Icon, title, text }) => (
          <article
            key={title}
            className="rounded-2xl border border-line bg-paper p-6 shadow-soft"
          >
            <Icon className="text-coral-dark" size={25} aria-hidden="true" />
            <h2 className="mt-5 font-display text-xl font-extrabold text-forest">
              {title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-copy">{text}</p>
          </article>
        ))}
      </section>

      <section className="bg-sand px-5 py-14 sm:py-20">
        <div className="mx-auto w-[min(960px,100%)]">
          <div className="max-w-2xl">
            <p className="text-sm font-bold uppercase tracking-[0.14em] text-coral-dark">
              Comece em poucos passos
            </p>
            <h2 className="mt-2 font-display text-3xl font-extrabold text-forest sm:text-4xl">
              Do seu cadastro ao primeiro pedido
            </h2>
          </div>
          <ol className="mt-9 grid gap-5 md:grid-cols-3">
            {steps.map(([title, text], index) => (
              <li
                key={title}
                className="rounded-2xl border border-sand-line bg-paper p-6"
              >
                <span className="grid size-9 place-items-center rounded-full bg-forest font-display font-extrabold text-white">
                  {index + 1}
                </span>
                <h3 className="mt-5 font-display text-lg font-extrabold text-forest">
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-copy">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto grid w-[min(960px,calc(100%-40px))] gap-10 py-14 sm:py-20 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.14em] text-coral-dark">
            Transparência desde o começo
          </p>
          <h2 className="mt-2 font-display text-3xl font-extrabold text-forest">
            Perguntas frequentes
          </h2>
          <div className="mt-6 flex items-start gap-3 rounded-2xl bg-mint p-5 text-sm leading-relaxed text-forest">
            <ShieldCheck
              className="mt-0.5 shrink-0"
              size={22}
              aria-hidden="true"
            />
            <p>
              O Chamaí está começando a formar sua rede no DF. Não prometemos um
              volume de pedidos que ainda não existe: queremos construir essa
              primeira rede com profissionais como você.
            </p>
          </div>
        </div>
        <div className="grid gap-3">
          {faqs.map(([question, answer]) => (
            <details
              key={question}
              className="group rounded-xl border border-line bg-paper px-5 py-4"
            >
              <summary className="cursor-pointer list-none pr-6 font-bold text-forest marker:hidden">
                {question}
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-copy">{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="bg-mint px-5 py-14 text-center sm:py-18">
        <div className="mx-auto max-w-2xl">
          <h2 className="font-display text-3xl font-extrabold text-forest sm:text-4xl">
            Pronto para apresentar seu trabalho?
          </h2>
          <p className="mx-auto mt-4 max-w-xl leading-relaxed text-copy">
            O cadastro não cobra nada agora. Crie seu perfil, configure um
            serviço e conheça o painel profissional.
          </p>
          <Link
            href="/?professional=1"
            className="ui-button ui-button-primary mt-7 min-h-13"
          >
            Criar meu perfil profissional{" "}
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <footer className="border-t border-line bg-paper px-5 py-8">
        <div className="mx-auto flex w-[min(1120px,100%)] flex-wrap items-center justify-between gap-4 text-sm text-muted">
          <span>Chamaí · Feito para Brasília–DF.</span>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            <Link
              href="/privacidade"
              className="font-bold text-forest hover:text-coral-dark"
            >
              Privacidade
            </Link>
            <Link
              href="/termos"
              className="font-bold text-forest hover:text-coral-dark"
            >
              Termos de Uso
            </Link>
            <Link
              href="/exclusao-de-dados"
              className="font-bold text-forest hover:text-coral-dark"
            >
              Exclusão de dados
            </Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
