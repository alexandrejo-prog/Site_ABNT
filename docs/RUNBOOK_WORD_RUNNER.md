# Runbook — Runner Windows com Word (`Site-ABNT-Word-Runner`)

> Procedimento operacional para o runner self-hosted usado por `verify-word`,
> `pdf-reference` e pelo workflow de manutenção da referência PDF do PR #22.
> Este runbook não altera código, testes nem workflows.

## 1. Requisitos do runner

- **Nome observado:** `Site-ABNT-Word-Runner`.
- **Rótulos exigidos pelos workflows:** `self-hosted`, `windows`, `word`.
  Os workflows usam `runs-on: [self-hosted, windows, word]`; o GitHub trata os
  rótulos sem diferenciar maiúsculas/minúsculas.
- **Labels registrados no runner local:** `self-hosted`, `Windows`, `X64`, `word`.
- **Microsoft Word COM:** versão **16.0** instalada e acessível por automação COM.
  Verificação rápida (PowerShell):
  ```powershell
  $w = New-Object -ComObject Word.Application
  try { $w.Version } finally { $w.Quit() }
  ```
- **Chromium do Playwright:** instalado para o usuário do runner (por exemplo,
  `C:\Users\User\AppData\Local\ms-playwright`), via `npx playwright install chromium`.
- **Instalação local:** runner em `C:\Users\User\actions-runner`, iniciado por
  `run.cmd`; registro com labels equivalentes a
  `config.cmd --labels self-hosted,windows,word`.

### Checagens rápidas

```bash
# Runner online e ocupado?
gh api repos/alexandrejo-prog/Site_ABNT/actions/runners \
  --jq '.runners[]|{name,status,busy,labels:[.labels[].name]}'

# Job atual do verify-word
gh api repos/alexandrejo-prog/Site_ABNT/actions/jobs/<job-id> \
  --jq '{name,status,conclusion,current:[.steps[]|select(.status=="in_progress")|.name]}'
```

Sem runner online com os rótulos exigidos, `verify-word` (que depende de
`verify-linux`) fica pendente e o merge fica bloqueado.

## 2. Lentidão em `actions/setup-node@v4` (`cache.tgz` ~504 MB)

### Sintoma

- O job fica em `Run actions/setup-node@v4` por vários minutos, sem falha.
- O processo do step está ativo na árvore:
  `Runner.Worker` → `node .../setup-node/v4/dist/setup/index.js` → `tar` → `gzip`.
- Arquivo `cache.tgz` de aproximadamente **504 MB** em
  `C:\Users\User\actions-runner\_work\_temp\<guid>\cache.tgz`, com extração para
  `_work\Site_ABNT\Site_ABNT` (cache npm de ~1,3 GB expandido).
- Não é falha de rede nem `ENOENT` do lock; é a restauração/compactação do cache
  npm configurada por `cache: npm` no `setup-node`.

### Diagnóstico pontual

```powershell
Get-CimInstance Win32_Process |
  Where-Object { $_.Name -match 'Runner|node|tar|gzip' } |
  Select-Object ProcessId,ParentProcessId,Name,CommandLine | Format-List
```

```bash
ls -lh /c/Users/User/actions-runner/_work/_temp/*/cache.tgz
```

- Se `tar`/`gzip` estiverem ativos e o `cache.tgz` estiver presente, a extração
  está em andamento: **aguardar** antes de cancelar.
- O step pode levar vários minutos em disco Windows/antivírus; o job só avança
  para os passos seguintes depois de terminar.

### Atalho de recuperação (quando realmente travar ou repetir demais)

1. Não rodar testes pesados localmente para “testar” o runner.
2. Cancelar apenas a execução desnecessária:
   ```bash
   gh run cancel <run-id>
   ```
3. Confirmar que não ficaram processos órfãos do worker/tar/gzip e remover
   temporários antigos em `_work\_temp` (nunca apagar `_work\Site_ABNT` em uso).
4. Listar e remover o cache npm pesado do repositório, se necessário:
   ```bash
   gh cache list -R alexandrejo-prog/Site_ABNT --limit 20
   gh cache delete <cache-id> -R alexandrejo-prog/Site_ABNT
   ```
   O cache de Playwright é separado (`Windows-playwright-...`); não apagar sem
   necessidade.
5. Reexecutar apenas o job necessário:
   ```bash
   gh run rerun <run-id> --job <job-id>
   ```
   Em push novo, o GitHub também cria uma execução nova; não deixar duas
   execuções `verify-word` ativas ao mesmo tempo no mesmo runner.

> Observação de melhoria futura (não alterar durante a espera do PR #22):
> revisar `cache: npm` no runner self-hosted, ou rotacionar o cache npm, para
> evitar restaurações de ~500 MB a cada trabalho.

## 3. Runs duplicadas e runs canceladas

- `.github/workflows/verify.yml` e `.github/workflows/e2e.yml` têm
  `on: push` e `on: pull_request`; cada push na branch de PR pode gerar duas
  execuções do mesmo commit.
- Quando uma execução antiga é cancelada, o job pode aparecer como `fail` em
  `gh pr checks 22` com conclusão `CANCELLED`, mesmo sem erro de código.
- **Regra para decisão do PR #22:** ignorar a run cancelada `53207864464`
  (`verify-word` cancelado) e considerar o resultado da execução atual do commit.
  Os required checks da `main` são `e2e`, `verify-linux` e `verify-word`.
- Se após o `verify-word` atual passar ainda houver resíduo cancelado atrapalhando
  a leitura do PR:
  1. Identificar a run antiga em `gh pr checks 22`.
  2. Confirmar que ela está `CANCELLED` e não pertence ao commit atual.
  3. Remover o resíduo apenas se necessário:
     ```bash
     gh run delete <run-id-antiga>
     ```
  4. Reconferir `gh pr checks 22` e `gh pr view 22 --json mergeable,mergeStateStatus`.
- A correção definitiva da duplicidade e o uso de `concurrency` estão no
  follow-up pós-merge: `docs/FOLLOWUP_CI_PR22.md`.
- A falha histórica de 0s em `.github/workflows/pdf-reference-refresh.yml` não
  bloqueia o merge do PR #22; fica no mesmo follow-up.
