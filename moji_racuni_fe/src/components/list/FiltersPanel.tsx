import { useState, type ReactNode } from "react";
import { SlidersHorizontalIcon } from "lucide-react";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import useIsDesktop from "@/hooks/useIsDesktop";

type FiltersPanelProps = {
  activeCount: number;
  resultCount?: number;
  onClear: () => void;
  children: ReactNode;
  className?: string;
};

const FiltersPanel = ({
  activeCount,
  resultCount,
  onClear,
  children,
  className,
}: FiltersPanelProps) => {
  const isDesktop = useIsDesktop();
  const [open, setOpen] = useState(false);

  const triggerLabel =
    activeCount > 0 ? `Filteri (zadato: ${activeCount})` : "Filteri";
  const triggerContent = (
    <>
      <SlidersHorizontalIcon data-icon="inline-start" />
      Filteri
      {activeCount > 0 && (
        <Badge aria-hidden="true" className="min-w-5 px-1.5">
          {activeCount}
        </Badge>
      )}
    </>
  );
  const triggerButton = (
    <Button
      variant="outline"
      aria-label={triggerLabel}
      className={cn("justify-center", className)}
    />
  );
  const clearButton = (
    <Button
      variant={isDesktop ? "ghost" : "outline"}
      size={isDesktop ? "sm" : "default"}
      disabled={activeCount === 0}
      onClick={onClear}
      className={isDesktop ? undefined : "flex-1"}
    >
      Obriši filtere
    </Button>
  );

  if (isDesktop) {
    return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger render={triggerButton}>{triggerContent}</PopoverTrigger>
        <PopoverContent align="end" className="w-80">
          <PopoverHeader>
            <PopoverTitle className="font-heading text-base">
              Filteri
            </PopoverTitle>
          </PopoverHeader>
          <FieldGroup className="gap-5">{children}</FieldGroup>
          <div className="flex justify-end">{clearButton}</div>
        </PopoverContent>
      </Popover>
    );
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={triggerButton}>{triggerContent}</SheetTrigger>
      <SheetContent side="bottom" className="max-h-[85dvh] gap-0">
        <SheetHeader className="pr-14">
          <SheetTitle className="text-lg">Filteri</SheetTitle>
        </SheetHeader>
        <FieldGroup className="min-h-0 flex-1 gap-5 overflow-y-auto px-4 py-1">
          {children}
        </FieldGroup>
        <SheetFooter className="flex-row border-t">
          {clearButton}
          <Button className="flex-1" onClick={() => setOpen(false)}>
            {resultCount === undefined
              ? "Prikaži rezultate"
              : `Prikaži rezultate (${resultCount})`}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
};

export default FiltersPanel;
