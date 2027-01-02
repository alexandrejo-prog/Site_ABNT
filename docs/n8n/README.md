# n8n Self-hosted — Automações Site_ABNT

## Instalação Rápida

```bash
# 1. Copiar variáveis de ambiente
cp .env.example .env
# Editar .env com suas credenciais

# 2. Iniciar
docker-compose up -d

# 3. Acessar
# http://localhost:5678
```

## Workflows Incluídos

### 1. workflow-audit-notify.json
Notificação via Telegram quando `ufla:audit` falha.

**Setup:**
1. Importar no n8n
2. Configurar credencial Telegram Bot
3. Configurar webhook no GitHub Actions

### 2. workflow-weekly-report.json
Relatório semanal de conformidade.

**Setup:**
1. Importar no n8n
2. Configurar credencial SSH
3. Ajustar schedule conforme necessário

## Integração com GitHub Actions

Adicionar este step no `ufla-audit.yml`:

```yaml
- name: Notificar n8n
  if: failure()
  run: |
    curl -X POST http://seu-servidor:5678/webhook/ufla-audit \
      -H "Content-Type: application/json" \
      -d '{"status":"failed","branch":"${{ github.ref_name }}","sha":"${{ github.sha }}"}'
```

## Comandos Úteis

```bash
# Ver logs
docker-compose logs -f n8n

# Parar
docker-compose down

# Atualizar
docker-compose pull
docker-compose up -d

# Backup do banco
docker-compose exec n8n n8n export:workflow --all --output=/tmp/backup.json
```

## Ver também

- [[n8n Self-hosted]] (vault Obsidian)
- [[GitHub Actions]]
- [[Auditoria UFLA]]
