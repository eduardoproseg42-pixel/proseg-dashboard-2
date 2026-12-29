/**
 * Cliente de consulta pública do PNCP (Portal Nacional de Contratações Públicas)
 * Base: https://pncp.gov.br/api/consulta
 *
 * Observações da API:
 * - tamanhoPagina entre 10 e 50 (API rejeita valores < 10)
 * - página sem dados pode retornar HTTP 204
 * - totalPaginas vem no JSON; leia todas as páginas
 */

const BASE = 'https://pncp.gov.br/api/consulta/v1';

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function stripAccents(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function todayPlusDays(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

/**
 * GET com retry simples em 429/5xx
 */
async function fetchJson(url, { retries = 3, delayMs = 500 } = {}) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
    });

    if (res.status === 204) {
      return { data: [], totalPaginas: 0, totalRegistros: 0 };
    }

    if (res.status === 429 || res.status >= 500) {
      if (attempt === retries) {
        throw new Error(`PNCP ${res.status} após ${retries} tentativas: ${url}`);
      }
      await sleep(delayMs * attempt * 2);
      continue;
    }

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`PNCP ${res.status}: ${text.slice(0, 200)} | ${url}`);
    }

    return res.json();
  }
  return { data: [], totalPaginas: 0 };
}

/**
 * Lista contratações com prazo de proposta até dataFinal.
 * Endpoint: /contratacoes/proposta
 */
export async function fetchPropostasAbertas({
  uf,
  dataFinal,
  dataInicial,
  codigoModalidade,
  pagina = 1,
  tamanhoPagina = 50,
} = {}) {
  const params = new URLSearchParams();
  params.set('pagina', String(pagina));
  params.set('tamanhoPagina', String(Math.min(50, Math.max(10, tamanhoPagina || 50))));
  if (dataFinal) params.set('dataFinal', dataFinal);
  if (dataInicial) params.set('dataInicial', dataInicial);
  if (uf) params.set('uf', uf.toUpperCase());
  if (codigoModalidade) params.set('codigoModalidadeContratacao', String(codigoModalidade));

  const url = `${BASE}/contratacoes/proposta?${params}`;
  return fetchJson(url);
}

/**
 * Lista contratações publicadas em um período (qualquer status).
 * Endpoint: /contratacoes/publicacao
 */
export async function fetchPublicacoes({
  uf,
  dataInicial,
  dataFinal,
  codigoModalidade,
  pagina = 1,
  tamanhoPagina = 50,
} = {}) {
  const params = new URLSearchParams();
  params.set('pagina', String(pagina));
  params.set('tamanhoPagina', String(Math.min(50, Math.max(10, tamanhoPagina || 50))));
  if (dataInicial) params.set('dataInicial', dataInicial);
  if (dataFinal) params.set('dataFinal', dataFinal);
  if (uf) params.set('uf', uf.toUpperCase());
  if (codigoModalidade) params.set('codigoModalidadeContratacao', String(codigoModalidade));

  const url = `${BASE}/contratacoes/publicacao?${params}`;
  return fetchJson(url);
}

/**
 * Pagina todas as páginas de um endpoint de listagem.
 */
export async function fetchAllPages(fetchPage, { maxPages = 0, delayMs = 400 } = {}) {
  const first = await fetchPage(1);
  const items = [...(first.data || [])];
  const totalPaginas = Number(first.totalPaginas || 1);
  const limit = maxPages > 0 ? Math.min(maxPages, totalPaginas) : totalPaginas;

  for (let p = 2; p <= limit; p++) {
    await sleep(delayMs);
    const page = await fetchPage(p);
    if (!page.data?.length) break;
    items.push(...page.data);
  }

  return items;
}

/**
 * Normaliza um item bruto do PNCP para a linha da aba LICITAÇÕES do dashboard.
 * Colunas: Nº Processo | Órgão | Modalidade | Objeto | Empresa | Status | Valor Estimado | Data Abertura | Resultado
 */
export function mapToLicitacaoRow(item) {
  const orgao =
    item?.orgaoEntidade?.razaoSocial ||
    item?.orgaoEntidade?.nome ||
    item?.nomeOrgao ||
    '';
  const uf = item?.unidadeOrgao?.ufSigla || item?.uf || '';
  const municipio = item?.unidadeOrgao?.municipioNome || item?.municipioNome || '';
  const orgaoLabel = [orgao, municipio && uf ? `${municipio}/${uf}` : uf].filter(Boolean).join(' · ');

  const processo =
    item?.numeroControlePNCP ||
    item?.numeroCompra ||
    [item?.orgaoEntidade?.cnpj, item?.anoCompra, item?.sequencialCompra].filter(Boolean).join('/') ||
    '';

  const modalidade =
    item?.modalidadeNome ||
    item?.nomeModalidade ||
    (item?.codigoModalidadeContratacao != null
      ? `Modalidade ${item.codigoModalidadeContratacao}`
      : '');

  const objeto = (item?.objetoCompra || item?.objeto || '').replace(/\s+/g, ' ').trim();

  const valor =
    item?.valorTotalEstimado ??
    item?.valorEstimadoTotal ??
    item?.valorTotalHomologado ??
    null;

  const dataAbertura =
    item?.dataAberturaProposta ||
    item?.dataPublicacaoPncp ||
    item?.dataInclusao ||
    '';

  const dataEncerramento =
    item?.dataEncerramentoProposta ||
    item?.dataEncerramento ||
    '';

  const situacao =
    item?.situacaoCompraNome ||
    item?.situacaoNome ||
    item?.status ||
    (dataEncerramento ? 'Em andamento' : '');

  const link =
    item?.numeroControlePNCP
      ? `https://pncp.gov.br/app/editais/${encodeURIComponent(item.numeroControlePNCP)}`
      : item?.linkSistemaOrigem || '';

  return {
    processo: String(processo),
    orgao: orgaoLabel,
    modalidade: String(modalidade),
    objeto: objeto.slice(0, 500),
    empresa: '', // preenchido só após homologação / outra consulta
    status: String(situacao),
    valor: valor != null && valor !== '' ? Number(valor) : '',
    data: String(dataAbertura).slice(0, 19),
    resultado: dataEncerramento ? `Encerra proposta: ${String(dataEncerramento).slice(0, 19)}` : '',
    // metadados extras (não vão para o Sheet básico, mas ficam no JSON)
    _uf: uf,
    _cnpjOrgao: item?.orgaoEntidade?.cnpj || '',
    _numeroControlePNCP: item?.numeroControlePNCP || '',
    _link: link,
    _rawAno: item?.anoCompra,
    _rawSeq: item?.sequencialCompra,
  };
}

/**
 * Filtra por palavras-chave no objeto (sem acento, case-insensitive).
 */
export function filterByKeywords(rows, keywords) {
  if (!keywords?.length) return rows;
  const keys = keywords.map(stripAccents).filter(Boolean);
  return rows.filter((r) => {
    const obj = stripAccents(r.objeto);
    return keys.some((k) => obj.includes(k));
  });
}

/**
 * Coleta licitações abertas para uma ou mais UFs.
 */
export async function coletarPropostas({
  ufs = [],
  dataFinal,
  dataInicial,
  codigoModalidade,
  keywords = [],
  maxPages = 10,
  delayMs = 400,
  onProgress,
} = {}) {
  const dataF = dataFinal || todayPlusDays(30);
  const listaUfs = ufs.length ? ufs : ['']; // '' = sem filtro de UF (cuidado: volume alto)
  const all = [];
  const seen = new Set();

  for (const uf of listaUfs) {
    onProgress?.({ phase: 'fetch', uf: uf || 'BR', dataFinal: dataF });

    const items = await fetchAllPages(
      (pagina) =>
        fetchPropostasAbertas({
          uf: uf || undefined,
          dataFinal: dataF,
          dataInicial,
          codigoModalidade,
          pagina,
        }),
      { maxPages, delayMs }
    );

    for (const item of items) {
      const row = mapToLicitacaoRow(item);
      const key = row._numeroControlePNCP || row.processo;
      if (!key || seen.has(key)) continue;
      seen.add(key);
      all.push(row);
    }

    onProgress?.({ phase: 'uf-done', uf: uf || 'BR', count: items.length, unique: all.length });
    if (listaUfs.length > 1) await sleep(delayMs);
  }

  return filterByKeywords(all, keywords);
}

// Execução direta para teste rápido: node src/pncp.js
if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('pncp.js')) {
  const uf = process.env.PNCP_UFS?.split(',')[0]?.trim() || 'RN';
  console.log(`Teste PNCP — propostas abertas UF=${uf}...`);
  coletarPropostas({
    ufs: [uf],
    maxPages: 2,
    delayMs: 300,
    onProgress: (p) => console.log(p),
  })
    .then((rows) => {
      console.log(`\n${rows.length} licitações únicas`);
      console.log(JSON.stringify(rows.slice(0, 3), null, 2));
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
