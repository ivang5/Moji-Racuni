import { useRef, useState, type RefObject } from "react";
import { FlagIcon, Trash2Icon, TriangleAlertIcon } from "lucide-react";
import { toast } from "sonner";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import EmptyState from "@/components/common/EmptyState";
import { LoadingState } from "@/components/common/LoadingState";
import ResponsiveDialog from "@/components/common/ResponsiveDialog";
import ReceiptDetails from "@/components/receipts/ReceiptDetails";
import ReceiptReportDialog from "@/components/receipts/ReceiptReportDialog";
import { Button } from "@/components/ui/button";
import useDeleteReceiptMutation from "@/hooks/mutations/useDeleteReceiptMutation";
import useReceiptDetailQuery from "@/hooks/queries/useReceiptDetailQuery";
import useAuthUser from "@/hooks/useAuthUser";

type ReceiptDialogProps = {
  /** Ostaje postavljen i posle zatvaranja, da se sadržaj ne menja tokom animacije. */
  receiptId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  finalFocus?: RefObject<HTMLElement | null>;
};

const ReceiptDialog = ({
  receiptId,
  open,
  onOpenChange,
  finalFocus,
}: ReceiptDialogProps) => {
  const { isRegular } = useAuthUser();
  const [reportOpen, setReportOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const reportButtonRef = useRef<HTMLButtonElement>(null);
  const receiptQuery = useReceiptDetailQuery(open ? receiptId : null);
  const deleteMutation = useDeleteReceiptMutation();
  const receipt = receiptQuery.data;

  const handleOpenChange = (nextOpen: boolean) => {
    if (deleteMutation.isPending) {
      return;
    }
    onOpenChange(nextOpen);
  };

  const deleteReceipt = async () => {
    if (receiptId === null) {
      return;
    }
    try {
      await deleteMutation.mutateAsync(receiptId);
    } catch {
      toast.error("Račun nije obrisan, pokušajte ponovo.");
      return;
    }
    setDeleteOpen(false);
    onOpenChange(false);
    toast.success("Račun je obrisan.");
  };

  let content;
  if (receipt) {
    content = <ReceiptDetails receipt={receipt} />;
  } else if (receiptQuery.isError) {
    content = (
      <EmptyState
        icon={<TriangleAlertIcon />}
        title="Račun nije učitan"
        description="Račun možda više ne postoji ili veza nije uspela."
        action={
          <Button variant="outline" onClick={() => receiptQuery.refetch()}>
            Pokušaj ponovo
          </Button>
        }
        className="border-0"
      />
    );
  } else {
    content = <LoadingState label="Učitavanje računa..." />;
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={handleOpenChange}
      title={receiptId !== null ? `Račun #${receiptId}` : "Račun"}
      className="sm:max-w-2xl"
      finalFocus={finalFocus}
      footer={
        isRegular &&
        receipt && (
          <>
            <Button
              ref={reportButtonRef}
              variant="outline"
              onClick={() => setReportOpen(true)}
            >
              <FlagIcon data-icon="inline-start" />
              Prijavi nepravilnost
            </Button>
            <ConfirmDialog
              open={deleteOpen}
              onOpenChange={setDeleteOpen}
              trigger={
                <Button variant="destructive">
                  <Trash2Icon data-icon="inline-start" />
                  Obriši račun
                </Button>
              }
              title="Obrisati račun?"
              description="Račun, njegove stavke i prijave na njemu biće trajno obrisani, a statistika ponovo izračunata."
              confirmLabel="Obriši"
              destructive
              pending={deleteMutation.isPending}
              onConfirm={deleteReceipt}
            />
            <ReceiptReportDialog
              receiptId={receipt.id}
              open={reportOpen}
              onOpenChange={setReportOpen}
              finalFocus={reportButtonRef}
              onSent={() => {
                setReportOpen(false);
                onOpenChange(false);
              }}
            />
          </>
        )
      }
    >
      {content}
    </ResponsiveDialog>
  );
};

export default ReceiptDialog;
