# Chamaí

MVP responsivo de um marketplace de serviços domiciliares para Brasília–DF.
Construído com Next.js 16, React 19, Tailwind CSS 4 e Supabase.

O fluxo principal já funciona:

1. buscar por serviço, região, data e horário;
2. consultar somente profissionais realmente disponíveis;
3. escolher um horário, informar o WhatsApp, marcar a residência no mapa e
   confirmar o pedido;
4. aguardar a confirmação do profissional ou cancelar o pedido;
5. iniciar e concluir o atendimento na área do profissional;
6. avaliar um serviço concluído.

## Cobertura e catálogo

O MVP atende as 35 Regiões Administrativas oficiais do Distrito Federal. A busca
usa a RA do endereço, e cada profissional escolhe uma ou mais áreas de atuação,
com a opção de selecionar todo o DF. A lista acompanha o
[catálogo geográfico do IPEDF](https://catalogo.ipe.df.gov.br/layers/geonode_data%3Ageonode%3Aregioes_administrativas).

Os 80 tipos de serviço ficam disponíveis individualmente na busca e no cadastro
do profissional. Para facilitar a navegação, eles são apresentados em 11 grupos:
limpeza e organização; cuidados e saúde; alimentação; reparos e construção;
instalações e tecnologia; jardim e piscina; beleza e bem-estar; aulas particulares;
cuidados para pets; festas e eventos; transporte e automotivo. Categorias,
serviços e regiões são carregados das tabelas públicas do Supabase.

## Executar o projeto

```bash
npm install
npm run dev
```

Acesse `http://localhost:3000`. A aplicação exige as variáveis públicas do
Supabase e mostra somente profissionais, agendas e avaliações persistidos no banco.

## Conectar ao Supabase

O projeto usa o fluxo de migrações imperativas da CLI. Para desenvolvimento local:

```bash
npx supabase start
npx supabase db reset
npx supabase status
```

Copie `.env.example` para `.env.local` e preencha os valores mostrados pela CLI:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=chave_publicavel_local
SITE_URL=http://localhost:3000
```

Para um projeto hospedado:

```bash
npx supabase link --project-ref SEU_PROJECT_REF
npx supabase db push
```

Depois, adicione `NEXT_PUBLIC_SUPABASE_URL` e
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` ao projeto da Vercel. Nunca coloque uma
`service_role` ou secret key em variável ``.

## Moderação das imagens profissionais

Fotos de perfil e dos serviços passam pelo modelo `nudity-2.1` do Sightengine
antes de serem publicadas. Imagens classificadas como atividade sexual,
exposição sexual, erotismo, muito sugestivas ou contendo brinquedos sexuais são
recusadas. Se o serviço estiver indisponível ou as credenciais não estiverem
configuradas, nenhuma imagem nova é publicada.

Crie uma conta gratuita no Sightengine, copie as credenciais da API e configure
no servidor:

```dotenv
SIGHTENGINE_API_USER=seu_api_user
SIGHTENGINE_API_SECRET=seu_api_secret
SUPABASE_SERVICE_ROLE_KEY=sua_service_role
```

Adicione as mesmas variáveis na Vercel sem o prefixo `NEXT_PUBLIC_`. Configure
também os limites de uso no painel do Sightengine. A migration
`20260922200000_require_professional_image_moderation.sql` bloqueia uploads
diretos no bucket público; aplique-a com seu fluxo da Supabase CLI. Imagens que
já estavam publicadas antes dessa migration não são analisadas retroativamente.

## E-mails de confirmação

Quando o profissional confirma um pedido pendente, o Chamaí envia o aviso ao
cliente pelo [Resend](https://resend.com). Crie e verifique o domínio remetente
no Resend e configure estas variáveis somente no servidor:

```dotenv
RESEND_API_KEY=re_sua_chave_privada
RESEND_FROM_EMAIL=Chamaí <agendamentos@chamaibr.com.br>
```

O profissional também recebe o novo pedido por e-mail com o WhatsApp informado
pelo cliente. O contato fica disponível nos detalhes do agendamento somente para
as duas partes autorizadas pela política de acesso do banco.

Em produção, adicione as duas variáveis em **Vercel → Settings → Environment
Variables** para os ambientes desejados. A chave nunca deve começar com
`NEXT_PUBLIC_` e o valor de `RESEND_FROM_EMAIL` deve usar um domínio verificado
na sua conta Resend.

## Expiração de reservas

O Supabase Cron executa a cada 15 minutos a função que expira reservas pendentes
há mais de 30 minutos. Ative a extensão `pg_cron` em **Supabase → Integrations →
Cron** antes de aplicar a migration correspondente. Não é necessário configurar
`CRON_SECRET` nem usar a Vercel Pro.

## Mapa e endereço

O formulário usa MapLibre com o estilo `bright` do OpenFreeMap, sem chave ou
faturamento. O mapa abre centralizado em Brasília–DF. A geocodificação reversa usa dados do OpenStreetMap por uma rota
interna, com cache e consultas serializadas por instância. Os endpoints podem ser
trocados sem alterar o código:

```dotenv
NEXT_PUBLIC_MAP_STYLE_URL=https://tiles.openfreemap.org/styles/bright
GEOCODING_BASE_URL=https://nominatim.openstreetmap.org
```

Ao abrir o formulário, o mapa tenta usar a localização do dispositivo. O cliente
move o mapa até deixar o pin sobre a residência; os dados disponíveis para aquele
ponto, como logradouro, número, bairro, cidade, CEP e Região Administrativa, são
preenchidos automaticamente. Todos os campos continuam editáveis para que o
cliente corrija o endereço; pontos fora do Distrito Federal são rejeitados. O
pedido só pode ser enviado quando a RA identificada está entre as áreas atendidas
pelo profissional. O cliente pode salvar até dez endereços para reutilizá-los.

A instância pública de geocodificação é indicada apenas para um MVP de baixo
volume. Antes de escalar, use uma instância própria ou outro provedor compatível
com OpenStreetMap. O mapa e o formulário exibem a atribuição exigida pelos dados.

A rota de endereço exige sessão válida, aceita no máximo 1 KiB por pedido e
limita cada usuário a 20 consultas por minuto por instância. Há no máximo oito
consultas distintas em andamento/fila, com prazo total de 15 segundos. Pedidos
simultâneos do mesmo ponto compartilham a consulta. Os limites são locais à
instância; para escala horizontal, complemente-os com proteção compartilhada
no gateway/WAF e controle global da taxa do provedor.

## Proteção do CPF

A migration `20260917175016_protect_cpf_data.sql` transfere os CPFs existentes
para o Supabase Vault e elimina as cópias legíveis do perfil e dos metadados
de autenticação, na mesma transação. Não use `db reset` para aplicar essa mudança
em um banco com dados: aplique as migrations pendentes pelo seu fluxo de CLI.

O [Supabase Vault](https://supabase.com/docs/guides/database/vault) armazena cada
CPF com criptografia autenticada. A relação com o usuário
fica em uma tabela privada, sem acesso dos clientes, e a unicidade usa
HMAC-SHA-256 com chave privada no Vault. A RPC `get_my_cpf()` não recebe ID e
retorna exclusivamente o CPF do usuário autenticado, para apresentação com máscara.

O cadastro profissional por e-mail exige `SUPABASE_SERVICE_ROLE_KEY` somente no
servidor. Antes de chamar o Auth, o servidor solicita um payload protegido,
vinculado ao e-mail e válido por cinco minutos. O trigger consome esse payload
e o remove antes de gravar o usuário. Não há fallback para CPF legível em
metadados se a proteção estiver indisponível.

O Vault continua acessível a administradores autorizados do banco; esta proteção
não é criptografia ponta a ponta. Preserve backups e as chaves gerenciadas do
Vault. Não remova os segredos `chamai_cpf_*` nem troque as chaves de índice sem
uma migration de rotação/reindexação. Tokens emitidos antes da limpeza dos
metadados podem conservar o conteúdo antigo até a sessão ser renovada; sair e
entrar novamente renova a sessão no ambiente de desenvolvimento.

Novos projetos Supabase podem exigir confirmação de e-mail antes do primeiro
login. Confira também o **Site URL** e as URLs de redirecionamento em Auth.

No ambiente local, as mensagens do Supabase ficam na caixa de entrada local
(`http://127.0.0.1:54324`) e não são entregues ao e-mail real. Em produção,
configure **Authentication → Email → SMTP Settings** com um remetente de domínio
verificado. O projeto usa Resend para os e-mails transacionais; para o Supabase
Auth use `smtp.resend.com`, porta `465`, usuário `resend` e uma chave de API do
Resend como senha. Defina também o nome do remetente como `Chamaí`.

## Autenticação

O cadastro e o login por e-mail/senha usam o Supabase Auth. A confirmação de
e-mail e o login com Google ou Facebook retornam por `/auth/callback`, onde o código PKCE é
trocado por uma sessão armazenada em cookies.

Cada e-mail representa uma única conta e pode recuperar a senha por e-mail. Toda pessoa pode contratar serviços e,
quando quiser oferecer seus próprios serviços, cria um perfil profissional no
mesmo login. O perfil profissional libera o painel administrativo sem remover a
área de agendamentos do cliente. O mesmo fluxo vale para e-mail/senha, Google e
Facebook.

Para habilitar o Google no projeto hospedado:

1. no **Google Auth Platform → Branding**, defina o nome do aplicativo como
   **Chamaí**, informe o e-mail de suporte, o logotipo e as URLs públicas do site;
2. verifique e publique o branding. Antes dessa aprovação, o Google mostra o
   domínio técnico `SEU_PROJECT_REF.supabase.co` no lugar do nome do aplicativo;
3. em **Clients**, crie um cliente OAuth do tipo **Web application**;
4. adicione a origem local `http://localhost:3000` e o domínio de produção;
5. adicione como URI autorizada o callback exibido em **Supabase → Authentication
   → Providers → Google** (`https://SEU_PROJECT_REF.supabase.co/auth/v1/callback`);
6. copie o Client ID e o Client Secret para o provedor Google no Supabase e
   habilite-o;
7. em **Authentication → URL Configuration**, defina o domínio de produção como
   Site URL e permita `http://localhost:3000/auth/callback` e
   `https://SEU_DOMINIO/auth/callback` nas Redirect URLs;
8. na Vercel, configure `SITE_URL` com o domínio de produção.

Se também for necessário substituir o domínio técnico em todos os redirecionamentos
de autenticação, configure um domínio personalizado no Supabase, por exemplo
`auth.chamai.com.br`, e adicione `https://auth.chamai.com.br/auth/v1/callback` ao
cliente OAuth do Google. Esse recurso é um adicional pago do Supabase.

O Client Secret do Google fica apenas no Supabase e nunca deve ser colocado em
uma variável `NEXT_PUBLIC_` ou enviado ao navegador.

Para habilitar o Facebook no projeto hospedado:

1. em **Meta for Developers**, crie um app com o caso de uso **Authentication
   and Account Creation** e configure **Facebook Login**;
2. confirme que as permissões `public_profile` e `email` estão disponíveis. O
   login no Supabase exige que o Facebook envie um e-mail confirmado;
3. em **Facebook Login → Settings → Valid OAuth Redirect URIs**, adicione a
   **Callback URL** exibida em **Supabase → Authentication → Providers → Facebook**
   (`https://SEU_PROJECT_REF.supabase.co/auth/v1/callback`). Esta é a URL que a
   Meta deve chamar, não a rota `/auth/callback` do Chamaí;
4. em **App Settings → Basic**, informe o domínio, a URL de privacidade
   (`https://SEU_DOMINIO/privacidade`) e a URL de exclusão de dados
   (`https://SEU_DOMINIO/exclusao-de-dados`). Informe também os termos
   (`https://SEU_DOMINIO/termos`) quando solicitados;
5. copie o **App ID** e o **App Secret** para o provedor Facebook no Supabase e
   habilite-o. O App Secret fica apenas no Supabase;
6. em **Supabase → Authentication → URL Configuration**, permita
   `http://localhost:3000/auth/callback` e
   `https://SEU_DOMINIO/auth/callback`. Teste com uma conta que tenha papel no
   app da Meta; para liberar o login a todos, publique o app e conclua as
   verificações exigidas pela Meta.

Se usar o Supabase Auth local, adicione também
`http://localhost:54321/auth/v1/callback` às URLs de retorno do Facebook e
configure o provedor local com o App ID e o App Secret por variáveis de ambiente.

## Estrutura

```text
src/app/                 páginas, layout e estilos
src/components/          experiência do cliente e do profissional
src/modules/             regras de disponibilidade, agendamento e contas
src/lib/supabase/        clientes SSR e browser
supabase/migrations/     esquema, RLS e funções transacionais
tests/                   motor de agenda e integração PostgreSQL
```

A criação do agendamento é feita pela função PostgreSQL `create_booking`. Ela
revalida região, antecedência, jornada e duração dentro de uma transação. Uma
`EXCLUDE USING gist` em `busy_intervals` impede intervalos sobrepostos para o
mesmo profissional, inclusive enquanto o pedido aguarda confirmação. Pedidos
pendentes expiram após 30 minutos e liberam o horário; o cliente pode reagendar
um pedido futuro, preservando o vínculo com a reserva anterior. O
profissional é a única pessoa que pode confirmar; o cliente pode cancelar até o
início do atendimento. O intervalo inclui a margem de deslocamento.

Todas as tabelas expostas têm RLS habilitado. Escritas são feitas por funções
autenticadas com permissões explícitas e checagem de `auth.uid()`.

## Verificações

```bash
npm run lint
npm run typecheck
npm test
npm run build
npx supabase db lint --local --schema public
npx supabase db advisors --local --type all
```

## Exclusão de conta

Pessoas autenticadas encontram **Excluir conta** no menu da conta; profissionais
também encontram a opção em **Editar perfil**. A exclusão exige digitar
EXCLUIR e não prossegue enquanto houver agendamentos em aberto. Após a
confirmação, o servidor remove as fotos do Storage, cancela a assinatura
profissional na Stripe (quando existir) e exclui o usuário no Supabase Auth.
As referências do banco apagam os dados associados à conta. A migration
20260921190000_delete_user_account.sql precisa estar aplicada para esse fluxo.

A página pública /exclusao-de-dados explica o procedimento e oferece um
contato para quem perdeu o acesso à conta. No painel de desenvolvedor da Meta,
use a URL pública dessa página no campo **Data Deletion Instructions URL**. O
Chamaí não implementa um callback automático de exclusão iniciado pela Meta.

## Escopo desta entrega

O Chamaí funciona como marketplace, agendador e ferramenta de gestão para
prestadores de serviços domiciliares. O painel do profissional reúne perfil,
áreas atendidas, disponibilidade semanal, atendimentos, métricas e um catálogo
de serviços. Cada serviço pode ter preço, duração e descrição próprios, além de
ser editado, pausado, reativado ou excluído sem apagar o histórico de agendamentos.

Esta primeira entrega não processa pagamentos online: o valor é informado no
anúncio e o pagamento é combinado diretamente entre cliente e profissional. Chat,
verificação de documentos e cálculo de trânsito por rota ficam fora desta fase.
Elétrica e hidráulica são tratadas como visita técnica; materiais e execução são
combinados após o diagnóstico.
