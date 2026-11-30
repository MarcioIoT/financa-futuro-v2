import { gerarParcelas, nextId, nextParcId, parseRow, type Lancamento } from "./finance";
import { SPREADSHEET_ID } from "./sheets.config";
export { SPREADSHEET_ID } from "./sheets.config";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/google_sheets/v4";
export const ABA = "Lancamentos";

/** A linha 1 é o cabeçalho: a linha nova é sempre escrita logo abaixo, em A2:H2. */
export const TOP_RANGE = `${ABA}!A2:J2`;

const MES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

function headers() {
  const lovable = process.env["LOVABLE_API_KEY"];
  const sheets = process.env["GOOGLE_SHEETS_API_KEY"];
  if (!lovable || !sheets) throw new Error("Conexão com o Google Sheets não configurada");
  return { Authorization: `Bearer ${lovable}`, "X-Connection-Api-Key": sheets, "Content-Type": "application/json" };
}

async function call<T = { values?: unknown[][] }>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: headers() });
  if (!res.ok) {
    const body = await res.text();
    console.error(`Sheets request failed [${res.status}]: ${body}`);
    throw new Error(res.status === 429 ? "Limite do Google Sheets atingido, tente em instantes" : "Não foi possível falar com a planilha");
  }
  return res.json() as Promise<T>;
}

export const ABA_PARC = "Parcelamentos";
const sheetIdCache = new Map<string, number>();

/** Número interno de uma aba, lido uma vez e guardado em memória. */
async function sheetId(title: string = ABA): Promise<number> {
  const cached = sheetIdCache.get(title);
  if (cached !== undefined) return cached;
  const j = await call<{ sheets?: { properties?: { sheetId?: number; title?: string } }[] }>(
    `${GATEWAY_URL}/spreadsheets/${SPREADSHEET_ID}?fields=sheets.properties`,
  );
  const found = j.sheets?.find((s) => s.properties?.title === title)?.properties?.sheetId;
  if (typeof found !== "number") throw new Error(`Aba ${title} não encontrada na planilha`);
  sheetIdCache.set(title, found);
  return found;
}

/** Insere uma linha em branco na posição 2 (índice 1), empurrando as demais para baixo. */
export function insertTopRequest(id: number, rows = 1) {
  return {
    insertDimension: {
      range: { sheetId: id, dimension: "ROWS", startIndex: 1, endIndex: 1 + rows },
      inheritFromBefore: false,
    },
  };
}

export function buildRow(l: Omit<Lancamento, "id">, id: string): (string | number)[] {
  return [id, `'${l.data}`, MES[l.mes - 1] ?? "", l.ano, l.tipo, l.categoria, l.descricao, l.valor, l.pagamento ?? "", l.classificacao ?? ""];
}

export async function readRows(): Promise<unknown[][]> {
  const j = await call(`${GATEWAY_URL}/spreadsheets/${SPREADSHEET_ID}/values/${ABA}!A2:J?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING`);
  return j.values ?? [];
}

export async function listLancamentos(): Promise<Lancamento[]> {
  return (await readRows()).map(parseRow).filter((l): l is Lancamento => l !== null);
}

/** Grava o lançamento no topo da planilha, logo abaixo do cabeçalho. */
export async function saveLancamento(l: Omit<Lancamento, "id">): Promise<Lancamento> {
  const ids = (await readRows()).map((r) => String(r[0] ?? ""));
  const id = nextId(ids);
  await call(`${GATEWAY_URL}/spreadsheets/${SPREADSHEET_ID}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({ requests: [insertTopRequest(await sheetId())] }),
  });
  await call(`${GATEWAY_URL}/spreadsheets/${SPREADSHEET_ID}/values/${TOP_RANGE}?valueInputOption=USER_ENTERED`, {
    method: "PUT",
    body: JSON.stringify({ values: [buildRow(l, id)] }),
  });
  return { ...l, id };
}

/** Linha da planilha (1-based) onde está o ID, considerando o cabeçalho na linha 1. */
export function rowNumberForId(ids: string[], id: string): number | null {
  const i = ids.findIndex((x) => x === id);
  return i < 0 ? null : i + 2;
}

/** Reescreve a linha do lançamento com o mesmo ID, no lugar onde ele está na planilha. */
export async function updateLancamentoRow(l: Lancamento): Promise<Lancamento> {
  const ids = (await readRows()).map((r) => String(r[0] ?? ""));
  const row = rowNumberForId(ids, l.id);
  if (row === null) throw new Error("Lançamento não encontrado na planilha");
  await call(`${GATEWAY_URL}/spreadsheets/${SPREADSHEET_ID}/values/${ABA}!A${row}:J${row}?valueInputOption=USER_ENTERED`, {
    method: "PUT",
    body: JSON.stringify({ values: [buildRow(l, l.id)] }),
  });
  return l;
}

/** Remove a linha (1-based) inteira da aba, puxando as de baixo para cima. */
export function deleteRowRequest(id: number, row: number) {
  return { deleteDimension: { range: { sheetId: id, dimension: "ROWS", startIndex: row - 1, endIndex: row } } };
}

/** Apaga da planilha a linha do lançamento com esse ID. */
export async function deleteLancamentoRow(lancId: string): Promise<{ id: string }> {
  const ids = (await readRows()).map((r) => String(r[0] ?? ""));
  const row = rowNumberForId(ids, lancId);
  if (row === null) throw new Error("Lançamento não encontrado na planilha");
  await call(`${GATEWAY_URL}/spreadsheets/${SPREADSHEET_ID}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({ requests: [deleteRowRequest(await sheetId(), row)] }),
  });
  return { id: lancId };
}

/** Linha da aba Parcelamentos (A:H e K:L; I, J, M e N são fórmulas do cabeçalho). */
export function buildParcRow(l: Omit<Lancamento, "id" | "mes" | "ano">, n: number, id: string, hoje: string): (string | number)[] {
  return [id, `'${hoje}`, l.descricao.trim() || l.categoria, l.categoria, l.tipo, l.valor, n, l.data];
}

/**
 * Compra parcelada: grava o resumo na aba Parcelamentos e uma linha por parcela em Lancamentos,
 * nos meses certos, para as abas de ano somarem sozinhas.
 */
export async function saveParcelado(l: Omit<Lancamento, "id" | "mes" | "ano">, n: number, hoje: string): Promise<Lancamento[]> {
  const j = await call<{ valueRanges?: { values?: unknown[][] }[] }>(
    `${GATEWAY_URL}/spreadsheets/${SPREADSHEET_ID}/values:batchGet?ranges=${ABA}!A2:A&ranges=${ABA_PARC}!A2:A`,
  );
  const lancIds = (j.valueRanges?.[0]?.values ?? []).map((r) => String(r[0] ?? ""));
  const parcIds = (j.valueRanges?.[1]?.values ?? []).map((r) => String(r[0] ?? ""));
  const pid = nextParcId(parcIds);
  const parcelas = gerarParcelas(l, n);
  const ids: string[] = [];
  for (let i = 0; i < n; i++) ids.push(nextId([...lancIds, ...ids]));
  const criados = parcelas.map((p, i) => ({ ...p, id: ids[i]! }));
  // Mais recente (maior ID) no topo, como na aba hoje.
  const linhas = [...criados].reverse().map((c) => buildRow(c, c.id));
  const [lid, parcSheet] = [await sheetId(ABA), await sheetId(ABA_PARC)];
  await call(`${GATEWAY_URL}/spreadsheets/${SPREADSHEET_ID}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({ requests: [insertTopRequest(lid, n), insertTopRequest(parcSheet)] }),
  });
  const parc = buildParcRow(l, n, pid, hoje);
  await call(`${GATEWAY_URL}/spreadsheets/${SPREADSHEET_ID}/values:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      valueInputOption: "USER_ENTERED",
      data: [
        { range: `${ABA}!A2:J${1 + n}`, values: linhas },
        { range: `${ABA_PARC}!A2:H2`, values: [parc] },
        { range: `${ABA_PARC}!K2:L2`, values: [[l.pagamento ?? "", l.classificacao ?? ""]] },
      ],
    }),
  });
  return criados;
}
