# Follow-up pós-merge — CI do PR #22

> Escopo: itens de infraestrutura/CI deixados para depois do merge do PR #22
> (`fix/auditoria-ufla-release-2027-01-01`). A falha histórica de 0s em
> `.github/workflows/pdf-reference-refresh.yml` e a execução duplicada da run
> `53207864464` não bloqueiam a decisão de merge deste PR; ficam registradas aqui
> junto com o follow-up de `concurrency`.

## 1. Corrigir o schema de `.github/workflows/pdf-reference-refresh.yml`

- **Sintoma:** o workflow aparece no GitHub registrado pelo caminho do arquivo e
  falha em 0s, sem jobs nem logs, nas execuções disparadas por `push` (ex.:
  run `53214153558`, em `2027-01-01T23:09:19Z`; e a run histórica `53207862349`).
- **Ação:** revisar o schema/estrutura YAML de `.github/workflows/pdf-reference-refresh.yml`
  com um validador de GitHub Actions (`actionlint`, quando disponível) e conferir
  no GitHub se o workflow volta a ser aceito com nome e jobs válidos.
- **Gatilho:** o arquivo declara apenas `on: workflow_dispatch`; confirmar por que
  há execução `push` com falha de 0s e ajustar o schema/gatilho para não gerar
  execuções inválidas.
- **Validação:** acionar manualmente `workflow_dispatch` no runner com Word e
  confirmar que os jobs executam e registram logs/artefatos.
- **Critério de conclusão:** nenhuma nova run de 0s sem jobs/logs para esse
  workflow; execução manual conclui corretamente no runner Word.

## 2. `concurrency` e gatilhos únicos (evitar duplicidade `push`/`pull_request`)

- **Sintoma:** `.github/workflows/verify.yml` e `.github/workflows/e2e.yml` têm
  `on: push` e `on: pull_request`. Cada push na branch de um PR cria duas
  execuções do mesmo commit; o `verify-word` pode ficar duplicado/enfileirado e
  uma run cancelada ainda aparece como `fail` no PR.
- **Ação:** adicionar `concurrency` aos workflows (por exemplo, `group` por
  workflow + ref/PR e `cancel-in-progress: true`, avaliando com cuidado o job
  self-hosted com Word para não interromper execução em andamento sem limpeza).
- **Gatilhos:** restringir os eventos para evitar duplicidade — por exemplo,
  `push` apenas em `main` (ou branches protegidas) e `pull_request` para os PRs,
  ou condição equivalente — mantendo cobertura de push em `main` e de PRs.
- **Runs antigas:** validar que execuções antigas são canceladas/substituídas de
  forma limpa e que o required check `verify-word` continua reportando o
  resultado mais recente, sem resíduo `fail` de run cancelada.
- **Critério de conclusão:** um único conjunto de checks por commit de PR;
  `verify-linux`, `verify-word` e `e2e` reportam o resultado correto sem corrida
  de duplicatas.

## 3. Dependência do runner `[self-hosted, windows, word]`

- **Uso:** `verify-word` (`.github/workflows/verify.yml`, com `needs: verify-linux`)
  e `pdf-reference` (`.github/workflows/pdf-regression.yml`) exigem o runner
  `Site-ABNT-Word-Runner` com labels `[self-hosted, windows, word]`, Microsoft
  Word COM e Chromium do Playwright instalados.
- **Ação:** manter o runner online e monitorar fila, espaço em disco e limpeza
  dos caches npm/Playwright. Em `d4d5c30`, o `setup-node` restaurou um
  `cache.tgz` de ~503 MB (~1,3 GB expandido), deixando o step lento; avaliar
  rotação/limpeza desses caches e o custo de `cache: npm` no runner.
- **Recuperação:** documentar o registro (`config.cmd --labels self-hosted,windows,word`)
  e o procedimento de diagnóstico quando o job ficar pendente sem runner
  compatível (o merge fica bloqueado enquanto `verify-word` não concluir).
- **Critério de conclusão:** runner com Word COM/Chromium validados, caches
  controlados e procedimento de recuperação registrado.

## Critério de encerramento do follow-up

- Workflow `pdf-reference-refresh.yml` sem falha 0s.
- Sem execuções duplicadas desnecessárias por `push`/`pull_request`.
- Runner `[self-hosted, windows, word]` documentado, monitorado e com caches
  gerenciados.
- PR #22 mesclado com `e2e`, `verify-linux` e `verify-word` verdes.
