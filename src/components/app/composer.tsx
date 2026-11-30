import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { comoLancamento, gravarFila, isPendente, lerFila, novoPendente, semConexao, type NovoLancamento } from "@/lib/offline-queue";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { addLancamento, addParcelado, deleteLancamento, updateLancamento } from "@/lib/sheets.functions";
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
  const [parcelas, setParcelas] = useState(1);
  const qc = useQueryClient();
  const save = useServerFn(addLancamento);
  const update = useServerFn(updateLancamento);
  const remove = useServerFn(deleteLancamento);
  const saveParc = useServerFn(addParcelado);
  const [confirmar, setConfirmar] = useState(false);

  const existentes = qc.getQueryData<Lancamento[]>(LANC_KEY) ?? [];
  const cats = useMemo(() => {
    const s = new Set(CATEGORIAS_PADRAO[tipo]);
    for (const l of existentes) if (l.tipo === tipo) s.add(l.categoria);
    return [...s];
  }, [tipo, existentes]);

  // Fila offline: lançamentos feitos sem internet ficam no dispositivo e sobem quando a conexão volta.
  const enviando = useRef(false);
  const enviarFila = useCallback(async () => {
    if (enviando.current || !navigator.onLine) return;
    enviando.current = true;
    let enviados = 0;
    try {
      for (const p of lerFila()) {
        try {
          const novo = await save({ data: p.input });
          gravarFila(lerFila().filter((x) => x.tempId !== p.tempId));
          qc.setQueryData<Lancamento[]>(LANC_KEY, (old) => {
            const lista = old ?? [];
            return lista.some((l) => l.id === p.tempId) ? lista.map((l) => (l.id === p.tempId ? novo : l)) : [novo, ...lista];
          });
          enviados++;
        } catch (err) {
          if (semConexao(err, navigator.onLine)) break;
          console.error("Lançamento pendente recusado pela planilha", err);
          break;
        }
      }
    } finally { enviando.current = false; }
    if (enviados) toast.success(enviados === 1 ? "Lançamento pendente enviado à planilha" : `${enviados} lançamentos pendentes enviados à planilha`);
  }, [qc, save]);

  useEffect(() => {
    void enviarFila();
    const onOnline = () => void enviarFila();
    window.addEventListener("online", onOnline);
    const t = window.setInterval(() => { if (lerFila().length) void enviarFila(); }, 60_000);
    return () => { window.removeEventListener("online", onOnline); window.clearInterval(t); };
  }, [enviarFila]);

  const enfileirar = (input: NovoLancamento) => {
    const p = novoPendente(input);
    gravarFila([...lerFila(), p]);
    qc.setQueryData<Lancamento[]>(LANC_KEY, (old) => [comoLancamento(p), ...(old ?? [])]);
    toast("Sem conexão: lançamento guardado no aparelho", { description: "Ele será enviado à planilha assim que a internet voltar." });
    setOpen(false);
  };

  const m = useMutation({
    mutationFn: (input: NovoLancamento) =>
      editId ? update({ data: { ...input, id: editId } }) : save({ data: input }),
    onSuccess: (novo) => {
      qc.setQueryData<Lancamento[]>(LANC_KEY, (old) =>
        editId ? (old ?? []).map((l) => (l.id === novo.id ? novo : l)) : [novo, ...(old ?? [])]);
      toast.success(editId ? "Lançamento atualizado na planilha" : "Lançamento salvo na planilha", { description: `${novo.categoria} · ${fmt(novo.valor)}` });
      setOpen(false);
    },
    onError: (err, input) => {
      if (!editId && semConexao(err, navigator.onLine)) return enfileirar(input);
      toast.error("Não foi possível salvar", { description: "Confira sua conexão e tente de novo." });
    },
  });

  const mp = useMutation({
    mutationFn: (input: NovoLancamento & { tipo: "Despesa Fixa" | "Despesa Variável" }) => saveParc({ data: { ...input, parcelas, hoje: hoje() } }),
    onSuccess: (novos) => {
      qc.setQueryData<Lancamento[]>(LANC_KEY, (old) => [...[...novos].reverse(), ...(old ?? [])]);
      const ult = novos[novos.length - 1];
      toast.success(`${novos.length} parcelas lançadas na planilha`, { description: `${fmt(novos[0]?.valor ?? 0)} por mês${ult ? ` até ${ult.data.slice(5, 7)}/${ult.ano}` : ""}` });
      setOpen(false);
    },
    onError: (err) => {
      toast.error(semConexao(err, navigator.onLine) ? "Compras parceladas precisam de internet" : "Não foi possível salvar o parcelamento",
        { description: "Confira sua conexão e tente de novo." });
    },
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
    setConfirmar(false); setEditId(null); setTipo(t ?? "Despesa Variável"); setCents(0); setCategoria(""); setDescricao(""); setData(hoje()); setPagamento(""); setClassificacao(""); setParcelas(1); setOpen(true);
  };
  const editar = (l: Lancamento) => {
    if (isPendente(l)) { toast("Este lançamento ainda está aguardando conexão", { description: "Você poderá editá-lo depois que ele chegar à planilha." }); return; }
    setConfirmar(false); setEditId(l.id); setTipo(l.tipo); setCents(Math.round(l.valor * 100)); setCategoria(l.categoria);
    setDescricao(l.descricao); setData(l.data); setPagamento(l.pagamento ?? ""); setClassificacao(l.classificacao ?? ""); setOpen(true);
  };

  const valido = cents > 0 && categoria && data;
  const podeParcelar = !editId && tipo !== "Ganho";
  const nParc = podeParcelar ? parcelas : 1;
  const salvando = m.isPending || mp.isPending;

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
            onSubmit={(e) => { e.preventDefault(); if (!valido) return; const entrada = { data, tipo, categoria, descricao, valor: cents / 100, pagamento, classificacao: tipo === "Ganho" ? "" : classificacao }; if (nParc > 1 && entrada.tipo !== "Ganho") { if (!navigator.onLine) { toast.error("Compras parceladas precisam de internet", { description: "Conecte-se e tente de novo." }); return; } mp.mutate({ ...entrada, tipo: entrada.tipo }); return; } if (!editId && !navigator.onLine) enfileirar(entrada); else m.mutate(entrada); }}>
            <div role="radiogroup" aria-label="Tipo" className="grid grid-cols-3 gap-1 rounded-full bg-muted p-1">
              {TIPOS.map((t) => (
                <button key={t} type="button" role="radio" aria-checked={tipo === t} onClick={() => { setTipo(t); setCategoria(""); }}
                  className={cn("rounded-full py-2 text-xs font-semibold transition", tipo === t ? tipoCor[t] : "text-muted-foreground")}>
                  {t === "Ganho" ? "Ganho" : t === "Despesa Fixa" ? "Fixa" : "Variável"}
                </button>
              ))}
            </div>
            <label className="block text-center">
              <span className="text-xs text-muted-foreground">{nParc > 1 ? "Valor de cada parcela" : "Valor"}</span>
              <input aria-label="Valor" inputMode="numeric" autoFocus={!editId} value={fmt(cents / 100)}
                onChange={(e) => { const d = e.target.value.replace(/\D/g, "").slice(0, 11); setCents(Number(d || 0)); }}
                className={cn("mt-1 w-full bg-transparent text-center text-4xl font-semibold tabular-nums outline-hidden",
                  tipo === "Ganho" ? "text-income" : tipo === "Despesa Fixa" ? "text-fixed-strong" : "text-variable")} />
              {nParc > 1 && cents > 0 && <span className="mt-1 block text-xs text-muted-foreground tabular-nums">{nParc}x · total {fmt((cents * nParc) / 100)}</span>}
            </label>
            {podeParcelar && (
            <div>
              <p className="mb-2 text-xs text-muted-foreground">Condição</p>
              <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
                <div role="radiogroup" aria-label="À vista ou parcelado" className="flex rounded-full bg-muted p-1 text-xs">
                  <button type="button" role="radio" aria-checked={parcelas === 1} onClick={() => setParcelas(1)}
                    className={cn("rounded-full px-3 py-1.5 font-semibold", parcelas === 1 ? "bg-foreground text-background" : "text-muted-foreground")}>À vista</button>
                  <button type="button" role="radio" aria-checked={parcelas > 1} onClick={() => setParcelas((p) => (p > 1 ? p : 2))}
                    className={cn("rounded-full px-3 py-1.5 font-semibold", parcelas > 1 ? "bg-foreground text-background" : "text-muted-foreground")}>Parcelado</button>
                </div>
                {parcelas > 1 && (
                  <label className="flex min-w-0 items-center justify-end gap-2 text-sm">
                    <span className="text-xs text-muted-foreground">Nº de parcelas</span>
                    <input aria-label="Número de parcelas" type="number" inputMode="numeric" min={2} max={72} value={parcelas}
                      onChange={(e) => setParcelas(Math.min(72, Math.max(2, Number(e.target.value) || 2)))}
                      className="w-16 rounded-xl border border-border bg-background px-2 py-1.5 text-center text-sm tabular-nums outline-hidden focus:border-ring" />
                  </label>
                )}
              </div>
              {parcelas > 1 && <p className="mt-2 text-xs text-muted-foreground">A data abaixo é a da 1ª parcela. As demais entram mês a mês na planilha.</p>}
            </div>
            )}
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
              <label className="block"><span className="text-xs text-muted-foreground">{nParc > 1 ? "1ª parcela" : "Data"}</span>
                <input type="date" value={data} required onChange={(e) => setData(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border bg-background px-2 py-2.5 text-sm outline-hidden [color-scheme:dark]" /></label>
            </div>
            <button type="submit" disabled={!valido || salvando}
              className="w-full rounded-full bg-primary py-3.5 text-sm font-semibold text-primary-foreground transition disabled:opacity-40">
              {salvando ? "Salvando na planilha…" : editId ? "Salvar alterações" : nParc > 1 ? `Lançar ${nParc} parcelas` : "Salvar lançamento"}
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
