# PROSEG · Sync PNCP → Licitações

Script Node.js (ESM) que consulta a **API pública do PNCP** e gera:

- CSV / JSON locais, **ou**
- gravação direta na aba **`LICITAÇÕES`** do Google Sheet do Dashboard PROSEG

O dashboard (`dashboard-proseg-v3.html`) já lê essa aba no sync — sem dados inventados.

---

## Requisitos

- Node.js **18+** (usa `fetch` nativo)
- Rede liberada para `https://pncp.gov.br`
- (Opcional) Google Cloud Service Account para gravar no Sheet

---

## Instalação

```bash
cd pncp-sync
cp .env.example .env
npm install
```

Edite o `.env`:

```env
PNCP_UFS=RN,PB,CE
PNCP_KEYWORDS=limpeza,vigilancia,portaria,saude,medico
OUTPUT_MODE=csv
```

---

## Uso

### 1) Só gerar CSV (recomendado para testar)

```bash
npm run sync
# ou
npm run sync:csv
```

Arquivos em `./output/`:

- `licitacoes-pncp-latest.csv` — sempre o último sync
- `licitacoes-pncp-YYYY-....csv` — histórico com timestamp

Importe o CSV na aba `LICITAÇÕES` do Sheet (Arquivo → Importar) **ou** use o modo Sheets abaixo.

### 2) JSON

```bash
npm run sync:json
```

### 3) Gravar no Google Sheets

1. Google Cloud Console → crie um projeto → ative **Google Sheets API**
2. Crie uma **Service Account** → baixe o JSON
3. Salve em `credentials/service-account.json`
4. Compartilhe a planilha PROSEG com o **e-mail da service account** (permissão Editor)
5. No `.env`:

```env
OUTPUT_MODE=sheets
GOOGLE_SHEET_ID=1QVbG4gdAFlzaFNZ1gfVxaqDBblTyBYm3XraaYZASoFY
GOOGLE_SHEET_TAB=LICITAÇÕES
GOOGLE_APPLICATION_CREDENTIALS=./credentials/service-account.json
SHEETS_REPLACE=true
```

```bash
npm run sync:sheets
```

`SHEETS_REPLACE=true` apaga a aba e reescreve.  
`false` só acrescenta processos que ainda não existem (coluna Nº Processo).

### 4) Tudo de uma vez

```env
OUTPUT_MODE=all
```

```bash
npm run sync
```

### 5) Teste rápido só da API

```bash
PNCP_UFS=RN node src/pncp.js
```

---

## Colunas gravadas (compatíveis com o dashboard)

| Coluna | Origem PNCP |
|---|---|
| Nº Processo | `numeroControlePNCP` / composição CNPJ-ano-seq |
| Órgão | razão social + município/UF |
| Modalidade | nome da modalidade |
| Objeto | `objetoCompra` |
| Empresa | (vazio nas propostas abertas) |
| Status | situação da compra |
| Valor Estimado | `valorTotalEstimado` |
| Data Abertura | abertura da proposta / publicação |
| Resultado | data de encerramento da proposta |
| Link PNCP | URL do edital |
| UF / CNPJ Órgão | metadados extras |

---

## Agendamento (cron)

Exemplo — todo dia às 7h:

```cron
0 7 * * * cd /caminho/pncp-sync && /usr/bin/npm run sync:sheets >> logs/pncp.log 2>&1
```

Ou use **GitHub Actions**, **Railway cron**, **n8n**, etc.

---

## Limites e boas práticas da API PNCP

- **tamanhoPagina** entre **10 e 50** (valores &lt; 10 retornam HTTP 400)
- Sempre leia `totalPaginas` (não pare na página 1)
- HTTP **204** = página sem corpo (tratar como vazio)
- Use `PNCP_DELAY_MS` (padrão 400) entre páginas/UFs
- Filtre por **UF + keywords** para volume gerenciável
- O endpoint `/contratacoes/proposta` lista o que ainda aceita proposta até `dataFinal`

Documentação oficial: https://pncp.gov.br/api/consulta/swagger-ui/index.html

---

## Estrutura

```
pncp-sync/
├── package.json
├── .env.example
├── README.md
├── credentials/          # service-account.json (não versionar)
├── output/               # CSV/JSON gerados
└── src/
    ├── pncp.js           # cliente HTTP + mapeamento
    ├── sheets.js         # Google Sheets API
    └── sync.js           # orquestração CLI
```

---

## Integração com o Dashboard

1. Rode o sync (CSV importado ou `sync:sheets`)
2. Abra o `dashboard-proseg-v3.html`
3. Clique em **Atualizar**
4. Menu lateral → **Licitações**

Se a aba existir e tiver linhas, o módulo mostra KPIs e a tabela. Se estiver vazia, o empty-state orienta a criar/preencher a aba.
