import { useRef, useState, type MouseEvent } from "react";
import {
  PencilIcon,
  PlusIcon,
  TagsIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from "lucide-react";
import { toast } from "sonner";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import EmptyState from "@/components/common/EmptyState";
import { LoadingState } from "@/components/common/LoadingState";
import ResponsiveDialog from "@/components/common/ResponsiveDialog";
import CompanyTypeFormDialog from "@/components/companies/CompanyTypeFormDialog";
import { Button } from "@/components/ui/button";
import { useDeleteCompanyTypeMutation } from "@/hooks/mutations/useCompanyTypeMutations";
import type { CompanyType } from "@/types/api";

type CompanyTypesManagerDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  types: CompanyType[] | undefined;
  isError: boolean;
  onRetry: () => void;
};

const CompanyTypesManagerDialog = ({
  open,
  onOpenChange,
  types,
  isError,
  onRetry,
}: CompanyTypesManagerDialogProps) => {
  const [formOpen, setFormOpen] = useState(false);
  const [formTypeId, setFormTypeId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CompanyType | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const formOpenerRef = useRef<HTMLElement | null>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const deletedRef = useRef(false);
  const deleteMutation = useDeleteCompanyTypeMutation();
  const formType = types?.find((type) => type.id === formTypeId) ?? null;

  const openForm = (
    event: MouseEvent<HTMLButtonElement>,
    typeId: number | null,
  ) => {
    formOpenerRef.current = event.currentTarget;
    setFormTypeId(typeId);
    setFormOpen(true);
  };

  const openDelete = (type: CompanyType) => {
    deletedRef.current = false;
    setDeleteTarget(type);
    setDeleteOpen(true);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (deleteMutation.isPending) {
      return;
    }
    onOpenChange(nextOpen);
  };

  const deleteType = async () => {
    if (!deleteTarget) {
      return;
    }
    try {
      await deleteMutation.mutateAsync(deleteTarget.id);
    } catch {
      toast.error("Tip nije obrisan, pokušajte ponovo.");
      return;
    }
    deletedRef.current = true;
    setDeleteOpen(false);
    toast.success("Tip je obrisan.");
  };

  let content;
  if (types && types.length > 0) {
    content = (
      <ul className="divide-y rounded-lg border">
        {types.map((type) => (
          <li key={type.id} className="flex items-start gap-3 p-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium wrap-break-word">{type.name}</p>
              {type.description && (
                <p className="text-sm wrap-break-word whitespace-pre-line text-muted-foreground">
                  {type.description}
                </p>
              )}
            </div>
            <div className="flex shrink-0 gap-1">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Izmeni tip ${type.name}`}
                onClick={(event) => openForm(event, type.id)}
              >
                <PencilIcon />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Obriši tip ${type.name}`}
                className="text-destructive hover:text-destructive"
                onClick={() => openDelete(type)}
              >
                <Trash2Icon />
              </Button>
            </div>
          </li>
        ))}
      </ul>
    );
  } else if (types) {
    content = (
      <EmptyState
        icon={<TagsIcon />}
        title="Još nemate nijedan tip"
        description="Tipom (npr. „Market” ili „Restoran”) grupišete preduzeća za pretragu i statistiku."
        className="border-0"
      />
    );
  } else if (isError) {
    content = (
      <EmptyState
        icon={<TriangleAlertIcon />}
        title="Tipovi nisu učitani"
        description="Proverite vezu i pokušajte ponovo."
        action={
          <Button variant="outline" onClick={onRetry}>
            Pokušaj ponovo
          </Button>
        }
        className="border-0"
      />
    );
  } else {
    content = <LoadingState label="Učitavanje tipova..." />;
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Tipovi preduzeća"
      description="Tipovi su lični: vidite ih i dodeljujete samo vi."
      footer={
        <Button ref={addButtonRef} onClick={(event) => openForm(event, null)}>
          <PlusIcon data-icon="inline-start" />
          Dodaj tip
        </Button>
      }
    >
      {content}
      <CompanyTypeFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        type={formType}
        finalFocus={formOpenerRef}
      />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Obrisati tip „${deleteTarget?.name ?? ""}”?`}
        description="Tip će biti uklonjen sa svih preduzeća kojima je dodeljen. Preduzeća i računi se ne brišu."
        confirmLabel="Obriši"
        destructive
        pending={deleteMutation.isPending}
        onConfirm={deleteType}
        finalFocus={() => (deletedRef.current ? addButtonRef.current : true)}
      />
    </ResponsiveDialog>
  );
};

export default CompanyTypesManagerDialog;
