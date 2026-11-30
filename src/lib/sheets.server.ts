import { nextId, parseRow, type Lancamento } from "./finance";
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

let sheetIdCache: number | null = null;

/** Número interno da aba Lancamentos, lido uma vez e guardado em memória. */
async function sheetId(): Promise<number> {
  if (sheetIdCache !== null) return sheetIdCache;
  const j = await call<{ sheets?: { properties?: { sheetId?: number; title?: string } }[] }>(
    `${GATEWAY_URL}/spreadsheets/${SPREADSHEET_ID}?fields=sheets.properties`,
  );
  const found = j.sheets?.find((s) => s.properties?.title === ABA)?.properties?.sheetId;
  if (typeof found !== "number") throw new Error(`Aba ${ABA} não encontrada na planilha`);
  sheetIdCache = found;
  return found;
}

/** Insere uma linha em branco na posição 2 (índice 1), empurrando as demais para baixo. */
export function insertTopRequest(id: number) {
  return {
    insertDimension: {
      range: { sheetId: id, dimension: "ROWS", startIndex: 1, endIndex: 2 },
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
