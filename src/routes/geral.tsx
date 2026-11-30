import { InstallButton } from "@/components/app/install-button";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Badge, Card, DataGate, Money, SyncButton, SyncStatus } from "@/components/app/ui";
import { useLancamentos } from "@/components/app/data";
import { fmt, fmt0, fmtPct, porClassificacao, porPagamento, resumoGeral, rotuloMes, sinal, situacao, type MesSerie } from "@/lib/finance";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/geral")({
  head: () => ({
    meta: [
      { title: "Visão Geral · Gestão Financeira" },
      { name: "description", content: "Saldo acumulado, totais históricos e evolução mensal das suas finanças." },
      { property: "og:title", content: "Visão Geral · Gestão Financeira" },
      { property: "og:description", content: "Evolução histórica consolidada das suas finanças." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: VisaoGeral,
});

function VisaoGeral() {
  return (
    <div className="space-y-4">
      <header className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 pt-2">
        <span className="grid size-12 place-items-center rounded-full bg-balance/15 text-sm font-bold text-balance-strong">GF</span>
        <div className="min-w-0"><h1 className="truncate text-[28px] font-semibold leading-tight tracking-tight">Visão Geral</h1><SyncStatus /></div>
        <div className="flex shrink-0 items-center gap-2"><InstallButton /><SyncButton /></div>
      </header>
      <DataGate><Conteudo /></DataGate>
    </div>
  );
}

const corClasse = (c: string) => (c === "Essencial" ? "bg-fixed" : c === "Investimento" ? "bg-income" : "bg-variable");

function Conteudo() {
  const { data = [] } = useLancamentos();
  const g = useMemo(() => resumoGeral(data), [data]);
  const [ver, setVer] = useState<"melhores" | "piores">("melhores");
  const ranking = ver === "melhores" ? g.melhores : g.piores;
  const n = g.serie.length;
  const formas = useMemo(() => porPagamento(data), [data]);
  const classes = useMemo(() => porClassificacao(data), [data]);

  return (
    <>
      <Card title="Saldo acumulado" right={<Badge s={situacao(g.saldo)} />} className="bg-hero">
        <Money v={fmt(g.saldo)} className={cn("block text-4xl font-semibold", g.saldo >= 0 ? "text-balance-strong" : "text-deficit-strong")} />
        <p className="mt-2 text-xs text-muted-foreground">{n} {n === 1 ? "mês registrado" : "meses registrados"} · {g.mesesPositivos} com sobra</p>
      </Card>
      <div className="grid grid-cols-2 gap-3">
        <Card title="Total ganho" className="p-4"><Money v={fmt(g.ganhos)} className="text-lg font-semibold text-income" />
          <p className="mt-2 text-xs text-muted-foreground">média {fmt0(n ? g.ganhos / n : 0)}/mês</p></Card>
        <Card title="Total gasto" className="p-4"><Money v={fmt(g.gastos)} className="text-lg font-semibold" />
          <p className="mt-2 text-xs text-muted-foreground">{fmtPct(g.ganhos ? g.gastos / g.ganhos : 0)} do que ganhou</p></Card>
      </div>
      <Card title="Fixas vs. Variáveis">
        <p className="text-3xl font-semibold tabular-nums">{fmtPct(g.propFixas)} / {fmtPct(g.propVariaveis)}</p>
        <div className="mt-3 flex h-3 gap-1">
          <div className="rounded-full bg-fixed" style={{ flexGrow: Math.max(g.propFixas, 0.001) }} />
          <div className="rounded-full bg-variable" style={{ flexGrow: Math.max(g.propVariaveis, 0.001) }} />
        </div>
        <div className="mt-3 flex justify-between text-sm tabular-nums">
          <span><span className="block text-xs text-muted-foreground">Fixas</span><span className="text-fixed-strong">{fmt0(g.fixas)}</span></span>
          <span className="text-right"><span className="block text-xs text-muted-foreground">Variáveis</span><span className="text-variable">{fmt0(g.variaveis)}</span></span>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          {g.maiorTipo === null ? "Fixas e variáveis estão empatadas." : g.maiorTipo === "fixas" ? `As fixas pesam mais: ${fmt0(g.fixas - g.variaveis)} acima das variáveis.` : `As variáveis pesam mais: ${fmt0(g.variaveis - g.fixas)} acima das fixas.`}
        </p>
      </Card>
      <Card title="Essencial vs. Não essencial">
        {classes.total === 0 ? (
          <p className="text-sm text-muted-foreground">Marque suas despesas como Essencial, Não Essencial ou Investimento para ver esta divisão.</p>
        ) : <>
          <div className="flex h-3 gap-1">
            {classes.itens.filter((c) => c.valor > 0).map((c) => (
              <div key={c.classe} className={cn("rounded-full", corClasse(c.classe))} style={{ flexGrow: c.pct }} />
            ))}
          </div>
          <ul className="mt-4 space-y-2">
            {classes.itens.map((c) => (
              <li key={c.classe} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-sm tabular-nums">
                <span className="inline-flex min-w-0 items-center gap-2"><span className={cn("size-2 shrink-0 rounded-sm", corClasse(c.classe))} /><span className="truncate">{c.classe}</span></span>
                <span>{fmt0(c.valor)} · {fmtPct(c.pct)}</span>
              </li>
            ))}
          </ul>
          {(() => { const ne = classes.itens.find((c) => c.classe === "Não Essencial"); return ne && ne.valor > 0
            ? <p className="mt-3 text-xs text-muted-foreground">Cortando metade do não essencial, você economizaria {fmt0(ne.valor / 2)} no período.</p> : null; })()}
          {classes.semClassificacao > 0 && <p className="mt-1 text-xs text-muted-foreground">{fmt0(classes.semClassificacao)} em despesas ainda sem classificação.</p>}
        </>}
      </Card>
      <Card title="Forma de pagamento mais usada">
        {formas.length === 0 ? (
          <p className="text-sm text-muted-foreground">Informe a forma de pagamento nas despesas para ver qual você mais usa.</p>
        ) : <>
          <p className="text-2xl font-semibold">{formas[0]!.forma}</p>
          <p className="mt-1 text-xs text-muted-foreground tabular-nums">{fmt0(formas[0]!.valor)} · {fmtPct(formas[0]!.pct)} dos gastos · {formas[0]!.qtd} {formas[0]!.qtd === 1 ? "lançamento" : "lançamentos"}</p>
          <ul className="mt-4 space-y-3">
            {formas.map((f) => (
              <li key={f.forma}>
                <div className="flex justify-between gap-3 text-sm tabular-nums"><span className="min-w-0 truncate">{f.forma}</span><span className="shrink-0">{fmt0(f.valor)} · {fmtPct(f.pct)}</span></div>
                <div className="mt-1 h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-balance" style={{ width: `${Math.max(f.pct * 100, 2)}%` }} /></div>
              </li>
            ))}
          </ul>
        </>}
      </Card>
      <Card title="Evolução mensal">
        <Grafico serie={g.serie.slice(-12)} />
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-sm bg-income" />Sobra do mês</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3 bg-balance" />Saldo acumulado</span>
        </div>
        <Tendencia serie={g.serie} />
      </Card>
      <Card title={ver === "melhores" ? "Melhores meses" : "Piores meses"}
        right={<div className="flex rounded-full bg-muted p-0.5 text-xs">
          {(["melhores", "piores"] as const).map((k) => (
            <button key={k} onClick={() => setVer(k)} className={cn("rounded-full px-2.5 py-1 capitalize", ver === k ? "bg-card text-foreground" : "text-muted-foreground")}>{k}</button>
          ))}</div>}>
        <ol className="space-y-3">
          {ranking.map((m, i) => (
            <li key={m.ano * 12 + m.mes} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
              <span className={cn("grid size-7 place-items-center rounded-full text-xs font-semibold", i === 0 ? "bg-foreground text-background" : "border border-border")}>{i + 1}</span>
              <span>{rotuloMes(m.ano, m.mes)}</span>
              <Money v={sinal(m.sobra, fmt0)} className={cn("font-medium", m.sobra >= 0 ? "text-income" : "text-deficit-strong")} />
            </li>
          ))}
        </ol>
      </Card>
      <Card title="Sequência de superávits">
        <div className="grid grid-cols-3 gap-2 text-center">
          {([["Atual", g.sequenciaAtual], ["Recorde", g.maiorSequencia], ["Positivos", g.mesesPositivos]] as const).map(([k, v]) => (
            <div key={k} className="rounded-2xl bg-muted py-3"><p className="text-2xl font-semibold tabular-nums">{v}</p><p className="text-xs text-muted-foreground">{k}</p></div>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          {g.sequenciaAtual > 0 ? `Você está há ${g.sequenciaAtual} ${g.sequenciaAtual === 1 ? "mês" : "meses"} seguidos fechando no positivo.` : "O último mês fechou sem sobra — o próximo pode reiniciar a sequência."}
        </p>
      </Card>
    </>
  );
}

function Tendencia({ serie }: { serie: MesSerie[] }) {
  const ult = serie.slice(-3);
  if (ult.length < 2) return null;
  const media = ult.reduce((s, m) => s + m.sobra, 0) / ult.length;
  return <p className="mt-2 text-xs text-muted-foreground">Média dos últimos {ult.length} meses: <span className={media >= 0 ? "text-income" : "text-deficit-strong"}>{sinal(media, fmt0)}</span>/mês — patrimônio {media >= 0 ? "crescendo" : "encolhendo"}.</p>;
}

function Grafico({ serie }: { serie: MesSerie[] }) {
  const W = 300, H = 150, pad = 18;
  if (!serie.length) return null;
  const vals = serie.flatMap((m) => [m.sobra, m.acumulado, 0]);
  const max = Math.max(...vals), min = Math.min(...vals);
  const y = (v: number) => pad + ((max - v) / (max - min || 1)) * (H - pad * 2);
  const step = W / serie.length, bw = Math.min(18, step * 0.55);
  const pts = serie.map((m, i) => `${i * step + step / 2},${y(m.acumulado)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H + 16}`} className="w-full" role="img" aria-label="Gráfico de evolução mensal">
      <line x1="0" x2={W} y1={y(0)} y2={y(0)} className="stroke-border" strokeDasharray="3 3" />
      {serie.map((m, i) => {
        const x = i * step + step / 2 - bw / 2, y0 = y(0), y1 = y(m.sobra);
        return (
          <g key={i}>
            <rect x={x} y={Math.min(y0, y1)} width={bw} height={Math.max(2, Math.abs(y1 - y0))} rx={4} className={m.sobra >= 0 ? "fill-income/70" : "fill-deficit-strong/70"} />
            <text x={i * step + step / 2} y={H + 12} textAnchor="middle" className="fill-muted-foreground text-[9px]">{rotuloMes(m.ano, m.mes).slice(0, 3)}</text>
          </g>
        );
      })}
      <polyline points={pts} fill="none" className="stroke-balance" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
      {serie.map((m, i) => <circle key={i} cx={i * step + step / 2} cy={y(m.acumulado)} r={3} className="fill-balance" />)}
    </svg>
  );
}
