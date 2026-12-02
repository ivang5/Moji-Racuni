import { useEffect, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Trash2Icon, TriangleAlertIcon } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import EmptyState from "@/components/common/EmptyState";
import FormTextareaField from "@/components/common/FormTextareaField";
import { LoadingState } from "@/components/common/LoadingState";
import ResponsiveDialog from "@/components/common/ResponsiveDialog";
import SubmitButton from "@/components/common/SubmitButton";
import ReportDetails from "@/components/reports/ReportDetails";
import { Button } from "@/components/ui/button";
import { FieldError, FieldGroup } from "@/components/ui/field";
import useDeleteReportMutation from "@/hooks/mutations/useDeleteReportMutation";
import useRespondToReportMutation from "@/hooks/mutations/useRespondToReportMutation";
import useSetReportSeenMutation from "@/hooks/mutations/useSetReportSeenMutation";
import useReportByIdQuery from "@/hooks/queries/useReportByIdQuery";
import useAuthUser from "@/hooks/useAuthUser";
import { applyApiErrors } from "@/lib/validation/applyApiErrors";
import {
  REPORT_TEXT_MAX_LENGTH,
  reportResponseSchema,
} from "@/lib/validation/schemas";

type ReportResponseValues = z.infer<typeof reportResponseSchema>;

const RESPONSE_FORM_ID = "odgovor-na-prijavu";

type ReportDialogProps = {
  /** Ostaje postavljen i posle zatvaranja, da se sadržaj ne menja tokom animacije. */
  reportId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const ReportDialog = ({ reportId, open, onOpenChange }: ReportDialogProps) => {
  const { isAdmin, isRegular } = useAuthUser();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const reportQuery = useReportByIdQuery(open ? reportId : null);
  const { mutate: setReportSeen } = useSetReportSeenMutation();
  const { mutateAsync: respondToReport } = useRespondToReportMutation();
  const deleteMutation = useDeleteReportMutation();
  const form = useForm<ReportResponseValues>({
    resolver: zodResolver(reportResponseSchema),
    defaultValues: { response: "" },
  });
  const { isSubmitting, errors } = form.formState;
  // Prijava koja je u ovom otvaranju već označena kao viđena (i kada StrictMode ponovi efekat)
  const seenMarkedId = useRef<number | null>(null);
  const report = reportQuery.data;

  useEffect(() => {
    if (!open) {
      seenMarkedId.current = null;
      return;
    }
    if (
      !isRegular ||
      !report ||
      !report.closed ||
      report.seen ||
      seenMarkedId.current === report.id
    ) {
      return;
    }
    seenMarkedId.current = report.id;
    setReportSeen(report.id);
  }, [open, isRegular, report, setReportSeen]);

  const busy = isSubmitting || deleteMutation.isPending;
  const canRespond = isAdmin && report !== undefined && !report.response;
  const canDelete =
    report !== undefined && (isAdmin || (isRegular && !report.response));

  const handleOpenChange = (nextOpen: boolean) => {
    if (busy) {
      return;
    }
    if (!nextOpen) {
      form.reset();
    }
    onOpenChange(nextOpen);
  };

  const close = () => {
    form.reset();
    onOpenChange(false);
  };

  const onRespond = async ({ response }: ReportResponseValues) => {
    if (!report) {
      return;
    }
    try {
      // Odgovor zatvara prijavu; "viđeno" postavlja server
      await respondToReport({
        id: report.id,
        input: { response, closed: true },
      });
    } catch (error) {
      applyApiErrors(form.setError, error, {
        fields: ["response"],
        fallback: "Odgovor nije poslat, pokušajte ponovo.",
      });
      return;
    }
    close();
    toast.success("Odgovor je poslat, a prijava zatvorena.");
  };

  const deleteReport = async () => {
    if (!report) {
      return;
    }
    try {
      await deleteMutation.mutateAsync(report.id);
    } catch {
      toast.error("Prijava nije obrisana, pokušajte ponovo.");
      return;
    }
    setDeleteOpen(false);
    close();
    toast.success("Prijava je obrisana.");
  };

  let content;
  if (report) {
    content = (
      <div className="flex flex-col gap-6">
        <ReportDetails report={report} />
        {canRespond && (
          <form
            id={RESPONSE_FORM_ID}
            noValidate
            onSubmit={form.handleSubmit(onRespond)}
            className="border-t pt-5"
          >
            <FieldGroup>
              <FormTextareaField
                control={form.control}
                name="response"
                id="odgovor-tekst"
                label="Odgovor"
                description={`Slanjem odgovora prijava se zatvara. Najmanje 10, najviše ${REPORT_TEXT_MAX_LENGTH} karaktera.`}
                maxLength={REPORT_TEXT_MAX_LENGTH}
                disabled={deleteMutation.isPending}
              />
              <FieldError errors={[errors.root?.serverError]} />
            </FieldGroup>
          </form>
        )}
      </div>
    );
  } else if (reportQuery.isError) {
    content = (
      <EmptyState
        icon={<TriangleAlertIcon />}
        title="Prijava nije učitana"
        description="Prijava možda više ne postoji ili veza nije uspela."
        action={
          <Button variant="outline" onClick={() => reportQuery.refetch()}>
            Pokušaj ponovo
          </Button>
        }
        className="border-0"
      />
    );
  } else {
    content = <LoadingState label="Učitavanje prijave..." />;
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={handleOpenChange}
      title={reportId !== null ? `Prijava #${reportId}` : "Prijava"}
      className="sm:max-w-2xl"
      footer={
        (canDelete || canRespond) && (
          <>
            {canDelete && (
              <ConfirmDialog
                open={deleteOpen}
                onOpenChange={setDeleteOpen}
                trigger={
                  <Button
                    variant={canRespond ? "outline" : "destructive"}
                    disabled={isSubmitting}
                    className={
                      canRespond
                        ? "text-destructive hover:text-destructive sm:mr-auto"
                        : undefined
                    }
                  >
                    <Trash2Icon data-icon="inline-start" />
                    Obriši prijavu
                  </Button>
                }
                title="Obrisati prijavu?"
                description="Prijava će biti trajno obrisana."
                confirmLabel="Obriši"
                destructive
                pending={deleteMutation.isPending}
                onConfirm={deleteReport}
              />
            )}
            {canRespond && (
              <SubmitButton
                form={RESPONSE_FORM_ID}
                pending={isSubmitting}
                disabled={deleteMutation.isPending}
              >
                Pošalji odgovor
              </SubmitButton>
            )}
          </>
        )
      }
    >
      {content}
    </ResponsiveDialog>
  );
};

export default ReportDialog;
