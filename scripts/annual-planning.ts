/** Sheets-only annual budget specification. No runtime imports or credentials. */
export const START_ROW = 40;
export const labels = [
  "(+) RECEITAS TOTAL",
  "Salário PJ",
  "Salário CLT",
  "Bônus",
  "Outros Ganhos",
  "Salário Principal",
  "Freelance & Consultoria",
  "Rendimentos & Investimentos",
  "Outras receitas não listadas",
  "(-) DESPESAS FIXAS",
  "Moradia",
  "Internet & Celular",
  "Energia & Água",
  "Plano de Saúde",
  "Educação & Cursos",
  "Transporte",
  "Assinaturas & Serviços",
  "Aluguel & Condomínio",
  "Outras fixas não listadas",
  "(-) DESPESAS VARIÁVEIS",
  "Supermercado & Alimentação",
  "Restaurantes & Delivery",
  "Uber",
  "Lazer & Passeios",
  "Farmácia & Saúde",
  "Compras & Vestuário",
  "Combustível & Transporte",
  "Outras variáveis não listadas",
  "(=) TOTAL GASTOS",
  "(=) SOBRA / RESERVA POTENCIAL",
  "Parcelas (incluídas nos gastos)",
  "Orçamento livre de parcelas",
  "Projeção de sobra",
  "Projeção acumulada no ano",
];
/** Positive differences always mean favorable: revenue actual-plan, expense plan-actual. */
export function budgetDifference(planned: number, actual: number, expense: boolean) {
  return expense ? planned - actual : actual - planned;
}
/** Installments are already expenses; only the still-future portion is used for projection. */
export function forecastSavings(
  plannedIncome: number,
  actualIncome: number,
  plannedExpenses: number,
  actualExpenses: number,
  futureInstallments: number,
) {
  return (
    Math.max(plannedIncome, actualIncome) -
    Math.max(plannedExpenses, actualExpenses + futureInstallments)
  );
}
export function normalizeSheetDate(value: string | number) {
  if (typeof value === "number")
    return new Date(Date.UTC(1899, 11, 30) + value * 86400000).toISOString().slice(0, 10);
  return value.slice(0, 10);
}
/** Matching the formula's cutoff: due-date based, NOT confirmed payment status. */
export function realizedAmount(rows: { date: string | number; amount: number }[], today: string) {
  return rows.reduce(
    (total, row) => total + (normalizeSheetDate(row.date) <= today ? row.amount : 0),
    0,
  );
}
