import { useState } from "react";
import { Download, Share, SquarePlus, MoreVertical } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { usePwaInstall } from "@/hooks/use-pwa-install";

/** Discreet header button that installs the app, or explains how on iOS / other browsers. */
export function InstallButton() {
  const { mode, install } = usePwaInstall();
  const [guide, setGuide] = useState(false);
  if (mode === "installed" || mode === "unknown") return null;

  const onClick = async () => {
    if (mode === "native") await install();
    else setGuide(true);
  };

  const ios = mode === "ios";
  return (
    <>
      <button type="button" aria-label="Instalar aplicativo" title="Instalar aplicativo" onClick={onClick}
        className="grid size-11 shrink-0 place-items-center rounded-full border border-border bg-card text-foreground transition hover:bg-accent">
        <Download className="size-4" />
      </button>
      <Dialog open={guide} onOpenChange={setGuide}>
        <DialogContent className="max-w-[380px] rounded-3xl">
          <DialogHeader>
            <DialogTitle>Instalar o Finanças</DialogTitle>
            <DialogDescription>Tenha o app na tela inicial, abrindo em tela cheia como um aplicativo.</DialogDescription>
          </DialogHeader>
          <ol className="space-y-3 text-sm">
            <li className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-2xl bg-muted p-3">
              <span className="grid size-9 place-items-center rounded-full bg-card">{ios ? <Share className="size-4" /> : <MoreVertical className="size-4" />}</span>
              <span>{ios ? <>Toque em <b>Compartilhar</b> na barra do Safari.</> : <>Abra o <b>menu do navegador</b> (⋮ ou ⋯).</>}</span>
            </li>
            <li className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-2xl bg-muted p-3">
              <span className="grid size-9 place-items-center rounded-full bg-card"><SquarePlus className="size-4" /></span>
              <span>{ios ? <>Escolha <b>Adicionar à Tela de Início</b>.</> : <>Escolha <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</>}</span>
            </li>
          </ol>
        </DialogContent>
      </Dialog>
    </>
  );
}
