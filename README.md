# PROSEG Platform — Dashboard + Sync PNCP

Monorepo com:

| Item | Descrição |
|------|-----------|
| `index.html` | Dashboard modular (Visão Geral, Contratos, Financeiro, Licitações, etc.) |
| `pncp-sync/` | Script Node.js que consulta o PNCP e grava a aba **LICITAÇÕES** |
| `.github/workflows/` | Action diária que roda o sync automaticamente |

Os dados de contratos e fardamento vêm do **Google Sheets** (já integrado no HTML).  
As licitações abertas vêm do **PNCP** via Action → Sheet → HTML.

---

## Uso rápido do dashboard

1. Abra `index.html` no navegador **ou** publique no GitHub Pages
2. Clique em **Atualizar** para puxar o Sheet
3. Navegue pelos módulos no menu lateral

### GitHub Pages

1. Settings → Pages → Source: **Deploy from a branch**
2. Branch `main` → pasta `/` (root)
3. URL: `https://SEU-USUARIO.github.io/SEU-REPO/`

---

## Sync PNCP (GitHub Actions)

Guia completo: [docs/GITHUB-ACTIONS.md](docs/GITHUB-ACTIONS.md)

**Resumo:**

1. Google Cloud → Service Account + Sheets API
2. Compartilhe a planilha com o e-mail da service account (Editor)
3. Secrets no repo:
   - `GOOGLE_SHEET_ID`
   - `GOOGLE_SERVICE_ACCOUNT_JSON` (JSON inteiro)
4. Actions → **PNCP Sync → Licitações** → Run workflow
5. No dashboard: **Atualizar** → módulo **Licitações**

Agenda padrão: **todo dia às 07:00 (Brasília)**.

---

## Sync local (opcional)

```bash
cd pncp-sync
cp .env.example .env
npm install
npm run sync          # gera CSV em output/
npm run sync:sheets   # grava no Google Sheet
```

---

## Estrutura

```
proseg-dashboard/
├── index.html                 # Dashboard SPA
├── README.md
├── .gitignore
├── docs/
│   └── GITHUB-ACTIONS.md
├── pncp-sync/
│   ├── package.json
│   ├── .env.example
│   ├── .gitignore
│   ├── README.md
│   └── src/
│       ├── pncp.js
│       ├── sheets.js
│       └── sync.js
└── .github/
    └── workflows/
        └── pncp-sync.yml
```

---

## Abas do Google Sheet

| Aba | Origem |
|-----|--------|
| CONTRATOS SAÚDE | Manual / operação |
| CONTRATOS CLT | Manual / operação |
| CONTROLE DE FARDAMENTO | Manual / operação |
| FINANCEIRO | Opcional — criar quando for usar |
| LICITAÇÕES | **Preenchida pelo sync PNCP** |
| PROFISSIONAIS | Opcional — cadastro individual |

O `CONFIG` dentro do `index.html` já aponta para o `sheetId` da planilha PROSEG. Ajuste se mudar de planilha.
