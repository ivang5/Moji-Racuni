import type { ReactNode } from "react";
import { InfoIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

type InfoHintProps = {
  children: ReactNode;
  label?: string;
  side?: "top" | "bottom" | "left" | "right";
  className?: string;
};

const InfoHint = ({
  children,
  label = "Više informacija",
  side = "bottom",
  className,
}: InfoHintProps) => (
  <Popover>
    <PopoverTrigger
      openOnHover
      delay={150}
      render={
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={label}
          className={cn("rounded-full text-muted-foreground", className)}
        />
      }
    >
      <InfoIcon />
    </PopoverTrigger>
    <PopoverContent side={side} align="start" className="max-w-xs gap-2">
      {children}
    </PopoverContent>
  </Popover>
);

export default InfoHint;
