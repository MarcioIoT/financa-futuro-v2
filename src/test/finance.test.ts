import { describe, expect, it } from "vitest";
import { parseRow, parseValor, resumoMes, resumoGeral, serieMensal, nextId, type Lancamento } from "@/lib/finance";

const L = (ano: number, mes: number, tipo: Lancamento["tipo"], valor: number): Lancamento => ({
  id: "x", data: `${ano}-${String(mes).padStart(2, "0")}-01`, mes, ano, tipo, categoria: "c", descricao: "", valor,
});

describe("finance", () => {
  it("parses BRL text values", () => {
    expect(parseValor("R$ 7.200,00")).toBe(7200);
    expect(parseValor(130.5)).toBe(130.5);
  });
  it("parses a sheet row", () => {
    expect(parseRow(["L1", "2026-11-05", "Nov", "2026", "Despesa Variável", "Lazer", "x", "R$ 1.350,00"])).toMatchObject({ mes: 11, ano: 2026, valor: 1350, tipo: "Despesa Variável" });
  });
  it("computes month result, weights and comparison (CM01–CM10)", () => {
    const list = [L(2026, 10, "Ganho", 8000), L(2026, 10, "Despesa Fixa", 3000), L(2026, 11, "Ganho", 8500), L(2026, 11, "Despesa Fixa", 3240), L(2026, 11, "Despesa Variável", 2160)];
    const r = resumoMes(list, 2026, 11);
    expect(r.gastos).toBe(5400);
    expect(r.sobra).toBe(3100);
    expect(r.situacao).toBe("Superávit");
    expect(r.pesoFixas).toBeCloseTo(3240 / 8500);
    expect(r.propFixas).toBeCloseTo(0.6);
    expect(r.anterior?.sobra.abs).toBe(-1900);
  });
  it("marks deficit", () => {
    expect(resumoMes([L(2026, 1, "Despesa Fixa", 10)], 2026, 1).situacao).toBe("Déficit");
  });
  it("accumulates and ranks months (CG01–CG09)", () => {
    const list = [L(2026, 1, "Ganho", 100), L(2026, 2, "Despesa Fixa", 50), L(2026, 3, "Ganho", 300), L(2026, 4, "Ganho", 200)];
    const g = resumoGeral(list);
    expect(g.saldo).toBe(550);
    expect(g.serie.at(-1)?.acumulado).toBe(550);
    expect(g.melhores[0]?.mes).toBe(3);
    expect(g.sequenciaAtual).toBe(2);
    expect(g.maiorSequencia).toBe(2);
  });
  it("generates next id", () => {
    expect(nextId(["L101", "L008", "ID"])).toBe("L102");
  });
  it("calculates each month's balance as income minus fixed and variable expenses", () => {
    const series = serieMensal([
      L(2025, 11, "Ganho", 1000), L(2025, 11, "Despesa Fixa", 400), L(2025, 11, "Despesa Variável", 100),
      L(2026, 11, "Ganho", 800), L(2026, 11, "Despesa Fixa", 600), L(2026, 11, "Despesa Variável", 300),
      L(2026, 12, "Ganho", 200), L(2026, 12, "Despesa Variável", 200),
    ]);
    expect(series.map(({ ano, mes, ganhos, gastos, sobra }) => ({ ano, mes, ganhos, gastos, sobra }))).toEqual([
      { ano: 2025, mes: 11, ganhos: 1000, gastos: 500, sobra: 500 },
      { ano: 2026, mes: 11, ganhos: 800, gastos: 900, sobra: -100 },
      { ano: 2026, mes: 12, ganhos: 200, gastos: 200, sobra: 0 },
    ]);
  });
});

import { porPagamento } from "@/lib/finance";
describe("porPagamento", () => {
  const P = (tipo: Lancamento["tipo"], valor: number, pagamento: string): Lancamento => ({ ...L(2026, 11, tipo, valor), pagamento });
  it("ordena as despesas pela forma com maior valor, ignorando ganhos e lançamentos sem forma", () => {
    const r = porPagamento([P("Despesa Variável", 100, "Pix"), P("Despesa Fixa", 300, "Cartão de Crédito"), P("Despesa Variável", 50, "Pix"), P("Ganho", 1000, "Pix"), P("Despesa Variável", 80, "")]);
    expect(r.map((f) => [f.forma, f.valor, f.qtd])).toEqual([["Cartão de Crédito", 300, 1], ["Pix", 150, 2]]);
    expect(r[0]!.pct).toBeCloseTo(300 / 450);
  });
  it("lê a forma de pagamento da coluna I", () => {
    expect(parseRow(["L1", "2026-11-01", "Nov", 2026, "Despesa Variável", "c", "d", 10, "Boleto"])?.pagamento).toBe("Boleto");
  });
});

import { porClassificacao } from "@/lib/finance";
describe("porClassificacao", () => {
  const C = (tipo: Lancamento["tipo"], valor: number, classificacao: string): Lancamento => ({ ...L(2026, 11, tipo, valor), classificacao });
  it("soma despesas por classificação, ignora ganhos e separa o que não foi classificado", () => {
    const r = porClassificacao([C("Despesa Fixa", 600, "Essencial"), C("Despesa Variável", 300, "Não Essencial"), C("Despesa Variável", 100, "Investimento"), C("Ganho", 5000, "Essencial"), C("Despesa Variável", 70, "")]);
    expect(r.itens.map((c) => [c.classe, c.valor])).toEqual([["Essencial", 600], ["Não Essencial", 300], ["Investimento", 100]]);
    expect(r.total).toBe(1000);
    expect(r.itens[0]!.pct).toBeCloseTo(0.6);
    expect(r.semClassificacao).toBe(70);
  });
  it("lê a classificação da coluna J", () => {
    expect(parseRow(["L1", "2026-11-01", "Nov", 2026, "Despesa Variável", "c", "d", 10, "Pix", "Essencial"])?.classificacao).toBe("Essencial");
  });
});

import { gerarParcelas, somaMeses, nextParcId } from "@/lib/finance";
describe("parcelamentos", () => {
  const base = { data: "2026-01-31", tipo: "Despesa Variável" as const, categoria: "Eletrônicos", descricao: "Notebook", valor: 300 };
  it("gera uma linha por parcela, mês a mês, com (k/n) na descrição", () => {
    const p = gerarParcelas(base, 10);
    expect(p).toHaveLength(10);
    expect(p[0]).toMatchObject({ data: "2026-01-31", mes: 1, ano: 2026, descricao: "Notebook (1/10)", valor: 300 });
    expect(p[9]).toMatchObject({ mes: 10, ano: 2026, descricao: "Notebook (10/10)" });
  });
  it("vira o ano e ajusta o dia em meses mais curtos", () => {
    expect(somaMeses("2026-01-31", 1)).toBe("2026-02-28");
    expect(somaMeses("2026-11-15", 3)).toBe("2027-02-15");
  });
  it("numera os parcelamentos como P001, P002...", () => {
    expect(nextParcId([])).toBe("P001");
    expect(nextParcId(["P001", "P009"])).toBe("P010");
  });
});
