import {
  ArrowRight,
  CalendarCheck2,
  CalendarDays,
  Check,
  Clock3,
  UserRound,
} from "lucide-react";

const benefits = [
  {
    icon: UserRound,
    title: "Seu trabalho em uma vitrine",
    text: "Apresente seus serviços, fotos e regiões de atendimento.",
  },
  {
    icon: Clock3,
    title: "Uma agenda que respeita seu tempo",
    text: "Defina seus horários e acompanhe os pedidos pelo painel.",
  },
  {
    icon: CalendarCheck2,
    title: "Preço e serviço definidos por você",
    text: "Organize sua oferta para quem procura ajuda em Brasília.",
  },
];

export function ProfessionalInvitation({
  hasProfessionalProfile,
  onOpen,
}: {
  hasProfessionalProfile: boolean;
  onOpen: () => void;
}) {
  return (
    <section
      id="for-professionals"
      aria-labelledby="professional-invitation-title"
      className="my-10 grid scroll-mt-24 gap-8 rounded-3xl border border-[#e0d8c6] bg-[#f4ecdc] p-6 sm:p-8 lg:my-14 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:gap-12 lg:p-10"
    >
      <div>
        <p className="mb-3 text-sm font-bold text-forest-3">
          Para quem faz acontecer
        </p>
        <h2
          id="professional-invitation-title"
          className="max-w-lg font-display text-3xl font-extrabold leading-[1.15] tracking-tight text-balance text-forest sm:text-4xl"
        >
          Seu talento merece uma agenda cheia.
        </h2>
        <p className="mt-4 max-w-lg text-base leading-relaxed text-copy">
          Mostre o que você faz e facilite o encontro com quem precisa do seu
          serviço. Seu espaço profissional, do perfil à agenda.
        </p>
        <ul className="my-6 grid gap-4">
          {benefits.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex items-start gap-3">
              <Icon
                aria-hidden="true"
                size={21}
                className="mt-0.5 shrink-0 text-forest-3"
              />
              <div>
                <h3 className="font-bold text-forest">{title}</h3>
                <p className="mt-0.5 text-sm leading-relaxed text-copy">
                  {text}
                </p>
              </div>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={onOpen}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-forest px-5 py-3 font-bold text-white transition-colors hover:bg-forest-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-3 focus-visible:ring-offset-2 sm:w-auto"
        >
          {hasProfessionalProfile
            ? "Abrir meu painel"
            : "Começar meus 30 dias grátis"}
          <ArrowRight aria-hidden="true" size={18} />
        </button>
        {!hasProfessionalProfile && (
          <p className="mt-3 text-sm text-copy">
            Depois do período gratuito, R$ 80/mês.
          </p>
        )}
      </div>
      <figure className="min-w-0">
        <div className="overflow-hidden rounded-2xl border border-line bg-paper shadow-soft">
          <div className="flex items-center justify-between gap-3 bg-forest px-5 py-4 text-white">
            <span className="flex items-center gap-2 font-bold">
              <CalendarDays aria-hidden="true" size={19} />
              Minha agenda
            </span>
            <span className="text-xs text-mint">Painel profissional</span>
          </div>
          <div className="p-4 sm:p-5">
            <div className="mb-5 flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-extrabold text-forest">
                Sua semana de trabalho
              </h3>
              <span className="rounded-full bg-mint px-2.5 py-1 text-xs font-bold text-forest">
                Prévia
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5 text-center sm:gap-2">
              {["Seg", "Ter", "Qua", "Qui", "Sex"].map((day, index) => (
                <div
                  key={day}
                  className={`rounded-lg border py-3 text-sm font-bold ${index === 2 ? "border-forest bg-forest text-white" : "border-line bg-cream text-copy"}`}
                >
                  {day}
                </div>
              ))}
            </div>
            <div className="mt-5 grid gap-2">
              {[
                {
                  time: "09:00",
                  title: "Horário de atendimento",
                  detail: "Sua disponibilidade",
                  icon: Clock3,
                },
                {
                  time: "14:00",
                  title: "Pedido de agendamento",
                  detail: "Você acompanha e confirma",
                  icon: CalendarCheck2,
                },
                {
                  time: "16:00",
                  title: "Tempo para se organizar",
                  detail: "Seu horário, suas escolhas",
                  icon: Check,
                },
              ].map(({ time, title, detail, icon: Icon }) => (
                <div
                  key={time}
                  className="flex items-center gap-3 rounded-xl border border-line bg-cream/60 p-3"
                >
                  <span className="shrink-0 text-sm font-bold text-forest tabular-nums">
                    {time}
                  </span>
                  <span className="h-8 w-px shrink-0 bg-line" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold leading-snug text-forest">
                      {title}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-copy">
                      {detail}
                    </p>
                  </div>
                  <Icon
                    aria-hidden="true"
                    size={18}
                    className="shrink-0 text-forest-3"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
        <figcaption className="mt-3 text-center text-xs leading-relaxed text-copy">
          Exemplo ilustrativo. Seus horários e pedidos aparecem no painel.
        </figcaption>
      </figure>
    </section>
  );
}
