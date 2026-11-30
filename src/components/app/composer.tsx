import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { addLancamento, deleteLancamento, updateLancamento } from "@/lib/sheets.functions";
import { CATEGORIAS_PADRAO, CLASSIFICACOES, FORMAS_PAGAMENTO, TIPOS, fmt, type Lancamento, type Tipo } from "@/lib/finance";
import { cn } from "@/lib/utils";
import { LANC_KEY } from "./data";

const Ctx = createContext<(tipo?: Tipo) => void>(() => {});
const EditCtx = createContext<(l: Lancamento) => void>(() => {});
export const useComposer = () => useContext(Ctx);
/** Abre o formulário preenchido com um lançamento existente para editar. */
export const useEditLancamento = () => useContext(EditCtx);

const hoje = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const tipoCor: Record<Tipo, string> = {
  Ganho: "bg-income text-background",
  "Despesa Fixa": "bg-fixed text-background",
  "Despesa Variável": "bg-variable text-background",
};

export function ComposerProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [tipo, setTipo] = useState<Tipo>("Despesa Variável");
  const [cents, setCents] = useState(0);
  const [categoria, setCategoria] = useState("");
  const [descricao, setDescricao] = useState("");
  const [data, setData] = useState("");
  const [pagamento, setPagamento] = useState("");
  const [classificacao, setClassificacao] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const qc = useQueryClient();
  const save = useServerFn(addLancamento);
  const update = useServerFn(updateLancamento);
  const remove = useServerFn(deleteLancamento);
  const [confirmar, setConfirmar] = useState(false);

  const existentes = qc.getQueryData<Lancamento[]>(LANC_KEY) ?? [];
  const cats = useMemo(() => {
    const s = new Set(CATEGORIAS_PADRAO[tipo]);
    for (const l of existentes) if (l.tipo === tipo) s.add(l.categoria);
    return [...s];
  }, [tipo, existentes]);

  const m = useMutation({
    mutationFn: (input: { data: string; tipo: Tipo; categoria: string; descricao: string; valor: number; pagamento: string; classificacao: string }) =>
      editId ? update({ data: { ...input, id: editId } }) : save({ data: input }),
    onSuccess: (novo) => {
      qc.setQueryData<Lancamento[]>(LANC_KEY, (old) =>
        editId ? (old ?? []).map((l) => (l.id === novo.id ? novo : l)) : [novo, ...(old ?? [])]);
      toast.success(editId ? "Lançamento atualizado na planilha" : "Lançamento salvo na planilha", { description: `${novo.categoria} · ${fmt(novo.valor)}` });
      setOpen(false);
    },
    onError: () => toast.error("Não foi possível salvar", { description: "Confira sua conexão e tente de novo." }),
  });

  const del = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: ({ id }) => {
      qc.setQueryData<Lancamento[]>(LANC_KEY, (old) => (old ?? []).filter((l) => l.id !== id));
      toast.success("Lançamento excluído da planilha");
      setOpen(false);
    },
    onError: () => toast.error("Não foi possível excluir", { description: "Confira sua conexão e tente de novo." }),
  });

  const abrir = (t?: Tipo) => {
    setConfirmar(false); setEditId(null); setTipo(t ?? "Despesa Variável"); setCents(0); setCategoria(""); setDescricao(""); setData(hoje()); setPagamento(""); setClassificacao(""); setOpen(true);
  };
  const editar = (l: Lancamento) => {
    setConfirmar(false); setEditId(l.id); setTipo(l.tipo); setCents(Math.round(l.valor * 100)); setCategoria(l.categoria);
    setDescricao(l.descricao); setData(l.data); setPagamento(l.pagamento ?? ""); setClassificacao(l.classificacao ?? ""); setOpen(true);
  };

  const valido = cents > 0 && categoria && data;

  return (
    <Ctx.Provider value={abrir}>
    <EditCtx.Provider value={editar}>
      {children}
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className="mx-auto max-w-[440px] border-border bg-card">
          <DrawerHeader className="text-left">
            <DrawerTitle>{editId ? "Editar lançamento" : "Novo Lançamento"}</DrawerTitle>
            <DrawerDescription>{editId ? "A linha deste lançamento é atualizada na planilha." : "Vai direto para a aba Lancamentos da planilha."}</DrawerDescription>
          </DrawerHeader>
          <form className="max-h-[75vh] space-y-5 overflow-y-auto px-4 pb-6"
            onSubmit={(e) => { e.preventDefault(); if (valido) m.mutate({ data, tipo, categoria, descricao, valor: cents / 100, pagamento, classificacao: tipo === "Ganho" ? "" : classificacao }); }}>
            <div role="radiogroup" aria-label="Tipo" className="grid grid-cols-3 gap-1 rounded-full bg-muted p-1">
              {TIPOS.map((t) => (
                <button key={t} type="button" role="radio" aria-checked={tipo === t} onClick={() => { setTipo(t); setCategoria(""); }}
                  className={cn("rounded-full py-2 text-xs font-semibold transition", tipo === t ? tipoCor[t] : "text-muted-foreground")}>
                  {t === "Ganho" ? "Ganho" : t === "Despesa Fixa" ? "Fixa" : "Variável"}
                </button>
              ))}
            </div>
            <label className="block text-center">
              <span className="text-xs text-muted-foreground">Valor</span>
              <input aria-label="Valor" inputMode="numeric" autoFocus={!editId} value={fmt(cents / 100)}
                onChange={(e) => { const d = e.target.value.replace(/\D/g, "").slice(0, 11); setCents(Number(d || 0)); }}
                className={cn("mt-1 w-full bg-transparent text-center text-4xl font-semibold tabular-nums outline-hidden",
                  tipo === "Ganho" ? "text-income" : tipo === "Despesa Fixa" ? "text-fixed-strong" : "text-variable")} />
            </label>
            <div>
              <p className="mb-2 text-xs text-muted-foreground">Categoria</p>
              <div className="flex flex-wrap gap-2">
                {cats.map((c) => (
                  <button key={c} type="button" onClick={() => setCategoria(c)} aria-pressed={categoria === c}
                    className={cn("rounded-full border px-3 py-1.5 text-xs", categoria === c ? "border-foreground bg-foreground text-background" : "border-border text-foreground")}>{c}</button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs text-muted-foreground">Forma de pagamento</p>
              <div className="flex flex-wrap gap-2">
                {FORMAS_PAGAMENTO.map((f) => (
                  <button key={f} type="button" onClick={() => setPagamento(pagamento === f ? "" : f)} aria-pressed={pagamento === f}
                    className={cn("rounded-full border px-3 py-1.5 text-xs", pagamento === f ? "border-foreground bg-foreground text-background" : "border-border text-foreground")}>{f}</button>
                ))}
              </div>
            </div>
            {tipo !== "Ganho" && (
            <div>
              <p className="mb-2 text-xs text-muted-foreground">Classificação</p>
              <div className="flex flex-wrap gap-2">
                {CLASSIFICACOES.map((c) => (
                  <button key={c} type="button" onClick={() => setClassificacao(classificacao === c ? "" : c)} aria-pressed={classificacao === c}
                    className={cn("rounded-full border px-3 py-1.5 text-xs", classificacao === c ? "border-foreground bg-foreground text-background" : "border-border text-foreground")}>{c}</button>
                ))}
              </div>
            </div>
            )}
            <div className="grid grid-cols-[minmax(0,1fr)_9.5rem] items-end gap-3">
              <label className="block min-w-0"><span className="text-xs text-muted-foreground">Descrição</span>
                <input value={descricao} maxLength={140} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex.: Mercado da semana"
                  className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-hidden focus:border-ring" /></label>
              <label className="block"><span className="text-xs text-muted-foreground">Data</span>
                <input type="date" value={data} required onChange={(e) => setData(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-background px-2 py-2.5 text-sm outline-hidden [color-scheme:dark]" /></label>
            </div>
            <button type="submit" disabled={!valido || m.isPending}
              className="w-full rounded-full bg-primary py-3.5 text-sm font-semibold text-primary-foreground transition disabled:opacity-40">
              {m.isPending ? "Salvando na planilha…" : editId ? "Salvar alterações" : "Salvar lançamento"}
            </button>
            {editId && (confirmar ? (
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setConfirmar(false)} disabled={del.isPending}
                  className="rounded-full border border-border py-3 text-sm font-semibold">Cancelar</button>
                <button type="button" onClick={() => del.mutate(editId)} disabled={del.isPending}
                  className="rounded-full bg-destructive py-3 text-sm font-semibold text-destructive-foreground disabled:opacity-40">
                  {del.isPending ? "Excluindo…" : "Confirmar exclusão"}</button>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmar(true)} disabled={m.isPending}
                className="w-full rounded-full py-3 text-sm font-semibold text-destructive">Excluir lançamento</button>
            ))}
          </form>
        </DrawerContent>
      </Drawer>
    </EditCtx.Provider>
    </Ctx.Provider>
  );
}
