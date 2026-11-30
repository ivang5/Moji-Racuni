import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { ApiError } from "@/api/errors";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { applyApiErrors } from "@/lib/validation/applyApiErrors";
import { registrationSchema } from "@/lib/validation/schemas";

// Primer forme (React Hook Form + zod + shadcn Field) sa odgovorom "servera" po izboru.

type RegistrationFormValues = z.infer<typeof registrationSchema>;

type ServerResponse = "success" | "fieldErrors" | "throttled" | "serverError";

const SERVER_RESPONSES = [
  { value: "success", label: "Uspeh" },
  { value: "fieldErrors", label: "Zauzeto ime i email (400)" },
  { value: "throttled", label: "Previše pokušaja (429)" },
  { value: "serverError", label: "Greška servera (500)" },
] satisfies { value: ServerResponse; label: string }[];

const fakeRegister = async (response: ServerResponse) => {
  await new Promise((resolve) => setTimeout(resolve, 600));
  if (response === "fieldErrors") {
    throw new ApiError("Podaci nisu ispravni.", {
      code: "VALIDATION_ERROR",
      status: 400,
      detail: "Podaci nisu ispravni.",
      fieldErrors: {
        username: ["Korisnik sa ovim korisničkim imenom već postoji."],
        email: ["Korisnik sa ovim email-om već postoji."],
      },
    });
  }
  if (response === "throttled") {
    throw new ApiError("Throttled.", { code: "THROTTLED", status: 429 });
  }
  if (response === "serverError") {
    throw new ApiError("Server error.", { code: "SERVER_ERROR", status: 500 });
  }
};

const FormExample = () => {
  const [serverResponse, setServerResponse] =
    useState<ServerResponse>("success");
  const form = useForm<RegistrationFormValues>({
    resolver: zodResolver(registrationSchema),
    defaultValues: {
      email: "",
      username: "",
      password: "",
      passwordRepeat: "",
    },
  });
  const { isSubmitting, errors } = form.formState;

  const onSubmit = async (values: RegistrationFormValues) => {
    try {
      await fakeRegister(serverResponse);
    } catch (error) {
      applyApiErrors(form.setError, error, {
        fields: ["email", "username", "password"],
        messages: {
          THROTTLED: "Previše pokušaja registracije, pokušajte ponovo kasnije.",
        },
        fallback:
          "Izvinjavamo se, došlo je do greške, pokušajte ponovo za par minuta...",
      });
      return;
    }
    toast.success(`Nalog "${values.username}" je kreiran.`);
    form.reset();
  };

  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,28rem)_1fr]">
      <form noValidate onSubmit={form.handleSubmit(onSubmit)}>
        <FieldGroup>
          <Controller
            name="email"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="ui-form-email">Email</FieldLabel>
                <Input
                  {...field}
                  id="ui-form-email"
                  type="email"
                  autoComplete="email"
                  aria-invalid={fieldState.invalid}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
          <Controller
            name="username"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="ui-form-username">
                  Korisničko ime
                </FieldLabel>
                <Input
                  {...field}
                  id="ui-form-username"
                  autoComplete="username"
                  aria-invalid={fieldState.invalid}
                />
                <FieldDescription>
                  Bar 3 karaktera, od toga bar jedno slovo.
                </FieldDescription>
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
          <Controller
            name="password"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="ui-form-password">Lozinka</FieldLabel>
                <Input
                  {...field}
                  id="ui-form-password"
                  type="password"
                  autoComplete="new-password"
                  aria-invalid={fieldState.invalid}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
          <Controller
            name="passwordRepeat"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="ui-form-password-repeat">
                  Ponovite lozinku
                </FieldLabel>
                <Input
                  {...field}
                  id="ui-form-password-repeat"
                  type="password"
                  autoComplete="new-password"
                  aria-invalid={fieldState.invalid}
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
          <FieldError errors={[errors.root?.serverError]} />
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting && (
              <Spinner data-icon="inline-start" aria-hidden="true" />
            )}
            Registracija
          </Button>
        </FieldGroup>
      </form>
      <Field className="h-fit max-w-64">
        <FieldLabel>Odgovor servera (simulacija)</FieldLabel>
        <Select
          items={SERVER_RESPONSES}
          value={serverResponse}
          onValueChange={(value) =>
            value && setServerResponse(value as ServerResponse)
          }
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SERVER_RESPONSES.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    </div>
  );
};

export default FormExample;
