<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Google Sheets is the only datastore; read/append via server functions in src/lib/sheets.functions.ts through the connector gateway. Why: user wants the sheet as the base.
- All metrics are computed client-side from Lancamentos in src/lib/finance.ts (tested in src/test/finance.test.ts). Why: independent of per-year tabs, fast.
- Lancamentos cached 5 min in React Query and mirrored to localStorage for instant/offline load; new rows are appended to the cache instead of refetching. Why: Sheets quota (60 req/min).
- Keep the public spreadsheet identifier and sheet-specific cache keys in src/lib/sheets.config.ts. Why: switching sheets must not reuse data from the previous document.
- PWA is manifest-only (public/manifest.webmanifest + public/icons); no app-shell service worker. Why: offline already comes from the localStorage mirror and a SW risks stale previews.
- Install entry point is the discreet InstallButton in each page header (src/components/app/install-button.tsx). Why: user chose a discreet button over a banner.
- Offline launches queue in localStorage (src/lib/offline-queue.ts) and are flushed by ComposerProvider on the online event, on load and every 60s; pending rows are merged into Lancamentos with a "pendente-" id and cannot be edited. Why: user wants launches made without internet sent automatically later.
- Installment purchases write one summary row to the Parcelamentos tab (A:H, K:L; I, J, M, N are header ARRAYFORMULAs) plus one Lancamentos row per installment in its month, via saveParcelado. Why: year tabs keep summing Lancamentos with no formula changes (user chose "Option 1").
- Installment launches require internet (not queued offline). Why: they write many rows across two tabs at once.
- Annual Sheets planning is a separate section starting at row 40 in year tabs; preserve the original summaries, use sheet-local year references, and maintain calculation checks in scripts/annual-planning.ts and src/test/annual-planning.test.ts. Why: budgets must not break existing formulas or affect app data loading.
- Annual planning realized values use the transaction date cutoff, accepting ISO text and numeric Sheets dates; installment commitments come from the already generated Lancamentos rows and are informational, never added twice to expenses. Why: future scheduled entries are not yet realized, and the sheet has no confirmed-payment status.
