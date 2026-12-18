---
name: deploy-production
description: >-
  Use esta skill quando o usuário pedir para fazer deploy em produção no projeto
  ViAMessaging, sincronizar a branch production, commitar as alterações atuais do
  workspace na branch homolog, fazer merge de homolog em production e subir
  production para o repositório remoto.
---

# Deploy Production (ViAMessaging)

Procedimento padrão do projeto **ViAMessaging** para sincronizar a branch `production`, commitar todas as alterações do contexto atual na branch `homolog`, realizar o merge para `production` e subir (`push`) a `production` para o GitHub (`https://github.com/edu-vini/viamessaging.git`).

## Pré-requisitos e Segurança

- **Nunca** faça force push (`--force`) em `production`, `homolog` ou `main`.
- **Nunca** ignore conflitos de merge: se houver conflito em qualquer etapa, pare imediatamente, informe os arquivos em conflito e resolva antes de prosseguir.
- **Nunca** exponha ou imprima o valor de `GITHUB_TOKEN`, `GITHUB_PAT` ou credenciais em logs, commits ou mensagens.
- Verifique se o remote `origin` está configurado (`git remote -v`). Caso não esteja, informe o usuário e pare.
- Carregue o PAT antes de executar comandos remotos (`fetch`, `ls-remote`, `pull`, `push`). A ordem de busca prioriza `.env.local` (ignorado pelo `.gitignore` via `.env*.local`), com fallback para `.env`, `.env.deploy`, `.secrets/github_token` e `.git-credentials` do usuário:
  ```powershell
  $pat = @(".env.local", ".env", ".env.deploy") | ForEach-Object {
    if (Test-Path $_) {
      Get-Content $_ | Where-Object { $_ -match '^GITHUB_(TOKEN|PAT)=' } | ForEach-Object { ($_ -split '=', 2)[1].Trim() }
    }
  } | Where-Object { $_ } | Select-Object -First 1

  if (-not $pat -and (Test-Path ".secrets/github_token")) {
    $pat = (Get-Content ".secrets/github_token" -Raw).Trim()
  }
  if (-not $pat -and (Test-Path "$env:USERPROFILE\.git-credentials")) {
    $pat = (Get-Content "$env:USERPROFILE\.git-credentials" | ForEach-Object {
      if ($_ -match 'https://[^:]+:([^@]+)@github\.com') { $Matches[1].Trim() }
    }) | Select-Object -First 1
  }
  if (-not $pat) { throw "PAT do GitHub não encontrado em .env.local, .env, .env.deploy, .secrets/github_token ou .git-credentials" }
  ```
- Use `-c url."https://x-access-token:$pat@github.com/".insteadOf="https://github.com/"` nos comandos `git fetch`, `git ls-remote`, `git pull` e `git push` para autenticar sem gravar o token em `.git/config`.

## Passo a Passo

### 1. Inspecionar o contexto e proteger alterações locais

1. Execute `git status` e `git remote -v` para verificar a branch atual, o remote `origin` e as alterações pendentes (modificadas, staged ou untracked).
2. Se houver alterações não commitadas (modified ou untracked), salve-as temporariamente com stash incluindo arquivos untracked:
   ```powershell
   git stash push -u -m "deploy-production: alterações do contexto"
   ```
   *(Anote que um stash foi criado para restaurá-lo na branch `homolog` no Passo 3.)*

### 2. Sincronizar a branch `production`

1. Busque as referências atualizadas do remoto usando o PAT:
   ```powershell
   git -c url."https://x-access-token:$pat@github.com/".insteadOf="https://github.com/" fetch origin
   ```
2. Faça checkout na branch `production` (criando a partir de `origin/production` se já existir no remoto, ou a partir de `origin/main` / `main` no primeiro deploy) e atualize-a se `origin/production` existir:
   ```powershell
   git checkout production 2>$null
   if ($LASTEXITCODE -ne 0) {
     git checkout -b production origin/production 2>$null
     if ($LASTEXITCODE -ne 0) { git checkout -b production main }
   }
   git -c url."https://x-access-token:$pat@github.com/".insteadOf="https://github.com/" ls-remote --exit-code --heads origin production | Out-Null
   if ($LASTEXITCODE -eq 0) {
     git -c url."https://x-access-token:$pat@github.com/".insteadOf="https://github.com/" pull origin production
   }
   ```

### 3. Commitar todas as alterações do contexto na branch `homolog`

1. Mude para a branch `homolog` (ou crie a partir de `origin/homolog`, ou de `production` caso `homolog` ainda não exista):
   ```powershell
   git checkout homolog 2>$null
   if ($LASTEXITCODE -ne 0) {
     git checkout -b homolog origin/homolog 2>$null
     if ($LASTEXITCODE -ne 0) { git checkout -b homolog production }
   }
   ```
   Se `origin/homolog` existir, sincronize antes:
   ```powershell
   git -c url."https://x-access-token:$pat@github.com/".insteadOf="https://github.com/" ls-remote --exit-code --heads origin homolog | Out-Null
   if ($LASTEXITCODE -eq 0) {
     git -c url."https://x-access-token:$pat@github.com/".insteadOf="https://github.com/" pull origin homolog
   }
   ```
2. Se um stash foi criado no Passo 1, restaure as alterações do contexto:
   ```powershell
   git stash pop
   ```
   - Se houver conflito ao aplicar o stash, resolva antes de continuar (não descarte o stash até confirmar que tudo foi aplicado corretamente).
3. Verifique os arquivos alterados com `git status` para garantir que nenhum arquivo sensível ou sessão local (como `.env`, `.env.local`, `.env.deploy`, `.secrets/` ou `data/sessions/`) está sendo incluído.
   - *Atenção*: arquivos de runtime como `data/admin_sessions.json` podem aparecer modificados após testes locais — avalie se devem ser revertidos (`git checkout -- data/admin_sessions.json`) antes de commitar.
4. Adicione todas as alterações do contexto e crie o commit na branch `homolog` com uma mensagem descritiva (ex.: Conventional Commits resumindo o que foi alterado no contexto):
   ```powershell
   git add -A
   git commit -m "<tipo>: <descrição concisa das alterações>"
   ```
   *(Se não houver nada para commitar em `homolog` além de commits já existentes nela, siga para o próximo passo.)*
5. Envie a branch `homolog` atualizada para o remoto:
   ```powershell
   git -c url."https://x-access-token:$pat@github.com/".insteadOf="https://github.com/" push -u origin homolog
   ```

### 4. Fazer merge de `homolog` em `production`

1. Volte para a branch `production`:
   ```powershell
   git checkout production
   ```
2. Faça o merge da branch `homolog` na `production`:
   ```powershell
   git merge homolog -m "chore(deploy): merge homolog into production"
   ```
   - Se houver conflitos de merge, pare e ajude o usuário a resolvê-los antes de continuar.

### 5. Subir a branch `production`

1. Envie a branch `production` atualizada para o remoto usando o PAT:
   ```powershell
   git -c url."https://x-access-token:$pat@github.com/".insteadOf="https://github.com/" push -u origin production
   ```

## Validação Final

Execute para confirmar que tudo foi sincronizado, mergeado e enviado corretamente:
```powershell
git status
git log -n 3 --oneline --decorate
```
Confirme que:
- A working tree está limpa (`nothing to commit, working tree clean`).
- `production` está alinhada com `origin/production` e contém o commit de `homolog`.
