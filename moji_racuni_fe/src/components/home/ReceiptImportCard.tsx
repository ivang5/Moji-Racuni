import { useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlertIcon, ScanQrCodeIcon } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import InfoHint from "@/components/common/InfoHint";
import SubmitButton from "@/components/common/SubmitButton";
import QrScannerDialog from "@/components/home/QrScannerDialog";
import ReceiptDialog from "@/components/receipts/ReceiptDialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import useImportReceiptMutation from "@/hooks/mutations/useImportReceiptMutation";
import { SERVER_ERROR } from "@/lib/validation/applyApiErrors";
import { receiptImportSchema } from "@/lib/validation/schemas";
import {
  getReceiptImportErrorMessage,
  isReceiptLinkError,
} from "@/utils/receiptImportErrors";

type ReceiptImportValues = z.infer<typeof receiptImportSchema>;

const INPUT_ID = "racun-link";
const ERROR_ID = `${INPUT_ID}-greska`;

const ReceiptImportCard = () => {
  const mutation = useImportReceiptMutation();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dialogReceiptId, setDialogReceiptId] = useState<number | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const form = useForm<ReceiptImportValues>({
    resolver: zodResolver(receiptImportSchema),
    defaultValues: { url: "" },
  });
  const { isSubmitting } = form.formState;
  const serverError = form.formState.errors.root?.serverError;

  const showReceipt = (receiptId: number) => {
    // Kada fokus napusti obaveštenja, sonner ga vraća na element sa kog je u njih ušao, pa bi ga
    // oduzeo dijalogu koji se upravo otvorio. Zato se fokus prvo vraća na polje, pa se otvara dijalog.
    inputRef.current?.focus();
    setDialogReceiptId(receiptId);
    setDialogOpen(true);
  };

  const onSubmit = async ({ url }: ReceiptImportValues) => {
    let receiptId: number;
    try {
      receiptId = (await mutation.mutateAsync(url)).id;
    } catch (error) {
      const message = getReceiptImportErrorMessage(error);
      if (isReceiptLinkError(error)) {
        form.setError(
          "url",
          { type: "server", message },
          { shouldFocus: true },
        );
      } else {
        form.setError(SERVER_ERROR, { type: "server", message });
      }
      return;
    }

    form.reset();
    toast.success("Račun je uspešno dodat.", {
      action: {
        label: "Pogledaj račun",
        onClick: () => showReceipt(receiptId),
      },
    });
  };

  // Link sa QR koda ide istim tokom kao nalepljen: polje, provera šeme i slanje
  const importScannedLink = (link: string) => {
    setScannerOpen(false);
    form.clearErrors();
    form.setValue("url", link);
    void form.handleSubmit(onSubmit)();
  };

  return (
    <Card className="ring-primary/25">
      <CardHeader className="grid-cols-[auto_1fr] gap-x-4">
        <div
          aria-hidden="true"
          className="row-span-2 flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary"
        >
          <ScanQrCodeIcon className="size-5" />
        </div>
        <CardTitle className="flex items-center gap-1 text-lg">
          <h2>Dodajte račun</h2>
          <InfoHint label="Kako se dodaje račun">
            <ul className="list-disc space-y-2 pl-4">
              <li>
                Za dodavanje novog računa skenirajte QR kod sa fiskalnog računa
                ili unesite link koji dobijete njegovim skeniranjem.
              </li>
              <li>
                Skeniranje traži dozvolu za kameru i radi samo preko sigurne
                (https://) veze.
              </li>
              <li>
                Ukoliko unesete validan link, a dobijete grešku, izdavalac
                računa verovatno još uvek nije uneo račun u sistem.
              </li>
            </ul>
          </InfoHint>
        </CardTitle>
        <CardDescription>
          Skenirajte QR kod sa fiskalnog računa ili nalepite link sa njega.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          noValidate
          onSubmit={(event) => form.handleSubmit(onSubmit)(event)}
          className="flex max-w-3xl flex-col gap-4"
        >
          <Controller
            name="url"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={INPUT_ID}>
                  Link fiskalnog računa
                </FieldLabel>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <Input
                    {...field}
                    ref={(element) => {
                      field.ref(element);
                      inputRef.current = element;
                    }}
                    onChange={(event) => {
                      field.onChange(event);
                      // Greška servera se odnosi na prethodno poslat link
                      if (serverError) {
                        form.clearErrors(SERVER_ERROR);
                      }
                    }}
                    id={INPUT_ID}
                    type="url"
                    inputMode="url"
                    placeholder="https://suf.purs.gov.rs/v/?vl=..."
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    enterKeyHint="send"
                    readOnly={isSubmitting}
                    aria-invalid={fieldState.invalid}
                    aria-describedby={fieldState.invalid ? ERROR_ID : undefined}
                  />
                  <SubmitButton pending={isSubmitting} className="sm:w-36">
                    Dodaj račun
                  </SubmitButton>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isSubmitting}
                    onClick={() => setScannerOpen(true)}
                  >
                    <ScanQrCodeIcon data-icon="inline-start" />
                    Skeniraj QR kod
                  </Button>
                </div>
                {fieldState.invalid && (
                  <FieldError id={ERROR_ID} errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
          {serverError && (
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertTitle>Račun nije dodat</AlertTitle>
              <AlertDescription>{serverError.message}</AlertDescription>
            </Alert>
          )}
        </form>
      </CardContent>
      <QrScannerDialog
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        onScan={importScannedLink}
        finalFocus={inputRef}
      />
      <ReceiptDialog
        receiptId={dialogReceiptId}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        finalFocus={inputRef}
      />
    </Card>
  );
};

export default ReceiptImportCard;
