import { lazy, Suspense, type RefObject } from "react";
import { XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";

// Skener (kamera, dekoder u Web Worker-u i WASM) se učitava tek pri prvom otvaranju
const QrScanner = lazy(() => import("@/components/home/QrScanner"));

type QrScannerDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onScan: (link: string) => void;
  /** Element koji dobija fokus posle zatvaranja (polje za link). */
  finalFocus: RefObject<HTMLElement | null>;
};

/**
 * Skeniranje QR koda računa: na telefonu preko celog ekrana (tamna pozadina, bez povlačenja koje
 * bi zatvorilo skener dok se nišani), na desktopu centriran dijalog.
 */
const QrScannerDialog = ({
  open,
  onOpenChange,
  onScan,
  finalFocus,
}: QrScannerDialogProps) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent
      showCloseButton={false}
      finalFocus={finalFocus}
      className="flex max-w-none flex-col gap-0 overflow-hidden p-0 max-md:inset-0 max-md:h-dvh max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-none max-md:bg-black max-md:text-white max-md:ring-0 sm:max-w-none md:max-w-xl"
    >
      <div className="flex items-start gap-3 p-4 md:p-6 md:pb-4">
        <div className="flex flex-1 flex-col gap-2">
          <DialogTitle className="text-lg">Skeniranje QR koda</DialogTitle>
          <DialogDescription className="max-md:text-white/80">
            Usmerite kameru na QR kod sa računa.
          </DialogDescription>
        </div>
        <DialogClose
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              className="-mt-1 -mr-1 max-md:text-white max-md:hover:bg-white/15 max-md:hover:text-white"
            />
          }
        >
          <XIcon />
          <span className="sr-only">Zatvori</span>
        </DialogClose>
      </div>
      <Suspense
        fallback={
          <div className="flex flex-1 items-center justify-center bg-black md:aspect-[4/3] md:flex-none">
            <Spinner className="size-5 text-white" />
          </div>
        }
      >
        <QrScanner active={open} onScan={onScan} />
      </Suspense>
    </DialogContent>
  </Dialog>
);

export default QrScannerDialog;
