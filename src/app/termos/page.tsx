import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Termos de Uso | Chamaí",
  description: "Conheça as regras de uso da plataforma Chamaí.",
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Termos de Uso"
      updatedAt="21 de setembro de 2026"
      current="terms"
    >
      <div className="mt-8 grid gap-7 text-[0.97rem] leading-7 text-ink">
        <section>
          <h2 className="font-display text-xl font-bold text-forest">
            1. O Chamaí
          </h2>
          <p className="mt-2">
            O Chamaí é uma plataforma de descoberta, agendamento e gestão de
            serviços domiciliares. A plataforma aproxima clientes e
            profissionais independentes; ela não executa os serviços nem é parte
            do contrato celebrado entre as duas partes.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-bold text-forest">
            2. Contas e responsabilidade
          </h2>
          <p className="mt-2">
            Você deve fornecer informações verdadeiras, manter a senha em sigilo
            e usar a conta de forma lícita. Profissionais devem ser maiores de
            18 anos e manter seus dados, serviços, preços, regiões e horários
            atualizados.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-bold text-forest">
            3. Agendamentos
          </h2>
          <p className="mt-2">
            Um agendamento registra a intenção de contratação para o horário
            escolhido. Cliente e profissional devem conferir os detalhes,
            comunicar imprevistos e utilizar as opções de acompanhamento ou
            cancelamento disponíveis na plataforma. Pedidos pendentes expiram
            após 30 minutos. Antes do início do atendimento, o cliente pode
            cancelar ou reagendar e o profissional pode recusar ou cancelar
            informando um motivo, que fica disponível no histórico. Os avisos
            por e-mail complementam o acompanhamento pela plataforma; sua
            entrega depende também do provedor e da caixa de entrada.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-bold text-forest">
            4. Pagamentos e execução do serviço
          </h2>
          <p className="mt-2">
            O pagamento do serviço domiciliar é feito diretamente ao
            profissional. Valor, forma de pagamento, materiais e detalhes da
            execução são combinados diretamente entre cliente e profissional.
            Cada profissional é responsável pela qualidade, regularidade e
            segurança do serviço que oferece.
          </p>
          <p className="mt-2">
            Separadamente, o plano profissional do Chamaí custa R$ 80 por mês,
            com cobrança recorrente processada pela Stripe após a contratação. O
            período de teste e sua data de término são exibidos no painel. O
            teste não gera cobrança automática sem a contratação do plano. O
            profissional pode consultar cobranças, atualizar o pagamento e
            solicitar o cancelamento da assinatura em Gerenciar pagamento. A
            data de término e os efeitos do cancelamento são apresentados antes
            da confirmação no portal de pagamento.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-bold text-forest">
            5. Avaliações e uso adequado
          </h2>
          <p className="mt-2">
            Avaliações devem refletir experiências reais e respeitosas. Não é
            permitido usar a plataforma para fraude, discriminação, ameaça,
            conteúdo ilegal ou tentativa de acesso indevido a contas e dados.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-bold text-forest">
            6. Privacidade e alterações
          </h2>
          <p className="mt-2">
            O tratamento de dados pessoais segue a nossa{" "}
            <Link
              className="font-bold text-forest underline underline-offset-4 hover:text-coral-dark"
              href="/privacidade"
            >
              Política de Privacidade
            </Link>
            . Podemos atualizar estes termos para refletir alterações legais ou
            operacionais. O uso continuado da plataforma após a publicação da
            nova versão representa a aceitação dos termos atualizados.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl font-bold text-forest">
            7. Contato
          </h2>
          <p className="mt-2">
            Dúvidas sobre estes termos podem ser enviadas para{" "}
            <a
              className="font-bold text-forest underline underline-offset-4 hover:text-coral-dark"
              href="mailto:privacidade@chamaibr.com.br"
            >
              privacidade@chamaibr.com.br
            </a>
            .
          </p>
        </section>
      </div>

      <div className="mt-10 flex flex-wrap gap-4 border-t border-line pt-6 text-sm font-bold text-forest">
        <Link href="/">Voltar ao Chamaí</Link>
        <Link href="/privacidade">Política de Privacidade</Link>
      </div>
    </LegalPage>
  );
}
