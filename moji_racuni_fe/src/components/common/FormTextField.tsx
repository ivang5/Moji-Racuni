import type { ReactNode } from "react";
import {
  Controller,
  type Control,
  type FieldValues,
  type Path,
} from "react-hook-form";
import PasswordInput from "@/components/common/PasswordInput";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";

type FormTextFieldProps<T extends FieldValues> = {
  control: Control<T>;
  name: Path<T>;
  /** id polja; opis i greška dobijaju id sa sufiksom i vezani su za polje preko aria-describedby. */
  id: string;
  label: ReactNode;
  description?: ReactNode;
  /** "password" daje polje sa dugmetom za prikaz lozinke. */
  type?: "text" | "email" | "password";
  autoComplete?: string;
  autoFocus?: boolean;
};

const FormTextField = <T extends FieldValues>({
  control,
  name,
  id,
  label,
  description,
  type = "text",
  autoComplete,
  autoFocus,
}: FormTextFieldProps<T>) => (
  <Controller
    name={name}
    control={control}
    render={({ field, fieldState }) => {
      const descriptionId = description ? `${id}-opis` : undefined;
      const errorId = fieldState.invalid ? `${id}-greska` : undefined;
      const inputProps = {
        ...field,
        id,
        autoComplete,
        autoFocus,
        "aria-invalid": fieldState.invalid,
        "aria-describedby":
          [descriptionId, errorId].filter(Boolean).join(" ") || undefined,
      };

      return (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={id}>{label}</FieldLabel>
          {type === "password" ? (
            <PasswordInput {...inputProps} />
          ) : (
            <Input {...inputProps} type={type} />
          )}
          {description && (
            <FieldDescription id={descriptionId}>
              {description}
            </FieldDescription>
          )}
          {fieldState.invalid && (
            <FieldError id={errorId} errors={[fieldState.error]} />
          )}
        </Field>
      );
    }}
  />
);

export default FormTextField;
