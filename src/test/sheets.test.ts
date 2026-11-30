import { describe, expect, it } from "vitest";
import { TOP_RANGE, buildRow, insertTopRequest } from "@/lib/sheets.server";
import { SPREADSHEET_ID, LANC_KEY, LANC_STORE } from "@/lib/sheets.config";

describe("planilha conectada", () => {
  it("usa a nova planilha informada pelo usuário", () => {
    expect(SPREADSHEET_ID).toBe("1d65ag5oXB7YdZrduE-X1slskWhMC7jRuqe5WwA0xc8g");
  });
  it("isola os caches para não reutilizar lançamentos da planilha anterior", () => {
    expect(LANC_KEY).toEqual(["lancamentos", "1d65ag5oXB7YdZrduE-X1slskWhMC7jRuqe5WwA0xc8g"]);
    expect(LANC_STORE).toBe("gf:lancamentos:v1:1d65ag5oXB7YdZrduE-X1slskWhMC7jRuqe5WwA0xc8g");
  });
});

describe("gravação no topo da planilha", () => {
  it("escreve a linha nova na primeira linha depois do cabeçalho", () => {
    expect(TOP_RANGE).toBe("Lancamentos!A2:J2");
  });
  it("insere a linha na posição 2, empurrando as existentes para baixo", () => {
    const req = insertTopRequest(703818258);
    expect(req.insertDimension.range).toMatchObject({ sheetId: 703818258, dimension: "ROWS", startIndex: 1, endIndex: 2 });
  });
  it("monta a linha com ID, data como texto, mês, ano, tipo, categoria, descrição e valor", () => {
    expect(buildRow({ data: "2026-11-29", mes: 11, ano: 2026, tipo: "Despesa Variável", categoria: "Lazer", descricao: "Cinema", valor: 42.5 }, "L102"))
      .toEqual(["L102", "'2026-11-29", "Nov", 2026, "Despesa Variável", "Lazer", "Cinema", 42.5, "", ""]);
  });
  it("grava a forma de pagamento na coluna I", () => {
    expect(buildRow({ data: "2026-11-29", mes: 11, ano: 2026, tipo: "Despesa Variável", categoria: "Lazer", descricao: "Cinema", valor: 42.5, pagamento: "Pix" }, "L102")[8]).toBe("Pix");
  });
  it("grava a classificação na coluna J", () => {
    expect(buildRow({ data: "2026-11-29", mes: 11, ano: 2026, tipo: "Despesa Variável", categoria: "Lazer", descricao: "Cinema", valor: 42.5, classificacao: "Não Essencial" }, "L102")[9]).toBe("Não Essencial");
  });
});

import { rowNumberForId } from "@/lib/sheets.server";
describe("rowNumberForId", () => {
  it("acha a linha da planilha pelo ID (cabeçalho na linha 1)", () => {
    expect(rowNumberForId(["L003", "L002", "L001"], "L002")).toBe(3);
    expect(rowNumberForId(["L003"], "L999")).toBeNull();
  });
});

import { deleteRowRequest } from "@/lib/sheets.server";
describe("exclusão de lançamento", () => {
  it("apaga exatamente a linha do lançamento", () => {
    expect(deleteRowRequest(7, 3).deleteDimension.range).toEqual({ sheetId: 7, dimension: "ROWS", startIndex: 2, endIndex: 3 });
  });
});
