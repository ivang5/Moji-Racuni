import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

type SubmitButtonProps = Omit<ComponentProps<typeof Button>, "type"> & {
  pending: boolean;
};

const SubmitButton = ({
  pending,
  disabled,
  children,
  ...props
}: SubmitButtonProps) => (
  <Button
    {...props}
    type="submit"
    disabled={pending || disabled}
    focusableWhenDisabled
  >
    {pending && <Spinner data-icon="inline-start" aria-hidden="true" />}
    {children}
  </Button>
);

export default SubmitButton;
