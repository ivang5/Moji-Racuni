import type { ComponentProps } from "react";
import { cn } from "cn";
import { Card } from "@/components/ui/card";

export const ClickableCard = ({
  className,
  ...props
}: ComponentProps<typeof Card>) => (
  <Card
    className={cn(
      "relative transition-[background-color,box-shadow] hover:bg-accent/40 hover:shadow-md hover:ring-primary/40",
      "has-[[data-card-button]:focus-visible]:ring-3 has-[[data-card-button]:focus-visible]:ring-ring/60",
      className,
    )}
    {...props}
  />
);

export const CardButton = ({
  className,
  ...props
}: ComponentProps<"button">) => (
  <button
    type="button"
    data-card-button
    className={cn(
      "cursor-pointer text-left outline-none after:absolute after:inset-0 after:rounded-xl after:content-['']",
      className,
    )}
    {...props}
  />
);
