/**
 * Sync PNCP → CSV / JSON / Google Sheets (aba LICITAÇÕES)
 *
 * Uso:
 *   cp .env.example .env   # ajuste UFs e palavras-chave
 *   npm install
 *   npm run sync           # gera CSV em ./output
 *   npm run sync:sheets    # grava no Google Sheet (precisa credentials)
 */

import fs from 'fs';
import path from 'path';
import { coletarPropostas } from './pncp.js';

// dotenv opcional
try {
  const dotenv = await import('dotenv');
  dotenv.config();
} catch {
  /* usa variáveis de ambiente do sistema */
}

async function loadSheets() {
  return import('./sheets.js');
}

function parseList(value) {
  if (!value || !String(value).trim()) return [];
  return String(value)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseArgs(argv) {
  const out = { mode: process.env.OUTPUT_MODE || 'csv' };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--out' && argv[i + 1]) {
      out.mode = argv[++i];
    }
  }
  return out;
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function toCsv(rows) {
  const headers = [
    'Nº Processo',
    'Órgão',
    'Modalidade',
    'Objeto',
    'Empresa',
    'Status',
    'Valor Estimado',
    'Data Abertura',
    'Resultado',
    'Link PNCP',
    'UF',
    'CNPJ Órgão',
  ];
  const escape = (v) => {
    const s = v == null ? '' : String(v);
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.processo,
        r.orgao,
        r.modalidade,
        r.objeto,
        r.empresa,
        r.status,
        r.valor,
        r.data,
        r.resultado,
        r._link,
        r._uf,
        r._cnpjOrgao,
      ]
        .map(escape)
        .join(',')
    );
  }
  return lines.join('\n');
}

async function main() {
  const { mode } = parseArgs(process.argv);
  const ufs = parseList(process.env.PNCP_UFS);
  const keywords = parseList(process.env.PNCP_KEYWORDS);
  const maxPages = Number(process.env.PNCP_MAX_PAGES || 10);
  const delayMs = Number(process.env.PNCP_DELAY_MS || 400);
  const dataFinal = process.env.PNCP_DATA_FINAL || undefined;
  const dataInicial = process.env.PNCP_DATA_INICIAL || undefined;
  const codigoModalidade = process.env.PNCP_MODALIDADE || undefined;
  const outDir = path.resolve(process.env.OUT_DIR || './output');

  console.log('=== PROSEG · Sync PNCP ===');
  console.log('UFs:', ufs.length ? ufs.join(', ') : '(todas — volume alto)');
  console.log('Keywords:', keywords.length ? keywords.join(', ') : '(nenhuma)');
  console.log('Max páginas/UF:', maxPages || 'sem limite');
  console.log('Saída:', mode);
  console.log('');

  const started = Date.now();
  const rows = await coletarPropostas({
    ufs,
    dataFinal,
    dataInicial,
    codigoModalidade: codigoModalidade ? Number(codigoModalidade) : undefined,
    keywords,
    maxPages,
    delayMs,
    onProgress: (p) => {
      if (p.phase === 'fetch') console.log(`→ Buscando ${p.uf} (dataFinal=${p.dataFinal})...`);
      if (p.phase === 'uf-done') console.log(`  ${p.uf}: ${p.count} itens brutos | acumulado único: ${p.unique}`);
    },
  });

  // Ordena por data (mais recentes primeiro) quando possível
  rows.sort((a, b) => String(b.data).localeCompare(String(a.data)));

  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`\nTotal único após filtros: ${rows.length} (${elapsed}s)`);

  ensureDir(outDir);
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const modes = mode === 'all' ? ['csv', 'json', 'sheets'] : [mode];

  if (modes.includes('csv')) {
    const file = path.join(outDir, `licitacoes-pncp-${stamp}.csv`);
    fs.writeFileSync(file, toCsv(rows), 'utf8');
    // também um "latest" fixo para o dashboard importar fácil
    fs.writeFileSync(path.join(outDir, 'licitacoes-pncp-latest.csv'), toCsv(rows), 'utf8');
    console.log('CSV:', file);
  }

  if (modes.includes('json')) {
    const file = path.join(outDir, `licitacoes-pncp-${stamp}.json`);
    fs.writeFileSync(file, JSON.stringify(rows, null, 2), 'utf8');
    fs.writeFileSync(path.join(outDir, 'licitacoes-pncp-latest.json'), JSON.stringify(rows, null, 2), 'utf8');
    console.log('JSON:', file);
  }

  if (modes.includes('sheets')) {
    const sheetId = process.env.GOOGLE_SHEET_ID;
    const tab = process.env.GOOGLE_SHEET_TAB || 'LICITAÇÕES';
    const creds = process.env.GOOGLE_APPLICATION_CREDENTIALS || './credentials/service-account.json';
    const replace = String(process.env.SHEETS_REPLACE || 'true').toLowerCase() !== 'false';

    if (!sheetId) {
      console.error('GOOGLE_SHEET_ID não definido no .env — pulando Sheets.');
    } else {
      const { getSheetsClient, writeLicitacoes } = await loadSheets();
      const sheets = await getSheetsClient(creds);
      const result = await writeLicitacoes(sheets, {
        spreadsheetId: sheetId,
        tabName: tab,
        rows,
        replace,
      });
      console.log(`Sheets [${tab}]: ${result.written} linhas gravadas (de ${result.total})`);
    }
  }

  if (rows.length) {
    console.log('\nAmostra (3 primeiras):');
    for (const r of rows.slice(0, 3)) {
      console.log(`- [${r._uf}] ${r.processo} | ${r.orgao.slice(0, 40)} | ${r.objeto.slice(0, 60)}...`);
    }
  }

  console.log('\nConcluído. No dashboard PROSEG, abra o módulo Licitações e clique em Atualizar.');
}

main().catch((err) => {
  console.error('\nErro no sync:', err.message || err);
  process.exit(1);
});
