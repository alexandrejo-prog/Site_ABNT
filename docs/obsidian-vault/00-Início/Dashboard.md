---
aliases: [início, home, index]
tags: [dashboard]
cssclass: dashboard
---

# 📚 Site_ABNT — Conhecimento Normativo

> Editor/normalizador acadêmico que exporta DOCX em conformidade plena com o Manual de Normalização da UFLA (6ª ed.) e ABNT vigente.

## 🎯 Status Atual

| Métrica | Valor |
|---------|-------|
| **Testes** | 1818 passed |
| **Arquivos** | 235 |
| **Gates** | 13/13 passed |
| **Fingerprint** | `405e573e52a2941d` |
| **Última atualização** | 2026-08-28 |

## 🗂️ Navegação Rápida

### Regras
- [[Regras UFLA]] — Regras do Manual da UFLA
- [[Regras ABNT]] — Normas ABNT quando a UFLA é omissa
- [[Margens e Tipografia]] — Constantes de formatação
- [[Espaçamento]] — Regras de espaçamento

### Tipos de Trabalho
- [[Dissertação]] — Mestrado
- [[Tese]] — Doutorado
- [[Monografia (TCC)]] — Graduação
- [[Artigo Científico]] — Publicação
- [[Resumo CPG]] — CPG/UFLA
- [[Projeto de Pesquisa]] — NBR 15287

### Decisões Normativas
- [[DECISION-009]] — Paisagem para tabelas largas
- [[DECISION-010]] — Paginação contínua
- [[Lista de Decisões]] — Todas as decisões

### Checklists
- [[Checklist-14]] — 14 correções (concluído)
- [[Checklist-15]] — 13 melhorias (concluído)
- [[Status Atual]] — Documento canônico

### Ferramentas
- [[GitHub Actions]] — CI/CD automatizado
- [[n8n Self-hosted]] — Automações
- [[Auditoria UFLA]] — Processo de auditoria

## 📊 Mapa de Conexões

```mermaid
graph TD
    A[Manual UFLA] --> B[Regras UFLA]
    A --> C[Template Oficial]
    B --> D[Tipo de Trabalho]
    C --> D
    D --> E[Exportador]
    E --> F[DOCX]
    F --> G[Auditoria]
    G --> H[Gates]
    H --> I{Aprovado?}
    I -->|Sim| J[Deploy]
    I -->|Não| K[Correção]
    K --> E
```

## 🔗 Links Úteis

- [Repositório GitHub](https://github.com/usuario/Site_ABNT)
- [STATUS_ATUAL.md](../../STATUS_ATUAL.md)
- [context.md](../../context.md)
- [PRD.md](../../PRD.md)
