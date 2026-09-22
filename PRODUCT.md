# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

O público principal são moradores de Brasília–DF que precisam encontrar e
agendar serviços domiciliares para uma região, data e horário específicos.

O segundo público essencial são profissionais independentes, maiores de 18
anos, que desejam divulgar seus serviços, preços e portfólio, definir regiões e
horários de atendimento e administrar pedidos em uma única agenda.

## Product Purpose

O Chamaí aproxima clientes e profissionais independentes para descoberta,
solicitação e acompanhamento de serviços domiciliares. Para o cliente, o fluxo
central é encontrar alguém disponível, conferir preço e perfil, solicitar um
horário, acompanhar o atendimento e avaliar o serviço. Para o profissional, é
publicar a oferta, controlar a disponibilidade, responder aos pedidos e
acompanhar sua operação.

O produto é bem-sucedido quando um cliente consegue encontrar uma opção
compatível com seu local e horário e as duas partes conseguem conduzir o pedido
até a conclusão com informações claras.

## Positioning

O diferencial principal do Chamaí é mostrar disponibilidade local real: a busca
combina o tipo de serviço com a Região Administrativa, a data e o horário
escolhidos em Brasília. O cliente vê o preço informado pelo profissional antes
de solicitar o agendamento.

## Operating Context

1. O cliente busca por serviço, região, data e horário e compara os
   profissionais disponíveis.
2. Escolhe um horário, informa o WhatsApp e o endereço do atendimento e envia o
   pedido.
3. O profissional recebe o aviso e confirma ou recusa; pedidos pendentes expiram
   após 30 minutos.
4. Cliente e profissional acompanham o atendimento, tratam cancelamentos ou
   reagendamentos e consultam o histórico.
5. O profissional inicia e conclui o atendimento; depois, o cliente pode
   avaliá-lo.

O contato operacional pode continuar pelo WhatsApp compartilhado no pedido. O
pagamento do serviço e detalhes como materiais são combinados diretamente entre
cliente e profissional.

## Capabilities and Constraints

- O MVP atende as 35 Regiões Administrativas do Distrito Federal, opera em
  português do Brasil e considera o fuso de Brasília.
- O catálogo contém 80 tipos de serviço organizados em 11 grupos. Profissionais
  definem preço, descrição, duração, regiões, disponibilidade e fotos para cada
  serviço.
- Contas aceitam e-mail, Google e Facebook. Clientes podem salvar endereços;
  profissionais possuem painel, métricas, agenda, portfólio e gestão da
  assinatura.
- Fotos profissionais são moderadas antes da publicação. Pedidos, confirmações
  e cancelamentos geram avisos por e-mail, e o WhatsApp do cliente é mostrado
  apenas às partes autorizadas.
- Enquanto o produto estiver no MVP, permanecem como regras de produto:
  operação em Brasília–DF, pagamento direto pelo serviço e plano profissional de
  R$ 80 por mês após o período gratuito. O Chamaí não executa o serviço e não é
  parte do contrato entre cliente e profissional.
- O MVP ainda não verifica documentos dos profissionais e não processa o
  pagamento do serviço domiciliar dentro da plataforma.

## Brand Commitments

- Nome: **Chamaí**.
- Promessa publicada: **“Sua casa em boas mãos. Seu tempo de volta.”**
- Expressão recorrente: **“Precisou? Chamaí.”**
- A comunicação é direta, acolhedora e brasileira, com linguagem simples para
  clientes e profissionais.
- As marcas oficiais estão em `public/chamai_logo_color_vectorized.svg`,
  `public/chamai_logo_white_vectorized.svg`,
  `public/chamai_icon_color_vectorized.svg` e
  `public/chamai_icon_white_vectorized.svg`.

## Evidence on Hand

- O fluxo funcional e a infraestrutura estão descritos em `README.md` e
  implementados em `src/` e `supabase/migrations/`.
- Os compromissos operacionais e legais publicados estão em
  `src/app/termos/page.tsx`, `src/app/privacidade/page.tsx` e
  `src/app/exclusao-de-dados/page.tsx`.
- Há logos vetoriais oficiais e uma versão PNG para e-mail no diretório
  `public/`.
- Não há no repositório depoimentos, estudos de caso, números de tração, selos de
  verificação ou alegações de profissionais verificados. Trabalhos futuros não
  devem fabricar essas provas.

## Product Principles

1. Mostrar somente opções compatíveis com o local e o horário escolhidos.
2. Deixar preço, estado do pedido e próxima ação claros para as duas partes.
3. Respeitar o tempo do cliente e a autonomia de agenda do profissional.
4. Compartilhar apenas os dados necessários para realizar o atendimento.
5. Ser transparente sobre o papel de intermediação e os limites atuais do MVP.

## Accessibility & Inclusion

O produto é uma aplicação web responsiva em português do Brasil e deve permitir
que clientes e profissionais concluam os fluxos principais por teclado, com
rótulos compreensíveis, foco visível, mensagens de estado e estrutura semântica.
O projeto já inclui navegação para pular ao conteúdo e suporte a telas a partir
de 320 px. Não há uma meta formal de conformidade registrada.
