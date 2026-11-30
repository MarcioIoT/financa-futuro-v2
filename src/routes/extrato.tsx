import { InstallButton } from "@/components/app/install-button";
import { createFileRoute } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge, Card, DataGate, Money, SyncButton, SyncStatus } from "@/components/app/ui";
import { Button } from "@/components/ui/button";
import { useLancamentos } from "@/components/app/data";
import { useEditLancamento } from "@/components/app/composer";
import { CLASSIFICACOES, FORMAS_PAGAMENTO, MES_NOME, TIPOS, fmt, serieMensal, sinal, situacao, totais, type Tipo } from "@/lib/finance";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/extrato")({
  head: () => ({
    meta: [
      { title: "Extrato · Gestão Financeira" },
      { name: "description", content: "Todos os lançamentos da planilha com busca e filtros." },
      { property: "og:title", content: "Extrato · Gestão Financeira" },
      { property: "og:description", content: "Todos os lançamentos com busca e filtros." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Extrato,
});

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function Extrato() {
  return (
    <div className="space-y-4">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 pt-2">
        <div className="min-w-0"><h1 className="truncate text-[28px] font-semibold tracking-tight">Extrato</h1><SyncStatus /></div>
        <div className="flex shrink-0 items-center gap-2"><InstallButton /><SyncButton /></div>
      </header>
      <DataGate><Conteudo /></DataGate>
    </div>
  );
}

function Conteudo() {
  const editar = useEditLancamento();
  const { data = [] } = useLancamentos();
  const [q, setQ] = useState("");
  const [tipo, setTipo] = useState<Tipo | "Todos" | "Saldo">("Todos");
  const [cat, setCat] = useState("Todas");
  const [pag, setPag] = useState("Todas");
  const [cls, setCls] = useState("Todas");
  const saldos = useMemo(() => serieMensal(data).reverse(), [data]);
  const cats = useMemo(() => [...new Set(data.filter((l) => tipo === "Todos" || l.tipo === tipo).map((l) => l.categoria))].sort(), [data, tipo]);
  const filtrados = useMemo(() => {
    const t = norm(q.trim());
    return data
      .filter((l) => (tipo === "Todos" || l.tipo === tipo) && (cat === "Todas" || l.categoria === cat) && (pag === "Todas" || (pag === "Sem forma" ? !l.pagamento : l.pagamento === pag)) && (cls === "Todas" || (cls === "Sem classificação" ? l.tipo !== "Ganho" && !l.classificacao : l.classificacao === cls)) && (!t || norm(`${l.descricao} ${l.categoria}`).includes(t)))
      .sort((a, b) => b.data.localeCompare(a.data));
  }, [data, q, tipo, cat, pag, cls]);
  const grupos = useMemo(() => {
    const m = new Map<string, typeof filtrados>();
    for (const l of filtrados) { const k = `${l.ano}-${l.mes}`; m.set(k, [...(m.get(k) ?? []), l]); }
    return [...m.entries()];
  }, [filtrados]);
  const t = totais(filtrados);

  return (
    <>
      {tipo !== "Saldo" && <label className="flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2.5">
        <Search className="size-4 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar descrição ou categoria" aria-label="Buscar"
          className="min-w-0 flex-1 bg-transparent text-sm outline-hidden placeholder:text-muted-foreground" />
      </label>}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4">
        {(["Todos", ...TIPOS, "Saldo"] as const).map((k) => (
          <Button key={k} variant="ghost" size="sm" aria-pressed={tipo === k} onClick={() => { setTipo(k); setCat("Todas"); }}
            className={cn("shrink-0 rounded-full border px-3 py-1.5 text-xs", tipo === k ? "border-foreground bg-foreground text-background hover:bg-foreground hover:text-background" : "border-border")}>{k}</Button>
        ))}
      </div>
      {tipo === "Saldo" ? saldos.map((m) => (
        <Card key={`${m.ano}-${m.mes}`} title={`${MES_NOME[m.mes - 1]} ${m.ano}`} right={<Badge s={situacao(m.sobra)} />}>
          <dl className="space-y-2 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"><dt className="text-muted-foreground">Entradas</dt><dd><Money v={fmt(m.ganhos)} className="text-income" /></dd></div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"><dt className="text-muted-foreground">Saídas</dt><dd><Money v={fmt(m.gastos)} /></dd></div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-border pt-3"><dt className="font-semibold">Saldo</dt><dd><Money v={sinal(m.sobra)} className={cn("text-xl font-semibold", m.sobra > 0 ? "text-income" : m.sobra < 0 ? "text-deficit-strong" : "text-muted-foreground")} /></dd></div>
          </dl>
        </Card>
      )) : <>
      <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Categoria"
        className="w-full rounded-full border border-border bg-card px-4 py-2.5 text-sm outline-hidden">
        <option value="Todas">Todas as categorias</option>
        {cats.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
      <select value={pag} onChange={(e) => setPag(e.target.value)} aria-label="Forma de pagamento"
        className="w-full rounded-full border border-border bg-card px-4 py-2.5 text-sm outline-hidden">
        <option value="Todas">Todas as formas de pagamento</option>
        {[...new Set([...FORMAS_PAGAMENTO, ...data.map((l) => l.pagamento ?? "").filter(Boolean)])].map((f) => <option key={f} value={f}>{f}</option>)}
        <option value="Sem forma">Sem forma informada</option>
      </select>
      <select value={cls} onChange={(e) => setCls(e.target.value)} aria-label="Classificação"
        className="w-full rounded-full border border-border bg-card px-4 py-2.5 text-sm outline-hidden">
        <option value="Todas">Todas as classificações</option>
        {CLASSIFICACOES.map((c) => <option key={c} value={c}>{c}</option>)}
        <option value="Sem classificação">Sem classificação</option>
      </select>
      <p className="px-1 text-xs text-muted-foreground tabular-nums">
        {filtrados.length} lançamentos · <span className="text-income">+{fmt(t.ganhos)}</span> · −{fmt(t.gastos)}
      </p>
      {grupos.length === 0 && <Card className="text-center"><p className="font-semibold">Nenhum lançamento encontrado</p><p className="mt-1 text-sm text-muted-foreground">Ajuste a busca ou os filtros.</p></Card>}
      {grupos.map(([k, itens]) => {
        const [a, m] = k.split("-").map(Number);
        return (
          <Card key={k} title={`${MES_NOME[(m ?? 1) - 1]} ${a}`}>
            <ul className="space-y-3">
              {itens.map((l) => (
                <li key={l.id + l.data}>
                  <button type="button" onClick={() => editar(l)} aria-label={`Editar ${l.descricao || l.categoria}`}
                    className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-lg text-left transition active:bg-accent">
                  <span className={cn("size-2.5 rounded-full", l.tipo === "Ganho" ? "bg-income" : l.tipo === "Despesa Fixa" ? "bg-fixed" : "bg-variable")} />
                  <span className="min-w-0"><span className="block truncate text-sm">{l.descricao || l.categoria}</span>
                    <span className="block truncate text-xs text-muted-foreground">{l.data.slice(8, 10)}/{l.data.slice(5, 7)} · {l.categoria}{l.pagamento ? ` · ${l.pagamento}` : ""}{l.classificacao ? ` · ${l.classificacao}` : ""}</span></span>
                  <Money v={(l.tipo === "Ganho" ? "+" : "−") + fmt(l.valor)} className={cn("text-sm", l.tipo === "Ganho" && "text-income")} />
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        );
      })}
      </>}
    </>
  );
}
