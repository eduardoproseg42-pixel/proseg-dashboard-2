# GitHub Actions — Sync PNCP automático

Atualiza a aba **LICITAÇÕES** do Google Sheet todos os dias. O HTML no Git só precisa do botão **Atualizar**.

---

## 1. Estrutura do repositório

### Opção A — Monorepo (HTML + sync) **recomendado**

```
seu-repo/
├── dashboard-proseg-v3.html          # ou index.html
├── pncp-sync/
│   ├── package.json
│   ├── src/
│   │   ├── pncp.js
│   │   ├── sheets.js
│   │   └── sync.js
│   ├── .env.example
│   └── .gitignore
└── .github/
    └── workflows/
        └── pncp-sync.yml            # já aponta para pasta pncp-sync/
```

### Opção B — Só o sync (repo separado)

Copie o conteúdo de `pncp-sync/` para a **raiz** do repo e use o workflow em  
`.github/workflows/pncp-sync-root.yml` (working-directory = `.`).

---

## 2. Service Account no Google Cloud

1. Acesse [Google Cloud Console](https://console.cloud.google.com/)
2. Crie um projeto (ou use um existente)
3. **APIs e serviços** → **Biblioteca** → ative **Google Sheets API**
4. **APIs e serviços** → **Credenciais** → **Criar credenciais** → **Conta de serviço**
5. Nome: `proseg-pncp-sync` → Criar
6. Role: pode deixar sem role no projeto (o acesso é pela planilha)
7. Abra a conta → **Chaves** → **Adicionar chave** → **JSON** → baixe o arquivo
8. Abra o JSON e copie o campo `client_email` (ex: `proseg-pncp-sync@....iam.gserviceaccount.com`)
9. No **Google Sheets** da PROSEG: **Compartilhar** → cole esse e-mail → permissão **Editor**

---

## 3. Secrets e Variables no GitHub

No repositório: **Settings → Secrets and variables → Actions**

### Secrets (obrigatórios)

| Nome | Valor |
|------|--------|
| `GOOGLE_SHEET_ID` | ID da planilha (trecho entre `/d/` e `/edit` na URL) |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | **Conteúdo inteiro** do arquivo JSON baixado (cole como texto) |

### Variables (opcionais)

| Nome | Exemplo | Padrão |
|------|---------|--------|
| `PNCP_UFS` | `RN,PB,CE,BA,PE` | RN,PB,CE,BA,PE,TO,RR |
| `PNCP_KEYWORDS` | `limpeza,saude,vigilancia` | limpeza,vigilancia,... |
| `PNCP_MAX_PAGES` | `10` | 10 |
| `GOOGLE_SHEET_TAB` | `LICITAÇÕES` | LICITAÇÕES |

---

## 4. Ativar o workflow

1. Faça push da pasta `pncp-sync/` e de `.github/workflows/pncp-sync.yml`
2. **Actions** → **PNCP Sync → Licitações** → **Run workflow** (teste manual)
3. Se passar, o agendamento diário (07:00 BRT) já fica ativo

Agenda atual no YAML:

```yaml
cron: '0 10 * * *'   # 10:00 UTC = 07:00 em Brasília (horário padrão)
```

Ajuste se quiser outro horário (UTC).

---

## 5. Conferir no dashboard

1. Rode o workflow (ou espere o cron)
2. Abra o HTML (GitHub Pages ou local)
3. Clique em **Atualizar**
4. Menu → **Licitações** → tabela preenchida

---

## 6. Problemas comuns

| Erro | Causa | Solução |
|------|--------|---------|
| `GOOGLE_SERVICE_ACCOUNT_JSON não configurado` | Secret vazio | Cole o JSON completo no secret |
| `The caller does not have permission` | Planilha não compartilhada | Compartilhe com o `client_email` como Editor |
| `GOOGLE_SHEET_ID não configurado` | Secret faltando | ID só o hash, sem URL |
| HTTP 400 `must be greater than or equal to 10` | tamanhoPagina &lt; 10 | Já corrigido no `pncp.js` |
| Timeout | Muitas UFs/páginas | Reduza `PNCP_MAX_PAGES` ou UFs |

---

## 7. Rodar só CSV (sem Sheets) no Actions

Altere no workflow o `OUTPUT_MODE` para `csv` e adicione um step de upload de artifact:

```yaml
- uses: actions/upload-artifact@v4
  with:
    name: licitacoes-pncp
    path: pncp-sync/output/*.csv
```

Útil para auditar o que seria gravado antes de ligar o Sheets.
