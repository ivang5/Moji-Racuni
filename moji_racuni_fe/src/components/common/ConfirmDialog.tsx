import type { ComponentProps, ReactElement, ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Spinner } from "@/components/ui/spinner";

type ConfirmDialogProps = {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactElement;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  pending?: boolean;
  children?: ReactNode;
  form?: string;
  onConfirm?: () => void;
  finalFocus?: ComponentProps<typeof AlertDialogContent>["finalFocus"];
};

const ConfirmDialog = ({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  confirmLabel = "Potvrdi",
  cancelLabel = "Odustani",
  destructive = false,
  pending = false,
  children,
  form,
  onConfirm,
  finalFocus,
}: ConfirmDialogProps) => (
  <AlertDialog
    open={open}
    onOpenChange={(nextOpen, eventDetails) => {
      if (pending && !nextOpen) {
        eventDetails.cancel();
        return;
      }
      onOpenChange?.(nextOpen);
    }}
  >
    {trigger && <AlertDialogTrigger render={trigger} />}
    <AlertDialogContent finalFocus={finalFocus}>
      <AlertDialogHeader>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        {description && (
          <AlertDialogDescription>{description}</AlertDialogDescription>
        )}
      </AlertDialogHeader>
      {children}
      <AlertDialogFooter>
        <AlertDialogCancel disabled={pending}>{cancelLabel}</AlertDialogCancel>
        <AlertDialogAction
          type={form ? "submit" : "button"}
          form={form}
          variant={destructive ? "destructive" : "default"}
          disabled={pending}
          aria-busy={pending || undefined}
          onClick={onConfirm}
        >
          {pending && <Spinner data-icon="inline-start" aria-hidden="true" />}
          {confirmLabel}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);

export default ConfirmDialog;
