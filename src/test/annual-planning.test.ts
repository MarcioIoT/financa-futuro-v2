import { describe, expect, it } from "vitest";
import { budgetDifference, forecastSavings, realizedAmount } from "../../scripts/annual-planning";

describe("planejamento anual da planilha", () => {
  it("alimentação: orçamento de 1500 e gasto de 1100 deixam 400", () => {
    expect(budgetDifference(1500, 1100, true)).toBe(400);
  });
  it("estouro de 300 reduz a reserva planejada de 1000 para 700", () => {
    expect(forecastSavings(6000, 6000, 5000, 5300, 0)).toBe(700);
  });
  it("receita de 6200 diante de previsão de 6000 tem diferença positiva de 200", () => {
    expect(budgetDifference(6000, 6200, false)).toBe(200);
  });
  it("parcelas de 700 já contidas nos gastos de 4700 não são somadas novamente", () => {
    expect(forecastSavings(6000, 6000, 4700, 4700, 0)).toBe(1300);
  });
  it("parcela futura de 300 ocupa orçamento ainda não realizado", () => {
    expect(forecastSavings(6000, 0, 0, 0, 300)).toBe(5700);
  });
  it("realizado considera data ISO e numérica e exclui parcelas posteriores a hoje", () => {
    expect(
      realizedAmount(
        [
          { date: "2026-11-03", amount: 145.35 },
          { date: 46336, amount: 113.37 },
          { date: "2026-12-03", amount: 145.35 },
        ],
        "2026-11-30",
      ),
    ).toBeCloseTo(258.72, 2);
  });
});
