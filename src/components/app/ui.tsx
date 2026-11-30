import { Link, useRouterState } from "@tanstack/react-router";
import { BarChart3, CalendarDays, CloudOff, List, Plus, RefreshCw, AlertTriangle } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useLancamentos } from "./data";
import { useComposer } from "./composer";
import type { Situacao } from "@/lib/finance";

export function Card({ title, right, children, className }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-3xl border border-border bg-card p-5 shadow-card", className)}>
      {(title || right) && (
        <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
          <h2 className="truncate text-sm font-medium text-muted-foreground">{title}</h2>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function Badge({ s }: { s: Situacao }) {
  return (
    <span className={cn("rounded-full px-3 py-1 text-xs font-semibold",
      s === "Superávit" && "bg-surplus-bg text-surplus",
      s === "Déficit" && "bg-deficit-bg text-deficit",
      s === "Neutro" && "bg-muted text-muted-foreground")}>{s}</span>
  );
}

export function SyncStatus() {
  const q = useLancamentos();
  const hora = q.dataUpdatedAt ? new Date(q.dataUpdatedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "";
  if (q.isFetching) return <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><RefreshCw className="size-3 animate-spin" />Sincronizando…</span>;
  if (q.isError && q.data) return <span className="inline-flex items-center gap-1.5 text-xs text-variable"><CloudOff className="size-3" />Offline · dados das {hora}</span>;
  if (q.data) return <span className="text-xs text-muted-foreground">Sincronizado às {hora}</span>;
  return null;
}

export function SyncButton() {
  const q = useLancamentos();
  return (
    <button type="button" aria-label="Atualizar dados da planilha" title="Atualizar" onClick={() => q.refetch()} disabled={q.isFetching}
      className="grid size-11 shrink-0 place-items-center rounded-full border border-border bg-card text-foreground transition hover:bg-accent disabled:opacity-60">
      <RefreshCw className={cn("size-4", q.isFetching && "animate-spin")} />
    </button>
  );
}

/** Renders loading / error / empty states, or children once there's data. */
export function DataGate({ children }: { children: ReactNode }) {
  const q = useLancamentos();
  const open = useComposer();
  if (!q.data && q.isError)
    return (
      <Card className="text-center">
        <AlertTriangle className="mx-auto mb-3 size-8 text-deficit-strong" />
        <p className="font-semibold">Não conseguimos ler a planilha</p>
        <p className="mt-1 text-sm text-muted-foreground">Verifique sua conexão e tente de novo.</p>
        <button onClick={() => q.refetch()} className="mt-4 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">Tentar de novo</button>
      </Card>
    );
  if (!q.data)
    return (
      <div className="space-y-4" aria-label="Carregando">
        {[140, 100, 120, 180].map((h, i) => <div key={i} className="animate-pulse rounded-3xl bg-card" style={{ height: h }} />)}
      </div>
    );
  if (q.data.length === 0)
    return (
      <Card className="text-center">
        <p className="font-semibold">Nenhum lançamento ainda</p>
        <p className="mt-1 text-sm text-muted-foreground">Registre seu primeiro ganho ou despesa para ver os números.</p>
        <button onClick={() => open()} className="mt-4 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">Novo Lançamento</button>
      </Card>
    );
  return <>{children}</>;
}

export function BottomNav() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const open = useComposer();
  const item = (to: "/" | "/geral" | "/extrato", label: string, Icon: typeof List) => {
    const active = path === to;
    return (
      <Link to={to} className={cn("flex flex-1 flex-col items-center gap-1 py-2 text-[11px] font-medium", active ? "text-foreground" : "text-muted-foreground")}>
        <Icon className={cn("size-5", active && "text-balance")} />{label}
      </Link>
    );
  };
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl">
      <div className="mx-auto flex max-w-[440px] items-center gap-1 px-3 py-1.5">
        {item("/", "Visão do Mês", CalendarDays)}
        {item("/geral", "Visão Geral", BarChart3)}
        {item("/extrato", "Extrato", List)}
        <button type="button" onClick={() => open()} className="flex flex-1 flex-col items-center gap-1 py-1 text-[11px] font-medium text-foreground">
          <span className="grid size-9 place-items-center rounded-full bg-primary text-primary-foreground shadow-glow"><Plus className="size-5" /></span>
          Lançar
        </button>
      </div>
    </nav>
  );
}

export function Money({ v, className }: { v: string; className?: string }) {
  return <span className={cn("tabular-nums tracking-tight", className)}>{v}</span>;
}
