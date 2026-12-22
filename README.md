# NEEI-Box

[![CI](https://github.com/neei-aaualg/NEEI-Box/actions/workflows/ci.yml/badge.svg)](https://github.com/neei-aaualg/NEEI-Box/actions/workflows/ci.yml)
![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue)

O NEEI-Box é onde os estudantes de Engenharia Informática da Universidade do
Algarve partilham apontamentos, exames resolvidos, slides e sebentas. Cada
material fica arrumado por unidade curricular, ano e semestre, e só aparece
para toda a gente depois de alguém do NEEI o aprovar.

Quem mantém o projeto é o Núcleo de Estudantes de Engenharia Informática
(NEEI) da AAUAlg. A aplicação corre num servidor do núcleo, com Coolify, e
tem mais de 500 materiais em 29 unidades curriculares.

Feito com Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4,
Prisma 6 e PostgreSQL, numa imagem Docker com Node.js 26.

## Índice

- [O que a aplicação faz](#o-que-a-aplicação-faz)
- [Começar em local](#começar-em-local)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Scripts](#scripts)
- [Arquitetura](#arquitetura)
- [Segurança](#segurança)
- [API](#api)
- [Modelo de dados](#modelo-de-dados)
- [CI e deploy](#ci-e-deploy)
- [Decisões de arquitetura](#decisões-de-arquitetura)
- [Contribuir](#contribuir)

## O que a aplicação faz

- Login com o email da UAlg (`a12345@ualg.pt`). Não há palavras-passe: a
  aplicação envia um código de 6 dígitos que vale 10 minutos.
- Lista de unidades curriculares agrupada por ano e semestre, com pesquisa.
- Envio de ficheiros (PDF, Office, imagens, arquivos ZIP e outros) com
  pré-visualização no browser quando o formato o permite.
- Etiquetas por material, como "Exame" ou "Frequência", e filtro por etiqueta
  em cada unidade curricular. No envio escolhe-se entre as etiquetas que já
  existem, para não aparecerem dez variantes da mesma.
- Revisão: o que um estudante envia fica pendente até um administrador
  aprovar ou rejeitar. O próprio autor vê os seus pendentes.
- Painel de administração em `/admin` para rever materiais, gerir unidades
  curriculares e promover ou despromover administradores.
- Tema claro e escuro, guardado no browser, sem piscar ao carregar.
- Layout pensado primeiro para telemóvel e testado a partir de 320 px de
  largura.

## Começar em local

Precisas de Node.js 22 ou mais recente (a produção e a CI usam o 26) e de um PostgreSQL. A forma mais
simples de ter um PostgreSQL é com Docker:

```bash
docker run -d --name neei-box-db -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=neei_box -p 5432:5432 postgres:16
```

Depois:

```bash
cd src
npm install
cp .env.example .env.local
npx prisma migrate deploy
npm run dev
```

A aplicação fica em http://localhost:3000. Sem SMTP configurado, o código de
login aparece no terminal com o prefixo `[AUTH-DEV]`. Isto só acontece em
desenvolvimento: em produção, sem SMTP, o login falha.

Para te tornares administrador em local, põe o teu email em `ADMIN_EMAILS`
antes de entrares pela primeira vez.

## Variáveis de ambiente

O ficheiro [`src/.env.example`](src/.env.example) tem todas as variáveis com
comentários.

| Variável | Para que serve | Valor por omissão |
| --- | --- | --- |
| `DATABASE_URL` | Ligação ao PostgreSQL | obrigatória |
| `UPLOAD_DIR` | Pasta onde ficam os ficheiros | `uploads` |
| `MAX_FILE_SIZE_MB` | Tamanho máximo de cada ficheiro | `50` |
| `MAX_STORAGE_LIMIT_GB` | Espaço total para ficheiros | `8` |
| `SMTP_HOST`, `SMTP_PORT` | Servidor de email | porta `587` |
| `SMTP_USER`, `SMTP_PASS` | Conta que envia os códigos | |
| `SMTP_FROM` | Remetente que aparece no email | `NEEI – AAUAlg <SMTP_USER>` |
| `RESEND_API_KEY`, `RESEND_FROM` | Alternativa ao SMTP. Se a chave existir, usa-se o Resend | |
| `ADMIN_EMAILS` | Emails que entram já como administradores, separados por vírgulas | |

Nunca faças commit de `.env.local` nem de credenciais reais.

## Scripts

Corre-os dentro de `src/`. A raiz tem atalhos com o mesmo nome.

| Script | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Build de produção (`output: 'standalone'`) |
| `npm run format:check` / `format:write` | Verifica ou corrige a formatação com Prettier |
| `npm run lint` | ESLint, falha com qualquer aviso |
| `npm run typecheck` | TypeScript sem gerar ficheiros |
| `npm test` | Testes com Vitest |
| `npm run test:coverage` | Testes com cobertura; falha abaixo de 100% |
| `npm run check` | Tudo o que a CI verifica, por ordem |

A cobertura de 100% aplica-se ao código de servidor: `lib/`, `app/api/` e
`proxy.ts`. Os componentes React ficam de fora.

## Arquitetura

![Diagrama de arquitetura do NEEI-Box](docs/architecture.png)

O diagrama pode ser editado em [`docs/architecture.drawio`](docs/architecture.drawio).

É uma única aplicação Next.js que serve as páginas e a API. Depende de três
coisas fora dela: o PostgreSQL, um volume em disco para os ficheiros e o
servidor de email.

Um pedido passa por estas camadas:

1. `src/proxy.ts` (o antigo middleware, que no Next.js 16 se chama proxy)
   aplica o rate limiting, recusa escritas vindas de outros sites e, sem
   cookie de sessão, devolve 401 na API ou redireciona as páginas para
   `/login`.
2. Os route handlers em `src/app/api/` validam a sessão e o papel do
   utilizador e validam cada campo que recebem. O proxy só vê se o cookie
   existe; quem decide se o pedido é permitido é a rota.
3. As páginas em `src/app/(ui)/` são server components que leem da base de
   dados e passam os dados a componentes cliente para a parte interativa.

Pastas principais:

```
NEEI-Box/
├── .github/            CI e Dependabot
├── Dockerfile          imagem multi-stage usada pelo Coolify
├── docs/               diagramas e guia de deploy
└── src/
    ├── app/(ui)/       páginas: início, login, cadeiras, materiais, admin
    ├── app/api/        API REST
    ├── components/     cabeçalho, rodapé, pré-visualização, etiquetas
    ├── lib/            auth, base de dados, ficheiros, validação, rate limiting
    ├── prisma/         schema e migrações
    ├── scripts/        entrypoint do contentor
    └── proxy.ts
```

## Segurança

Autenticação e sessões:

- O código de login tem 6 dígitos, expira em 10 minutos, aceita 5 tentativas
  e só pode ser usado uma vez. Na base de dados fica apenas o hash SHA-256.
- Só entram emails `a<número>@ualg.pt` ou os listados em `ADMIN_EMAILS`.
- A sessão é um token aleatório de 32 bytes guardado no cookie
  `__Host-neei_box_session` (`HttpOnly`, `Secure` em produção,
  `SameSite=Lax`). A base de dados guarda o hash, por isso apagar a linha
  termina a sessão de imediato. Dura 30 dias.

Rate limiting em todas as rotas, por IP, numa janela fixa de um minuto:

| Rotas | Pedidos por minuto |
| --- | --- |
| `/api/auth/*` | 10 |
| `/api/materials/upload` | 20 |
| `/api/files/*` | 300 |
| Outras escritas na API (`POST`, `PATCH`, `DELETE`) | 60 |
| Outras leituras na API | 120 |
| Páginas | 300 |

Algumas rotas têm limites próprios por cima destes: 5 pedidos de código por
email em 15 minutos, 10 tentativas de verificação por email em 15 minutos e
30 envios de ficheiros por utilizador por hora. Os contadores por conta ficam
separados dos contadores por IP, para que um ataque de muitos IPs não apague
o histórico de uma conta. Quando o limite é atingido a resposta é 429 com
`Retry-After`.

Os contadores vivem na memória do processo. Com uma só instância, que é como
o NEEI-Box corre, chega. Com várias réplicas cada uma teria os seus
contadores e seria preciso passar para Redis.

Pedidos e respostas:

- Escritas na API com `Origin` ou `Sec-Fetch-Site` de outro site levam 403.
- Cabeçalhos em todas as páginas: Content-Security-Policy,
  `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
  Referrer-Policy, Cross-Origin-Opener-Policy, Permissions-Policy e HSTS em
  produção.
- IDs são validados como UUID e textos têm limite de tamanho antes de chegar
  à base de dados.
- Os erros devolvem uma mensagem genérica. O detalhe vai para os logs do
  servidor.

Ficheiros:

- Os nomes são limpos e os caminhos verificados para impedir path traversal.
- Executáveis e scripts (`.exe`, `.bat`, `.ps1`, `.jar`, `.apk` e outros) são
  recusados, mesmo com pontos ou espaços no fim do nome.
- O tamanho é verificado antes de ler o corpo do pedido.
- Um estudante só consegue abrir ficheiros aprovados ou enviados por ele.
  Para os outros a resposta é 404, para não revelar que existem.
- Os ficheiros são servidos com uma CSP `sandbox` e com
  `Content-Disposition: attachment` para formatos que o browser poderia
  executar, como HTML ou SVG.

Administração:

- Um administrador não se pode despromover, e o último administrador não
  pode ser despromovido.

Contentor:

- Corre como utilizador sem privilégios (`nextjs`), sem npm nem yarn na
  imagem final, com os pacotes do Alpine atualizados no build.

Se encontrares uma vulnerabilidade, fala diretamente com o NEEI em vez de
abrir uma issue pública.

## API

Todas as rotas estão em `src/app/api/`. Sem sessão a resposta é 401; sem
permissão de administrador é 403.

| Rota | Método | O que faz | Acesso |
| --- | --- | --- | --- |
| `/api/health` | GET | Responde `{ "status": "ok" }` para o health check | público |
| `/api/auth/login` | POST | Envia o código de login para o email | público |
| `/api/auth/verify` | POST | Confirma o código e cria a sessão | público |
| `/api/auth/logout` | POST | Termina a sessão | público |
| `/api/courses` | GET | Lista as unidades curriculares | sessão |
| `/api/courses` | POST | Cria uma unidade curricular | admin |
| `/api/courses/[id]` | PATCH, DELETE | Edita ou apaga (apaga também os ficheiros) | admin |
| `/api/materials/upload` | POST | Envia um material (multipart) | sessão |
| `/api/materials/[id]` | DELETE | Apaga um material e o ficheiro | admin |
| `/api/materials/[id]/review` | POST | Aprova ou rejeita | admin |
| `/api/files/[...path]` | GET | Devolve o ficheiro | sessão |
| `/api/admin/users` | GET, POST | Lista utilizadores ou adiciona um com papel definido | admin |
| `/api/admin/users/[id]` | PATCH | Muda o papel de um utilizador | admin |

## Modelo de dados

![Diagrama entidade-relação do NEEI-Box](docs/er.drawio.png)

O diagrama pode ser editado em [`docs/er.drawio`](docs/er.drawio). O schema
está em [`src/prisma/schema.prisma`](src/prisma/schema.prisma) e as migrações
em `src/prisma/migrations/`.

| Tabela | Guarda |
| --- | --- |
| `profiles` | Utilizadores: email e papel (`STUDENT` ou `ADMIN`) |
| `courses` | Unidades curriculares: nome, ano e semestre |
| `materials` | Materiais: título, ficheiro, estado da revisão e autor |
| `tags` | Etiquetas, como "Exame" ou "Frequências", partilhadas por todas as cadeiras |
| `material_tags` | Liga cada material às suas etiquetas, pela ordem escolhida no envio |
| `sessions` | Sessões ativas, só com o hash do token |
| `otp_tokens` | Códigos de login pendentes, só com o hash |

Apagar um utilizador apaga as suas sessões e materiais. Apagar uma unidade
curricular apaga os seus materiais. Apagar um material apaga as suas ligações
em `material_tags`, mas as etiquetas ficam sempre em `tags`: nenhuma etiqueta é
apagada automaticamente.

Cada etiqueta tem um `name`, que é o que aparece no site, e um `slug` único:
o nome em minúsculas, sem acentos e com os espaços normalizados. É o `slug`
que impede duplicados como "Exame" e "exame ". Cada material pode ter até 10
etiquetas, com até 40 caracteres cada.

Os estudantes só podem usar etiquetas que já existem. Criar etiquetas novas fica
para os administradores, para que um envio pendente ou rejeitado nunca defina o
nome de uma etiqueta que os outros veem. Os nomes são normalizados para NFC e
não podem ter caracteres invisíveis nem acentos soltos. As etiquetas novas só
podem ter letras, números, espaços e `- . ' ( ) + # &`.

## CI e deploy

A CI corre no GitHub Actions em cada push e pull request para `main` e `dev`,
com cinco jobs:

| Job | Verifica |
| --- | --- |
| Formatação, lint, tipos e testes | Prettier, ESLint sem avisos, TypeScript e testes com cobertura de 100% |
| Build do Next.js | Que o build de produção passa |
| Dependências vulneráveis | `npm audit` das dependências de produção, falha com severidade alta ou crítica |
| Imagem Docker | Build do `Dockerfile` e arranque do contentor até `/api/health` responder |
| Deploy no Coolify | Só em push para `main` e depois dos outros quatro passarem |

O deploy é feito pelo Coolify, que constrói o `Dockerfile` da raiz. Há duas
formas de o ligar:

- Auto-deploy do Coolify: o Coolify faz deploy a cada push para `main`. É o
  mais simples, mas faz deploy mesmo que a CI falhe.
- Webhook a partir da CI (recomendado): desliga o auto-deploy no Coolify e
  define os secrets `COOLIFY_WEBHOOK` e `COOLIFY_TOKEN` no environment
  `production` do GitHub. O job de deploy só chama o webhook se a CI passar.

Ao arrancar, o contentor corre `prisma migrate deploy`. Se a base de dados já
tiver tabelas sem histórico de migrações (erro P3005, de quando se usava
`db push`), sincroniza o schema sem apagar dados e marca as migrações
existentes como aplicadas. Daí em diante usa só `migrate deploy`.

O Dependabot abre pull requests semanais para dependências npm e mensais para
as actions e a imagem base.

O passo a passo para montar o Coolify está em
[`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Decisões de arquitetura

**Servidor próprio em vez de SaaS.** O projeto começou com ficheiros no
OneDrive, passou para Supabase e Vercel e acabou num servidor do NEEI com
Coolify. Assim os dados e os ficheiros ficam com o núcleo e o custo é
previsível. Em troca, backups e atualizações são responsabilidade nossa.

**Uma só aplicação para páginas e API.** Um deploy, a mesma verificação de
permissões em todo o lado e nenhuma chamada de rede entre frontend e backend.
Escala na vertical, o que chega para um curso.

**Login por código em vez de palavra-passe.** Não há palavras-passe para
guardar nem para recuperar, e só quem tem email da UAlg entra. Depende do
servidor de email estar a funcionar.

**Sessões opacas em vez de JWT.** Terminar uma sessão é apagar uma linha. O
custo é uma consulta à base de dados por pedido, que aqui não se nota.

**Etiquetas numa tabela própria.** Ao início as etiquetas eram o texto do
campo `description`, separado por `/`, `,` ou `;`. Passaram para as tabelas
`tags` e `material_tags`, o que permite procurar por etiqueta com um índice,
evitar duplicados com o `slug` e, um dia, dar-lhes cor ou descrição sem mexer
nos materiais. A migração `20261222160000_material_tags` copiou as etiquetas
antigas e removeu a coluna.

**Ficheiros em disco.** Um volume persistente do Coolify em `/app/uploads`.
Não depende de mais nenhum serviço. A rota de ficheiros lê o ficheiro inteiro
para memória, o que funciona com o limite de 50 MB.

**Rate limiting em memória.** Sem Redis nem outro serviço. Funciona porque há
uma instância; ver [Segurança](#segurança).

**Tema sem biblioteca.** Um script no `<head>` aplica o tema antes de a
página aparecer e um `useSyncExternalStore` mantém o botão em sincronia. São
cerca de 120 linhas.

## Contribuir

1. Cria um branch a partir de `main`.
2. Usa [Conventional Commits](https://www.conventionalcommits.org/pt-br/v1.0.0/)
   nas mensagens: `feat(ui): ...`, `fix(security): ...`, `docs: ...`,
   `ci: ...`, `test: ...`, `chore(deps): ...`.
3. Antes de abrir o pull request corre `npm run check` dentro de `src/`.
   Código novo em `lib/`, `app/api/` ou `proxy.ts` precisa de testes, porque
   a CI exige 100% de cobertura.
4. Abre o pull request para `main`. O merge só acontece com a CI verde.

## Licença

MIT. Ver [`LICENSE`](LICENSE).

© 2026 NEEI, Núcleo de Estudantes de Engenharia Informática da AAUAlg.
