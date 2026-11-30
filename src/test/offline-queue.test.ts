import { describe, expect, it } from "vitest";
import { comoLancamento, isPendente, lerFila, gravarFila, mesclarPendentes, novoPendente, semConexao } from "@/lib/offline-queue";

const input = { data: "2026-11-30", tipo: "Despesa Variável" as const, categoria: "Mercado", descricao: "", valor: 50, pagamento: "", classificacao: "" };

function mem() { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; }

describe("fila offline", () => {
  it("guarda e lê os lançamentos pendentes no dispositivo", () => {
    const s = mem(); const p = novoPendente(input);
    gravarFila([p], s);
    expect(lerFila(s)).toEqual([p]);
    gravarFila([], s);
    expect(lerFila(s)).toEqual([]);
  });
  it("mostra o pendente no app com mês e ano da data", () => {
    const l = comoLancamento(novoPendente(input));
    expect(isPendente(l)).toBe(true);
    expect([l.mes, l.ano]).toEqual([11, 2026]);
  });
  it("junta pendentes com os da planilha", () => {
    const p = novoPendente(input);
    const r = mesclarPendentes([{ ...comoLancamento(p), id: "7" }], [p]);
    expect(r.map((l) => l.id)).toEqual([p.tempId, "7"]);
  });
  it("só enfileira quando o erro é falta de conexão", () => {
    expect(semConexao(new Error("x"), false)).toBe(true);
    expect(semConexao(new TypeError("Failed to fetch"), true)).toBe(true);
    expect(semConexao(new Error("Aba não encontrada"), true)).toBe(false);
  });
});
