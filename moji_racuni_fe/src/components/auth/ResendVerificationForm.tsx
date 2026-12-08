import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import FormTextField from "@/components/common/FormTextField";
import SubmitButton from "@/components/common/SubmitButton";
import { FieldError, FieldGroup } from "@/components/ui/field";
import useResendVerificationEmailMutation from "@/hooks/mutations/useResendVerificationEmailMutation";
import { applyApiErrors } from "@/lib/validation/applyApiErrors";
import { emailVerificationResendSchema } from "@/lib/validation/schemas";

type ResendValues = z.infer<typeof emailVerificationResendSchema>;

/** Nov link za potvrdu na adresu koju korisnik unese (kada je link istekao ili nije ispravan). */
const ResendVerificationForm = () => {
  const { mutateAsync: resend, isSuccess } =
    useResendVerificationEmailMutation();
  const form = useForm<ResendValues>({
    resolver: zodResolver(emailVerificationResendSchema),
    defaultValues: { email: "" },
  });
  const { isSubmitting, errors } = form.formState;

  const onSubmit = async (values: ResendValues) => {
    try {
      await resend(values);
    } catch (error) {
      applyApiErrors(form.setError, error, {
        fields: ["email"],
        fallback: "Link nije poslat, pokušajte ponovo.",
      });
    }
  };

  return (
    <form noValidate onSubmit={form.handleSubmit(onSubmit)}>
      <FieldGroup>
        <FormTextField
          control={form.control}
          name="email"
          id="nov-link-email"
          type="email"
          label="Email adresa naloga"
          autoComplete="email"
        />
        <FieldError errors={[errors.root?.serverError]} />
        <div className="flex flex-col items-start gap-2">
          <SubmitButton pending={isSubmitting}>Pošalji nov link</SubmitButton>
          {/* BE odgovara isto i kada nalog ne postoji, pa ni poruka ne tvrdi da je link poslat */}
          <p role="status" className="text-sm">
            {isSuccess
              ? "Ako nalog sa ovom adresom postoji i nije potvrđen, poslali smo nov link."
              : ""}
          </p>
        </div>
      </FieldGroup>
    </form>
  );
};

export default ResendVerificationForm;
