import type { ReactNode } from "react";
import {
  Controller,
  type Control,
  type FieldValues,
  type Path,
} from "react-hook-form";
import { cn } from "cn";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";

type FormTextareaFieldProps<T extends FieldValues> = {
  control: Control<T>;
  name: Path<T>;
  id: string;
  label: ReactNode;
  description?: ReactNode;
  placeholder?: string;
  maxLength?: number;
  autoFocus?: boolean;
  disabled?: boolean;
  className?: string;
};

const FormTextareaField = <T extends FieldValues>({
  control,
  name,
  id,
  label,
  description,
  placeholder,
  maxLength,
  autoFocus,
  disabled,
  className,
}: FormTextareaFieldProps<T>) => (
  <Controller
    name={name}
    control={control}
    render={({ field, fieldState }) => {
      const descriptionId = description ? `${id}-opis` : undefined;
      const errorId = fieldState.invalid ? `${id}-greska` : undefined;
      const length = typeof field.value === "string" ? field.value.length : 0;

      return (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={id}>{label}</FieldLabel>
          <Textarea
            {...field}
            id={id}
            placeholder={placeholder}
            autoFocus={autoFocus}
            disabled={disabled}
            aria-invalid={fieldState.invalid}
            aria-describedby={
              [descriptionId, errorId].filter(Boolean).join(" ") || undefined
            }
            className={cn("min-h-32 resize-y", className)}
          />
          {(description || maxLength) && (
            <div className="flex items-start justify-between gap-4">
              {description && (
                <FieldDescription
                  id={descriptionId}
                  className="nth-last-2:mt-0"
                >
                  {description}
                </FieldDescription>
              )}
              {maxLength && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "ml-auto shrink-0 text-sm text-muted-foreground tabular-nums",
                    length > maxLength && "font-medium text-destructive",
                  )}
                >
                  {length} / {maxLength}
                </span>
              )}
            </div>
          )}
          {fieldState.invalid && (
            <FieldError id={errorId} errors={[fieldState.error]} />
          )}
        </Field>
      );
    }}
  />
);

export default FormTextareaField;
