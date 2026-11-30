import { InstallButton } from "@/components/app/install-button";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo } from "react";
import { Badge, Card, DataGate, Money, SyncButton, SyncStatus } from "@/components/app/ui";
import { useLancamentos } from "@/components/app/data";
import { useEditLancamento } from "@/components/app/composer";
import { MES_NOME, doMes, fmt, fmtPct, fromKey, mesKey, resumoMes, sinal, type Lancamento, type Variacao } from "@/lib/finance";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>): { p?: string } =>
    typeof s["p"] === "string" && /^\d{4}-\d{2}$/.test(s["p"]) ? { p: s["p"] } : {},
  head: () => ({
    meta: [
      { title: "Visão do Mês · Gestão Financeira" },
      { name: "description", content: "Ganhos, despesas fixas, variáveis e sobra do mês, direto da sua planilha." },
      { property: "og:title", content: "Visão do Mês · Gestão Financeira" },
      { property: "og:description", content: "Ganhos, despesas e sobra do mês selecionado." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: VisaoMes,
});

function VisaoMes() {
  const { p } = Route.useSearch();
  const navigate = useNavigate({ from: "/" });
  const now = new Date();
  const ano = p ? Number(p.slice(0, 4)) : now.getFullYear();
  const mes = p ? Number(p.slice(5, 7)) : now.getMonth() + 1;
  const go = (d: number) => {
    const n = fromKey(mesKey(ano, mes) + d);
    navigate({ search: { p: `${n.ano}-${String(n.mes).padStart(2, "0")}` } });
  };
  const prevNome = MES_NOME[fromKey(mesKey(ano, mes) - 1).mes - 1];

  return (
    <div className="space-y-4">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 pt-2">
        <div className="min-w-0">
          <h1 className="truncate text-[28px] font-semibold tracking-tight">Visão do Mês</h1>
          <SyncStatus />
        </div>
        <div className="flex shrink-0 items-center gap-2"><InstallButton /><SyncButton /></div>
      </header>
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center rounded-full border border-border bg-card px-1.5 py-1.5">
        <button aria-label="Mês anterior" onClick={() => go(-1)} className="grid size-9 place-items-center rounded-full hover:bg-accent"><ChevronLeft className="size-5" /></button>
        <p className="text-center font-semibold">{MES_NOME[mes - 1]} {ano}</p>
        <button aria-label="Próximo mês" onClick={() => go(1)} className="grid size-9 place-items-center rounded-full hover:bg-accent"><ChevronRight className="size-5" /></button>
      </div>
      <DataGate><Conteudo ano={ano} mes={mes} prevNome={prevNome ?? ""} /></DataGate>
    </div>
  );
}

function Delta({ v, inverse, label }: { v: Variacao | undefined; inverse?: boolean; label: string }) {
  if (!v) return <p className="mt-2 text-xs text-muted-foreground">Sem mês anterior</p>;
  const good = inverse ? v.abs < 0 : v.abs > 0;
  return (
    <p className={cn("mt-2 text-xs tabular-nums", v.abs === 0 ? "text-muted-foreground" : good ? "text-income" : "text-deficit-strong")}>
      {sinal(v.abs)}{v.pct !== null ? ` (${v.pct > 0 ? "+" : ""}${Math.round(v.pct * 100)}%)` : ""} vs {label}
    </p>
  );
}

function Conteudo({ ano, mes, prevNome }: { ano: number; mes: number; prevNome: string }) {
  const editar = useEditLancamento();
  const { data = [] } = useLancamentos();
  const r = useMemo(() => resumoMes(data, ano, mes), [data, ano, mes]);
  const lista = useMemo(() => doMes(data, ano, mes).sort((a, b) => b.data.localeCompare(a.data)), [data, ano, mes]);
  const fixas = useMemo(() => agrupar(lista.filter((l) => l.tipo === "Despesa Fixa")), [lista]);
  const variaveis = lista.filter((l) => l.tipo === "Despesa Variável");
  const ganhos = lista.filter((l) => l.tipo === "Ganho");
  const abrev = prevNome.slice(0, 3);

  if (lista.length === 0)
    return (
      <Card className="text-center">
        <p className="font-semibold">Nada lançado em {MES_NOME[mes - 1]}</p>
        <p className="mt-1 text-sm text-muted-foreground">Use as setas para ver outro mês ou toque em Lançar.</p>
      </Card>
    );

  const sobraPct = Math.max(0, 1 - r.pesoFixas - r.pesoVariaveis);
  return (
    <>
      {r.anterior && (
        <p className={cn("-mt-1 px-2 text-sm tabular-nums", r.anterior.sobra.abs >= 0 ? "text-income" : "text-deficit-strong")}>
          {sinal(r.anterior.sobra.abs, (v) => fmt(v).replace(",00", ""))} vs {prevNome}
        </p>
      )}
      <Card title="Sobra do mês" right={<Badge s={r.situacao} />} className="bg-hero">
        <Money v={sinal(r.sobra)} className={cn("block text-4xl font-semibold", r.sobra >= 0 ? "text-balance-strong" : "text-deficit-strong")} />
        <p className="mt-2 text-xs text-muted-foreground">{r.sobra >= 0 ? "Você gastou menos do que ganhou." : "Você gastou mais do que ganhou."}</p>
      </Card>
      <div className="grid grid-cols-2 gap-3">
        <Card title="Ganhos" className="p-4"><Money v={fmt(r.ganhos)} className="text-lg font-semibold text-income" /><Delta v={r.anterior?.ganhos} label={abrev} /></Card>
        <Card title="Gastos totais" className="p-4"><Money v={fmt(r.gastos)} className="text-lg font-semibold" /><Delta v={r.anterior?.gastos} inverse label={abrev} /></Card>
      </div>
      <Card title="Peso na renda">
        {r.ganhos > 0 ? (
          <>
            <div className="flex h-3 gap-1">
              <div className="rounded-full bg-fixed" style={{ flexGrow: Math.max(r.pesoFixas, 0.001) }} />
              <div className="rounded-full bg-variable" style={{ flexGrow: Math.max(r.pesoVariaveis, 0.001) }} />
              {sobraPct > 0 && <div className="rounded-full bg-balance" style={{ flexGrow: sobraPct }} />}
            </div>
            <div className="mt-3 flex justify-between text-xs tabular-nums">
              <span className="text-fixed-strong">Fixas {fmtPct(r.pesoFixas)}</span>
              <span className="text-variable">Variáveis {fmtPct(r.pesoVariaveis)}</span>
              <span className="text-balance-strong">Sobra {fmtPct(sobraPct)}</span>
            </div>
          </>
        ) : <p className="text-sm text-muted-foreground">Sem ganhos neste mês para calcular o peso.</p>}
      </Card>
      <Card title="Fixas vs variáveis" right={r.gastos > 0 ? <span className="text-xs tabular-nums text-muted-foreground">{fmtPct(r.propFixas)} / {fmtPct(r.propVariaveis)}</span> : null}>
        <div className="grid grid-cols-2 gap-4">
          {([["Fixas", r.fixas, r.propFixas, "bg-fixed"], ["Variáveis", r.variaveis, r.propVariaveis, "bg-variable"]] as const).map(([n, v, p, c]) => (
            <div key={n} className="min-w-0">
              <p className="text-xs text-muted-foreground">{n}</p>
              <Money v={fmt(v)} className="text-base font-semibold" />
              <div className="mt-2 h-2 rounded-full bg-muted"><div className={cn("h-2 rounded-full", c)} style={{ width: `${p * 100}%` }} /></div>
            </div>
          ))}
        </div>
      </Card>
      <Card title="Despesas fixas" right={<span className="text-xs tabular-nums text-muted-foreground">{fmt(r.fixas)}</span>}>
        {fixas.length ? (
          <ul className="space-y-3">
            {fixas.map((g) => (
              <li key={g.categoria} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
                <span className="size-2.5 rounded-full bg-fixed" />
                <span className="min-w-0"><span className="block truncate text-sm">{g.categoria}</span>
                  <span className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">{g.itens.map((i) => (
                    <button key={i.id} type="button" onClick={() => editar(i)} aria-label={`Editar ${i.descricao || i.categoria}`}
                      className="underline decoration-dotted underline-offset-2">{i.descricao || fmt(i.valor)}</button>))}</span></span>
                <Money v={fmt(g.total)} className="text-sm" />
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted-foreground">Nenhuma despesa fixa neste mês.</p>}
      </Card>
      <Card title="Variáveis recentes" right={<span className="text-xs tabular-nums text-muted-foreground">{fmt(r.variaveis)}</span>}>
        <Lista itens={variaveis.slice(0, 6)} vazio="Nenhuma despesa variável neste mês." />
      </Card>
      <Card title="Ganhos do mês" right={<span className="text-xs tabular-nums text-income">{fmt(r.ganhos)}</span>}>
        <Lista itens={ganhos} vazio="Nenhum ganho neste mês." />
      </Card>
    </>
  );
}

function agrupar(list: Lancamento[]) {
  const m = new Map<string, { categoria: string; total: number; itens: Lancamento[] }>();
  for (const l of list) {
    const g = m.get(l.categoria) ?? { categoria: l.categoria, total: 0, itens: [] };
    g.total += l.valor; g.itens.push(l); m.set(l.categoria, g);
  }
  return [...m.values()].sort((a, b) => b.total - a.total);
}

export function Lista({ itens, vazio }: { itens: Lancamento[]; vazio: string }) {
  const editar = useEditLancamento();
  if (!itens.length) return <p className="text-sm text-muted-foreground">{vazio}</p>;
  return (
    <ul className="space-y-3">
      {itens.map((l) => (
        <li key={l.id + l.data}>
          <button type="button" onClick={() => editar(l)} aria-label={`Editar ${l.descricao || l.categoria}`}
            className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg text-left transition active:bg-accent">
          <span className="min-w-0"><span className="block truncate text-sm">{l.descricao || l.categoria}</span>
            <span className="block truncate text-xs text-muted-foreground">{l.categoria} · {l.data.slice(8, 10)}/{l.data.slice(5, 7)}</span></span>
          <Money v={(l.tipo === "Ganho" ? "+" : "−") + fmt(l.valor)} className={cn("text-sm", l.tipo === "Ganho" && "text-income")} />
          </button>
        </li>
      ))}
    </ul>
  );
}
