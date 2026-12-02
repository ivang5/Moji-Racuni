import type { RefObject } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import FormTextareaField from "@/components/common/FormTextareaField";
import FormTextField from "@/components/common/FormTextField";
import ResponsiveDialog from "@/components/common/ResponsiveDialog";
import SubmitButton from "@/components/common/SubmitButton";
import { Button } from "@/components/ui/button";
import { FieldError, FieldGroup } from "@/components/ui/field";
import {
  useCreateCompanyTypeMutation,
  useUpdateCompanyTypeMutation,
} from "@/hooks/mutations/useCompanyTypeMutations";
import { applyApiErrors } from "@/lib/validation/applyApiErrors";
import {
  COMPANY_TYPE_DESCRIPTION_MAX_LENGTH,
  companyTypeSchema,
} from "@/lib/validation/schemas";
import type { CompanyType } from "@/types/api";

type CompanyTypeValues = z.infer<typeof companyTypeSchema>;

const FORM_ID = "tip-preduzeca";
const EMPTY: CompanyTypeValues = { name: "", description: "" };

type CompanyTypeFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  type: CompanyType | null;
  finalFocus: RefObject<HTMLElement | null>;
};

const CompanyTypeFormDialog = ({
  open,
  onOpenChange,
  type,
  finalFocus,
}: CompanyTypeFormDialogProps) => {
  const { mutateAsync: createType } = useCreateCompanyTypeMutation();
  const { mutateAsync: updateType } = useUpdateCompanyTypeMutation();
  const form = useForm<CompanyTypeValues>({
    resolver: zodResolver(companyTypeSchema),
    defaultValues: EMPTY,
    // Pri otvaranju forma dobija vrednosti tipa koji se menja (ili prazne vrednosti za nov tip)
    values: type ? { name: type.name, description: type.description } : EMPTY,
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

  const onSubmit = async (values: CompanyTypeValues) => {
    try {
      if (type) {
        await updateType({ id: type.id, input: values });
      } else {
        await createType(values);
      }
    } catch (error) {
      applyApiErrors(form.setError, error, {
        fields: ["name", "description"],
        fallback: type
          ? "Tip nije sačuvan, pokušajte ponovo."
          : "Tip nije dodat, pokušajte ponovo.",
      });
      return;
    }
    form.reset();
    onOpenChange(false);
    toast.success(type ? "Tip je sačuvan." : "Tip je dodat.");
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={handleOpenChange}
      finalFocus={finalFocus}
      title={type ? "Izmena tipa" : "Nov tip preduzeća"}
      description={
        type
          ? "Izmena važi za sva preduzeća kojima je tip dodeljen."
          : "Tip (npr. „Market” ili „Restoran”) zatim dodeljujete preduzećima u njihovim detaljima."
      }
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
            {type ? "Sačuvaj" : "Dodaj tip"}
          </SubmitButton>
        </>
      }
    >
      <form id={FORM_ID} noValidate onSubmit={form.handleSubmit(onSubmit)}>
        <FieldGroup>
          <FormTextField
            control={form.control}
            name="name"
            id="tip-naziv"
            label="Naziv"
            autoComplete="off"
            autoFocus
          />
          <FormTextareaField
            control={form.control}
            name="description"
            id="tip-opis"
            label="Opis (opciono)"
            placeholder="Kratak opis tipa..."
            maxLength={COMPANY_TYPE_DESCRIPTION_MAX_LENGTH}
            className="min-h-24"
          />
          <FieldError errors={[errors.root?.serverError]} />
        </FieldGroup>
      </form>
    </ResponsiveDialog>
  );
};

export default CompanyTypeFormDialog;
