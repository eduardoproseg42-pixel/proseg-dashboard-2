/**
 * Escrita na aba LICITAÇÕES do Google Sheet (Dashboard PROSEG).
 * Requer service account com a planilha compartilhada (Editor).
 */

import { google } from 'googleapis';
import fs from 'fs';
import path from 'path';

const HEADERS = [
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

function rowToValues(r) {
  return [
    r.processo || '',
    r.orgao || '',
    r.modalidade || '',
    r.objeto || '',
    r.empresa || '',
    r.status || '',
    r.valor !== '' && r.valor != null ? r.valor : '',
    r.data || '',
    r.resultado || '',
    r._link || '',
    r._uf || '',
    r._cnpjOrgao || '',
  ];
}

export async function getSheetsClient(credentialsPath) {
  const credPath = path.resolve(credentialsPath);
  if (!fs.existsSync(credPath)) {
    throw new Error(
      `Arquivo de credenciais não encontrado: ${credPath}\n` +
        'Crie uma Service Account no Google Cloud, baixe o JSON e compartilhe a planilha com o e-mail da conta (Editor).'
    );
  }

  const auth = new google.auth.GoogleAuth({
    keyFile: credPath,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });

  const client = await auth.getClient();
  return google.sheets({ version: 'v4', auth: client });
}

/**
 * Garante que a aba existe; se não, cria.
 */
export async function ensureTab(sheets, spreadsheetId, tabName) {
  const meta = await sheets.spreadsheets.get({ spreadsheetId });
  const exists = meta.data.sheets?.some((s) => s.properties?.title === tabName);
  if (exists) return;

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [{ addSheet: { properties: { title: tabName } } }],
    },
  });
  console.log(`Aba criada: ${tabName}`);
}

/**
 * Escreve as linhas na aba. replace=true limpa e reescreve cabeçalho + dados.
 */
export async function writeLicitacoes(sheets, {
  spreadsheetId,
  tabName = 'LICITAÇÕES',
  rows = [],
  replace = true,
}) {
  await ensureTab(sheets, spreadsheetId, tabName);

  const values = [HEADERS, ...rows.map(rowToValues)];
  const range = `${tabName}!A1`;

  if (replace) {
    // Limpa a aba inteira e grava de novo
    await sheets.spreadsheets.values.clear({
      spreadsheetId,
      range: tabName,
    });
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values },
    });
  } else {
    // Lê processos existentes e só acrescenta novos
    const existing = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `${tabName}!A:A`,
    });
    const known = new Set(
      (existing.data.values || []).slice(1).map((r) => String(r[0] || '').trim()).filter(Boolean)
    );
    const novos = rows.filter((r) => r.processo && !known.has(String(r.processo).trim()));
    if (!novos.length) {
      console.log('Nenhum processo novo para acrescentar.');
      return { written: 0, total: rows.length };
    }
    // Se aba vazia (só cabeçalho ou nada), grava cabeçalho
    const hasHeader =
      existing.data.values?.length &&
      String(existing.data.values[0][0] || '').toLowerCase().includes('processo');
    if (!hasHeader) {
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [HEADERS] },
      });
    }
    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: `${tabName}!A1`,
      valueInputOption: 'USER_ENTERED',
      insertDataOption: 'INSERT_ROWS',
      requestBody: { values: novos.map(rowToValues) },
    });
    return { written: novos.length, total: rows.length };
  }

  return { written: rows.length, total: rows.length };
}
