export type Tipo = "Ganho" | "Despesa Fixa" | "Despesa Variável";
export const TIPOS: Tipo[] = ["Ganho", "Despesa Fixa", "Despesa Variável"];

export type Lancamento = {
  id: string;
  data: string; // ISO yyyy-mm-dd
  mes: number; // 1-12
  ano: number;
  tipo: Tipo;
  categoria: string;
  descricao: string;
  valor: number;
  pagamento?: string; // coluna I, vazio quando não informado
  classificacao?: string; // coluna J: Essencial, Não Essencial ou Investimento
};

export const FORMAS_PAGAMENTO = ["Pix", "Cartão de Crédito", "Cartão de Débito", "Dinheiro", "Boleto", "Transferência"];

export const CLASSIFICACOES = ["Essencial", "Não Essencial", "Investimento"];

export type ClasseUso = { classe: string; valor: number; qtd: number; pct: number };

/** Despesas agrupadas por classificação (ordem fixa: Essencial, Não Essencial, Investimento). pct é sobre o total classificado. Ignora ganhos e sem classificação. */
export function porClassificacao(list: Lancamento[]) {
  const m = new Map<string, { valor: number; qtd: number }>(CLASSIFICACOES.map((c) => [c, { valor: 0, qtd: 0 }]));
  let total = 0, semValor = 0;
  for (const l of list) {
    if (l.tipo === "Ganho") continue;
    const c = l.classificacao?.trim();
    if (!c) { semValor += l.valor; continue; }
    const cur = m.get(c) ?? { valor: 0, qtd: 0 };
    cur.valor += l.valor; cur.qtd += 1; total += l.valor;
    m.set(c, cur);
  }
  const itens: ClasseUso[] = [...m.entries()].map(([classe, v]) => ({ classe, ...v, pct: total > 0 ? v.valor / total : 0 }));
  return { itens, total, semClassificacao: semValor };
}

export type FormaUso = { forma: string; valor: number; qtd: number; pct: number };

/** Despesas agrupadas por forma de pagamento, da mais usada (maior valor) para a menos. Ignora ganhos e lançamentos sem forma. */
export function porPagamento(list: Lancamento[]): FormaUso[] {
  const m = new Map<string, { valor: number; qtd: number }>();
  let total = 0;
  for (const l of list) {
    const f = l.pagamento?.trim();
    if (l.tipo === "Ganho" || !f) continue;
    const cur = m.get(f) ?? { valor: 0, qtd: 0 };
    cur.valor += l.valor; cur.qtd += 1; total += l.valor;
    m.set(f, cur);
  }
  return [...m.entries()].map(([forma, v]) => ({ forma, ...v, pct: total > 0 ? v.valor / total : 0 }))
    .sort((a, b) => b.valor - a.valor || b.qtd - a.qtd);
}

export const MES_ABREV = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
export const MES_NOME = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

export const CATEGORIAS_PADRAO: Record<Tipo, string[]> = {
  Ganho: ["Salário Principal", "Renda Extra", "Investimentos", "Outros Ganhos"],
  "Despesa Fixa": ["Aluguel & Condomínio", "Internet & Celular", "Plano de Saúde", "Energia & Água", "Educação", "Assinaturas"],
  "Despesa Variável": ["Supermercado & Alimentação", "Combustível & Transporte", "Lazer & Passeios", "Restaurantes", "Compras", "Saúde & Farmácia"],
};

const strip = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function parseTipo(raw: unknown): Tipo | null {
  const s = strip(String(raw ?? ""));
  if (s.startsWith("ganho") || s === "receita" || s === "entrada") return "Ganho";
  if (s.includes("fixa")) return "Despesa Fixa";
  if (s.includes("variavel")) return "Despesa Variável";
  return null;
}

export function parseValor(raw: unknown): number {
  if (typeof raw === "number") return Math.abs(raw);
  let s = String(raw ?? "").replace(/[R$\s\u00a0]/g, "").replace("-", "");
  if (!s) return 0;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? Math.abs(n) : 0;
}

export function parseMes(raw: unknown): number | null {
  if (typeof raw === "number" && raw >= 1 && raw <= 12) return raw;
  const s = strip(String(raw ?? ""));
  if (/^\d+$/.test(s)) { const n = Number(s); return n >= 1 && n <= 12 ? n : null; }
  const i = MES_ABREV.findIndex((m) => s.startsWith(strip(m)));
  return i >= 0 ? i + 1 : null;
}

export function parseData(raw: unknown): string | null {
  const s = String(raw ?? "").trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2]!.padStart(2, "0")}-${m[3]!.padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  return null;
}

export function parseRow(row: unknown[]): Lancamento | null {
  const [id, data, mes, ano, tipo, cat, desc, valor, pag, cls] = row;
  const t = parseTipo(tipo);
  const iso = parseData(data);
  const mm = parseMes(mes) ?? (iso ? Number(iso.slice(5, 7)) : null);
  const yy = Number(ano) || (iso ? Number(iso.slice(0, 4)) : 0);
  if (!t || !mm || !yy) return null;
  return {
    id: String(id ?? ""),
    data: iso ?? `${yy}-${String(mm).padStart(2, "0")}-01`,
    mes: mm,
    ano: yy,
    tipo: t,
    categoria: String(cat ?? "").trim() || "Sem categoria",
    descricao: String(desc ?? "").trim(),
    valor: parseValor(valor),
    pagamento: String(pag ?? "").trim(),
    classificacao: String(cls ?? "").trim(),
  };
}

export type Totais = { ganhos: number; fixas: number; variaveis: number; gastos: number; sobra: number };

export function totais(list: Lancamento[]): Totais {
  let ganhos = 0, fixas = 0, variaveis = 0;
  for (const l of list) {
    if (l.tipo === "Ganho") ganhos += l.valor;
    else if (l.tipo === "Despesa Fixa") fixas += l.valor;
    else variaveis += l.valor;
  }
  const gastos = fixas + variaveis;
  return { ganhos, fixas, variaveis, gastos, sobra: ganhos - gastos };
}

export type Situacao = "Superávit" | "Déficit" | "Neutro";
export const situacao = (sobra: number): Situacao =>
  Math.abs(sobra) < 0.005 ? "Neutro" : sobra > 0 ? "Superávit" : "Déficit";

export const pct = (part: number, total: number) => (total > 0 ? part / total : 0);

export const mesKey = (ano: number, mes: number) => ano * 12 + (mes - 1);
export const fromKey = (k: number) => ({ ano: Math.floor(k / 12), mes: (k % 12) + 1 });

export function doMes(list: Lancamento[], ano: number, mes: number) {
  return list.filter((l) => l.ano === ano && l.mes === mes);
}

export type Variacao = { abs: number; pct: number | null };
const variacao = (atual: number, anterior: number): Variacao => ({
  abs: atual - anterior,
  pct: anterior !== 0 ? (atual - anterior) / Math.abs(anterior) : null,
});

export function resumoMes(list: Lancamento[], ano: number, mes: number) {
  const t = totais(doMes(list, ano, mes));
  const prev = fromKey(mesKey(ano, mes) - 1);
  const prevList = doMes(list, prev.ano, prev.mes);
  const p = totais(prevList);
  return {
    ...t,
    pesoFixas: pct(t.fixas, t.ganhos),
    pesoVariaveis: pct(t.variaveis, t.ganhos),
    situacao: situacao(t.sobra),
    propFixas: pct(t.fixas, t.gastos),
    propVariaveis: pct(t.variaveis, t.gastos),
    anterior: prevList.length
      ? { ...prev, ganhos: variacao(t.ganhos, p.ganhos), gastos: variacao(t.gastos, p.gastos), sobra: variacao(t.sobra, p.sobra) }
      : null,
  };
}

export type MesSerie = Totais & { ano: number; mes: number; acumulado: number };

export function serieMensal(list: Lancamento[]): MesSerie[] {
  const keys = [...new Set(list.map((l) => mesKey(l.ano, l.mes)))].sort((a, b) => a - b);
  let acc = 0;
  return keys.map((k) => {
    const { ano, mes } = fromKey(k);
    const t = totais(doMes(list, ano, mes));
    acc += t.sobra;
    return { ...t, ano, mes, acumulado: acc };
  });
}

export function resumoGeral(list: Lancamento[]) {
  const t = totais(list);
  const serie = serieMensal(list);
  const ordenados = [...serie].sort((a, b) => b.sobra - a.sobra);
  let atual = 0, maior = 0, cur = 0;
  for (const m of serie) {
    if (m.sobra > 0) { cur++; maior = Math.max(maior, cur); } else cur = 0;
  }
  for (let i = serie.length - 1; i >= 0 && serie[i]!.sobra > 0; i--) atual++;
  return {
    ...t,
    saldo: t.sobra,
    propFixas: pct(t.fixas, t.gastos),
    propVariaveis: pct(t.variaveis, t.gastos),
    maiorTipo: t.fixas === t.variaveis ? null : t.fixas > t.variaveis ? ("fixas" as const) : ("variaveis" as const),
    serie,
    melhores: ordenados.slice(0, 3),
    piores: [...serie].sort((a, b) => a.sobra - b.sobra).slice(0, 3),
    sequenciaAtual: atual,
    maiorSequencia: maior,
    mesesPositivos: serie.filter((m) => m.sobra > 0).length,
  };
}

export function nextId(ids: string[]): string {
  let max = 0;
  for (const id of ids) {
    const m = /^L(\d+)$/i.exec(id.trim());
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `L${String(max + 1).padStart(3, "0")}`;
}

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const brl0 = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
export const fmt = (v: number) => brl.format(v).replace(/\u00a0/g, " ");
export const fmt0 = (v: number) => brl0.format(v).replace(/\u00a0/g, " ");
export const sinal = (v: number, f = fmt) => (v > 0 ? "+" : v < 0 ? "−" : "") + f(Math.abs(v));
export const fmtPct = (v: number) => `${Math.round(v * 100)}%`;
export const rotuloMes = (ano: number, mes: number) => `${MES_ABREV[mes - 1]}/${String(ano).slice(2)}`;

/** Soma meses a uma data ISO, mantendo o dia (ou o último dia do mês quando ele não existe, ex.: 31/01 + 1 = 28/02). */
export function somaMeses(iso: string, n: number): string {
  const y = Number(iso.slice(0, 4)), m = Number(iso.slice(5, 7)) - 1 + n, d = Number(iso.slice(8, 10));
  const ano = y + Math.floor(m / 12), mes = ((m % 12) + 12) % 12;
  const ultimo = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  return `${ano}-${String(mes + 1).padStart(2, "0")}-${String(Math.min(d, ultimo)).padStart(2, "0")}`;
}

/** Uma linha por parcela, mês a mês a partir da data da 1ª, com "(k/n)" na descrição. */
export function gerarParcelas(l: Omit<Lancamento, "id" | "mes" | "ano">, n: number): Omit<Lancamento, "id">[] {
  const base = l.descricao.trim() || l.categoria;
  return Array.from({ length: n }, (_, i) => {
    const data = somaMeses(l.data, i);
    return { ...l, data, mes: Number(data.slice(5, 7)), ano: Number(data.slice(0, 4)), descricao: `${base} (${i + 1}/${n})` };
  });
}

/** Próximo ID da aba Parcelamentos (P001, P002...). */
export function nextParcId(ids: string[]): string {
  let max = 0;
  for (const id of ids) { const m = /^P(\d+)$/i.exec(id.trim()); if (m) max = Math.max(max, Number(m[1])); }
  return `P${String(max + 1).padStart(3, "0")}`;
}
