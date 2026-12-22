# Deploy no Coolify

Este guia monta o NEEI-Box de raiz num servidor com Coolify. No fim tens a
aplicação, um PostgreSQL e um volume para os ficheiros, com deploy a partir
do GitHub.

## Como funciona

```
push para main → GitHub Actions (formatação, lint, tipos, testes, build, Docker)
               → webhook do Coolify → build do Dockerfile → contentor novo
               → health check em /api/health
```

A imagem é construída a partir do `Dockerfile` da raiz (`node:26-alpine`,
multi-stage, `output: 'standalone'`). Ao arrancar, o contentor corre
`prisma migrate deploy` e depois o servidor Next.js. O Docker verifica
`GET /api/health` a cada 30 segundos.

## 1. Base de dados

No projeto do Coolify: New Resource, Database, PostgreSQL.

1. Dá-lhe um nome, por exemplo `neei-box-db`, e arranca-a.
2. Copia a Internal Connection String. Vai ser o `DATABASE_URL`.

Ativa os backups agendados na página da base de dados.

## 2. Aplicação

New Resource, Application, a partir do repositório GitHub, com o branch
`main` e build pack Dockerfile. O Dockerfile está na raiz do repositório e a
aplicação escuta na porta 3000.

## 3. Volume para os ficheiros

Na aplicação, em Persistent Storage, cria um volume:

- Name: `neei-box-uploads`
- Destination Path: `/app/uploads`

Sem isto, os ficheiros desaparecem a cada deploy. Inclui este volume nos
backups.

## 4. Variáveis de ambiente

Em Environment Variables:

```env
DATABASE_URL=postgresql://postgres:<password>@neei-box-db:5432/postgres?schema=public
UPLOAD_DIR=/app/uploads
MAX_FILE_SIZE_MB=50
MAX_STORAGE_LIMIT_GB=8

SMTP_HOST=smtp.office365.com
SMTP_PORT=587
SMTP_USER=neei@aaualg.pt
SMTP_PASS=<password ou app password>
SMTP_FROM="NEEI – AAUAlg <neei@aaualg.pt>"

ADMIN_EMAILS=a12345@ualg.pt
```

Marca `SMTP_PASS` e `DATABASE_URL` como secretas. A descrição de cada
variável está no [README](../README.md#variáveis-de-ambiente).

Com Microsoft 365, a conta precisa de ter SMTP AUTH ativo no centro de
administração. Sem isso o envio falha com `535 5.7.139`.

## 5. Ligar o deploy à CI

Há duas opções.

### Opção A: deploy só com a CI verde (recomendado)

1. No Coolify, na aplicação, desliga o Auto Deploy.
2. Em Webhooks copia o Deploy Webhook.
3. Em Keys & Tokens, nas definições do Coolify, cria um API token com
   permissão de deploy.
4. No GitHub, em Settings, Environments, cria o environment `production` e
   adiciona os secrets:
   - `COOLIFY_WEBHOOK`: o URL do passo 2
   - `COOLIFY_TOKEN`: o token do passo 3

O job "Deploy no Coolify" da CI chama o webhook depois de todos os outros
passarem. Podes ainda exigir aprovação manual no environment `production`.

### Opção B: auto-deploy do Coolify

Deixa o Auto Deploy ligado e não definas os secrets. O Coolify faz deploy a
cada push para `main`, mesmo que a CI falhe. O job de deploy da CI deteta
que não há secrets e não faz nada.

## 6. Primeiro deploy

Faz Deploy no Coolify e confirma:

- `https://<domínio>/api/health` responde `{"status":"ok",...}`;
- o login com um email da UAlg recebe o código e entra;
- um ficheiro enviado aparece em `/admin` e, depois de aprovado, na página
  da cadeira.

## Migrações

O contentor corre `prisma migrate deploy` a cada arranque. Para alterar o
schema, cria uma migração em local:

```bash
cd src
npx prisma migrate dev --name descricao-da-alteracao
```

Faz commit da pasta nova em `src/prisma/migrations/`. O próximo deploy
aplica-a.

Bases de dados antigas, criadas com `prisma db push`, não têm histórico de
migrações e o `migrate deploy` falha com P3005. O entrypoint trata disso uma
vez: sincroniza o schema com `db push` sem `--accept-data-loss` (recusa
qualquer alteração que apague dados) e marca as migrações existentes como
aplicadas.

## Problemas comuns

| Sintoma | Causa provável | O que fazer |
| --- | --- | --- |
| A API devolve 401 em tudo | `DATABASE_URL` errada ou tabelas em falta | Confirma a connection string e procura erros do Prisma nos logs do arranque |
| O login diz que não conseguiu enviar o código | SMTP mal configurado | Confirma `SMTP_*`. Com Microsoft 365, ativa o SMTP AUTH na conta |
| Erro 535 5.7.139 nos logs | Autenticação SMTP recusada | Password errada ou SMTP AUTH desligado na conta |
| Envio de ficheiro devolve 413 | Ficheiro acima de `MAX_FILE_SIZE_MB` | Ficheiro mais pequeno ou aumenta o limite |
| Envio de ficheiro devolve 507 | Espaço total esgotado | Aumenta `MAX_STORAGE_LIMIT_GB` ou o disco |
| Ficheiros desaparecem depois de um deploy | Volume não montado | Cria o volume em `/app/uploads` |
| Erros "Server Reference ID did not match" nos logs | Bots a testar Server Actions que a aplicação não tem | Podes ignorar |
| Muitos 429 atrás de um proxy | Todos os pedidos parecem vir do mesmo IP | Confirma que o proxy do Coolify envia `X-Real-IP` ou `X-Forwarded-For` |
