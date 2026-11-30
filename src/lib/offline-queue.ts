import type { Lancamento, Tipo } from "./finance";

export type NovoLancamento = { data: string; tipo: Tipo; categoria: string; descricao: string; valor: number; pagamento: string; classificacao: string };
export type Pendente = { tempId: string; input: NovoLancamento };

export const QUEUE_STORE = "gf:fila-offline:v1";
export const PENDENTE_PREFIX = "pendente-";

export function lerFila(storage: Pick<Storage, "getItem"> = localStorage): Pendente[] {
  try {
    const raw = storage.getItem(QUEUE_STORE);
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}

export function gravarFila(fila: Pendente[], storage: Pick<Storage, "setItem" | "removeItem"> = localStorage) {
  try { if (fila.length) storage.setItem(QUEUE_STORE, JSON.stringify(fila)); else storage.removeItem(QUEUE_STORE); } catch { /* ignore */ }
}

export function novoPendente(input: NovoLancamento): Pendente {
  return { tempId: `${PENDENTE_PREFIX}${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, input };
}

/** Linha provisória mostrada no app enquanto o lançamento não chega à planilha. */
export function comoLancamento(p: Pendente): Lancamento {
  const { input } = p;
  return { ...input, id: p.tempId, mes: Number(input.data.slice(5, 7)), ano: Number(input.data.slice(0, 4)) };
}

export const isPendente = (l: Pick<Lancamento, "id">) => l.id.startsWith(PENDENTE_PREFIX);

/** Junta os dados da planilha com os pendentes, sem duplicar. */
export function mesclarPendentes(planilha: Lancamento[], fila: Pendente[]): Lancamento[] {
  const ids = new Set(planilha.map((l) => l.id));
  return [...fila.filter((p) => !ids.has(p.tempId)).map(comoLancamento), ...planilha];
}

/** Erro de rede (sem conexão), não erro de validação da planilha. */
export function semConexao(err: unknown, online: boolean): boolean {
  if (!online) return true;
  return err instanceof TypeError || /failed to fetch|network|load failed/i.test(String((err as Error)?.message ?? err));
}
