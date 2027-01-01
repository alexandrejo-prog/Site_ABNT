---
aliases: [n8n, automação, self-hosted, workflow automation]
tags: [ferramenta, automação]
---

# n8n Self-hosted

> Automações customizadas para o projeto Site_ABNT.

## O que é o n8n?

[n8n](https://n8n.io/) é uma plataforma de automação de workflows open-source e self-hosted.
Permite conectar APIs, serviços e scripts em fluxos visuais.

## Casos de Uso no Site_ABNT

### 1. Auditoria Automática + Notificação
- **Trigger:** Webhook do GitHub Actions (quando `ufla:audit` falha)
- **Ação:** Enviar notificação por Telegram/Slack/Email
- **Dados:** Relatório do `gates.json`

### 2. Relatório de Conformidade
- **Trigger:** Cron (semanal)
- **Ação:** Rodar `npm run ufla:audit` via SSH
- **Resultado:** Enviar resumo por email

### 3. Backup de Artefatos
- **Trigger:** Diário
- **Ação:** Copiar `artifacts/` para S3/Google Drive
- **Retenção:** 30 dias

### 4. Monitor de Performance
- **Trigger:** Após deploy
- **Ação:** Rodar Lighthouse
- **Alerta:** Se performance < 80

## Instalação

### Docker (Recomendado)

```bash
cd docs/n8n
docker-compose up -d
```

Acesse: `http://localhost:5678`

### Configuração Inicial

1. Criar conta de admin
2. Configurar credenciais:
   - **GitHub API:** Token para ler issues/workflows
   - **SSH:** Conexão com o servidor de deploy
   - **Telegram/Slack:** Bot para notificações
3. Importar workflows de exemplo

## Workflows de Exemplo

### workflow-audit-notify.json
- Escuta webhook do GitHub
- Lê o `gates.json`
- Envia resumo formatado por Telegram

### workflow-weekly-report.json
- Cron toda segunda às 9h
- Roda auditoria via SSH
- Envia relatório por email

## Variáveis de Ambiente

```env
# No .env do docker-compose
N8N_BASIC_AUTH_USER=admin
N8N_BASIC_AUTH_PASSWORD=sua_senha_aqui
N8N_HOST=localhost
N8N_PORT=5678
N8N_PROTOCOL=http
WEBHOOK_URL=http://localhost:5678
```

## Integração com GitHub Actions

Para enviar webhooks do GitHub para n8n:

```yaml
# No ufla-audit.yml, adicionar step:
- name: Notificar n8n em caso de falha
  if: failure()
  run: |
    curl -X POST http://seu-servidor:5678/webhook/ufla-audit \
      -H "Content-Type: application/json" \
      -d '{"status":"failed","branch":"${{ github.ref_name }}","sha":"${{ github.sha }}"}'
```

## Ver também

- [[GitHub Actions]]
- [[Auditoria UFLA]]
- Docker Compose: `docs/n8n/docker-compose.yml`
