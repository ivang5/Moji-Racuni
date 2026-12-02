import type { RefObject } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import type { z } from "zod";
import FormTextareaField from "@/components/common/FormTextareaField";
import ResponsiveDialog from "@/components/common/ResponsiveDialog";
import SubmitButton from "@/components/common/SubmitButton";
import { Button } from "@/components/ui/button";
import { FieldError, FieldGroup } from "@/components/ui/field";
import useCreateReportMutation from "@/hooks/mutations/useCreateReportMutation";
import { applyApiErrors } from "@/lib/validation/applyApiErrors";
import {
  receiptReportSchema,
  REPORT_TEXT_MAX_LENGTH,
} from "@/lib/validation/schemas";

type ReceiptReportValues = z.infer<typeof receiptReportSchema>;

const FORM_ID = "prijava-nepravilnosti";

type ReceiptReportDialogProps = {
  receiptId: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSent: () => void;
  /** Dugme u dijalogu računa koje otvara prijavu (dobija fokus posle odustajanja). */
  finalFocus: RefObject<HTMLElement | null>;
};

const ReceiptReportDialog = ({
  receiptId,
  open,
  onOpenChange,
  onSent,
  finalFocus,
}: ReceiptReportDialogProps) => {
  const navigate = useNavigate();
  const { mutateAsync: createReport } = useCreateReportMutation();
  const form = useForm<ReceiptReportValues>({
    resolver: zodResolver(receiptReportSchema),
    defaultValues: { request: "" },
  });
  const { isSubmitting, errors } = form.formState;

  const handleOpenChange = (nextOpen: boolean) => {
    if (isSubmitting) {
      return;
    }
    if (!nextOpen) {
      form.reset();
    }
    onOpenChange(nextOpen);
  };

  const onSubmit = async ({ request }: ReceiptReportValues) => {
    try {
      await createReport({ receipt: receiptId, request });
    } catch (error) {
      applyApiErrors(form.setError, error, {
        fields: ["request"],
        fallback: "Prijava nije poslata, pokušajte ponovo.",
      });
      return;
    }
    form.reset();
    onSent();
    toast.success("Prijava je poslata.", {
      description: "Odgovor administratora videćete u svojim prijavama.",
      action: { label: "Moje prijave", onClick: () => navigate("/prijave") },
    });
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={handleOpenChange}
      finalFocus={finalFocus}
      title="Prijava nepravilnosti"
      description={`Račun #${receiptId}. Opišite šta na računu nije u redu (npr. pogrešna cena ili stavka koja nedostaje).`}
      footer={
        <>
          <Button
            variant="outline"
            disabled={isSubmitting}
            onClick={() => handleOpenChange(false)}
          >
            Odustani
          </Button>
          <SubmitButton form={FORM_ID} pending={isSubmitting}>
            Pošalji prijavu
          </SubmitButton>
        </>
      }
    >
      <form id={FORM_ID} noValidate onSubmit={form.handleSubmit(onSubmit)}>
        <FieldGroup>
          <FormTextareaField
            control={form.control}
            name="request"
            id="prijava-opis"
            label="Opis nepravilnosti"
            description={`Najmanje 10, najviše ${REPORT_TEXT_MAX_LENGTH} karaktera.`}
            maxLength={REPORT_TEXT_MAX_LENGTH}
            autoFocus
          />
          <FieldError errors={[errors.root?.serverError]} />
        </FieldGroup>
      </form>
    </ResponsiveDialog>
  );
};

export default ReceiptReportDialog;
