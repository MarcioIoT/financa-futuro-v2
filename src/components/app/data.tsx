import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { getLancamentos } from "@/lib/sheets.functions";
import type { Lancamento } from "@/lib/finance";
import { LANC_KEY, LANC_STORE as STORE } from "@/lib/sheets.config";
import { lerFila, mesclarPendentes } from "@/lib/offline-queue";

export { LANC_KEY } from "@/lib/sheets.config";

export function useLancamentos() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: LANC_KEY,
    queryFn: async () => mesclarPendentes(await getLancamentos(), lerFila()),
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: 1,
  });

  // Instant load + offline fallback from the last successful sync.
  useEffect(() => {
    if (qc.getQueryData(LANC_KEY)) return;
    try {
      const raw = localStorage.getItem(STORE);
      if (!raw) return;
      const saved = JSON.parse(raw) as { at: number; data: Lancamento[] };
      if (!qc.getQueryData(LANC_KEY)) qc.setQueryData(LANC_KEY, saved.data, { updatedAt: saved.at });
    } catch { /* ignore */ }
  }, [qc]);

  useEffect(() => {
    if (q.data && q.isSuccess && !q.isError) {
      try { localStorage.setItem(STORE, JSON.stringify({ at: q.dataUpdatedAt, data: q.data })); } catch { /* ignore */ }
    }
  }, [q.data, q.dataUpdatedAt, q.isSuccess, q.isError]);

  return q;
}
