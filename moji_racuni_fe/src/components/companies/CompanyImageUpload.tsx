import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { ImageUpIcon } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import SubmitButton from "@/components/common/SubmitButton";
import CompanyAvatar from "@/components/companies/CompanyAvatar";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import useChangeCompanyImageMutation from "@/hooks/mutations/useChangeCompanyImageMutation";
import { applyApiErrors } from "@/lib/validation/applyApiErrors";
import {
  COMPANY_IMAGE_TYPES,
  companyImageSchema,
} from "@/lib/validation/schemas";
import type { CompanyDetail } from "@/types/api";

type CompanyImageValues = z.infer<typeof companyImageSchema>;

const HINT_ID = "logo-opis";
const ERROR_ID = "logo-greska";

const CompanyImageUpload = ({ company }: { company: CompanyDetail }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const chooseButtonRef = useRef<HTMLButtonElement>(null);
  // Adresa pregleda (blob:) se oslobađa kada se zameni i kada komponenta nestane
  const previewRef = useRef<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const { mutateAsync: changeImage } = useChangeCompanyImageMutation();
  const form = useForm<CompanyImageValues>({
    resolver: zodResolver(companyImageSchema),
  });
  const { isSubmitting, errors } = form.formState;

  useEffect(
    () => () => {
      if (previewRef.current) {
        URL.revokeObjectURL(previewRef.current);
      }
    },
    [],
  );

  const replacePreview = (url: string | null) => {
    if (previewRef.current) {
      URL.revokeObjectURL(previewRef.current);
    }
    previewRef.current = url;
    setPreview(url);
  };

  const clear = () => {
    form.reset();
    replacePreview(null);
    chooseButtonRef.current?.focus();
  };

  const onFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Isti fajl mora moći ponovo da se izabere (npr. posle greške)
    event.target.value = "";
    if (!file) {
      return;
    }
    form.clearErrors();
    form.setValue("image", file);
    const valid = await form.trigger("image");
    replacePreview(valid ? URL.createObjectURL(file) : null);
  };

  const onSubmit = async ({ image }: CompanyImageValues) => {
    try {
      await changeImage({ tin: company.tin, image });
    } catch (error) {
      applyApiErrors(form.setError, error, {
        fields: ["image"],
        fieldMap: { img: "image" },
        fallback: "Logo nije sačuvan, pokušajte ponovo.",
      });
      return;
    }
    clear();
    toast.success("Logo preduzeća je sačuvan.");
  };

  const describedBy = [HINT_ID, errors.image && ERROR_ID]
    .filter(Boolean)
    .join(" ");

  return (
    <form
      noValidate
      // handleSubmit se poziva tek pri slanju (onSubmit koristi ref-ove: fokus i adresa pregleda)
      onSubmit={(event) => form.handleSubmit(onSubmit)(event)}
      aria-label="Logo preduzeća"
      className="flex items-start gap-4"
    >
      <CompanyAvatar image={preview ?? company.image} size="xl" />
      <div className="flex min-w-0 flex-col gap-2">
        <div className="text-sm">
          <p className="font-medium">Logo preduzeća</p>
          <p id={HINT_ID} className="text-muted-foreground">
            {preview
              ? "Pregled novog logoa. Sačuvajte ga ili odustanite."
              : "JPG, PNG ili WEBP, najviše 2 MB."}
          </p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={COMPANY_IMAGE_TYPES.join(",")}
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only"
          onChange={onFileChange}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            ref={chooseButtonRef}
            type="button"
            variant="outline"
            size="sm"
            disabled={isSubmitting}
            // Fokus se vraća na ovo dugme posle čuvanja, dok je slanje formalno još u toku
            focusableWhenDisabled
            aria-describedby={describedBy}
            onClick={() => inputRef.current?.click()}
          >
            <ImageUpIcon data-icon="inline-start" />
            {preview
              ? "Izaberi drugu sliku"
              : company.image
                ? "Promeni logo"
                : "Dodaj logo"}
          </Button>
          {preview && (
            <>
              <SubmitButton size="sm" pending={isSubmitting}>
                Sačuvaj logo
              </SubmitButton>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isSubmitting}
                onClick={clear}
              >
                Odustani
              </Button>
            </>
          )}
        </div>
        <FieldError id={ERROR_ID} errors={[errors.image]} />
        <FieldError errors={[errors.root?.serverError]} />
      </div>
    </form>
  );
};

export default CompanyImageUpload;
