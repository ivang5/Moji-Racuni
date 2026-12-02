import type { ReactNode, RefObject } from "react";
import { XIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import useIsDesktop from "@/hooks/useIsDesktop";

type ResponsiveDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  /**
   * Element koji dobija fokus posle zatvaranja. Podrazumevano je okidač ili element koji je bio
   * fokusiran pri otvaranju; dijalog otvoren iz drugog dijaloga bez okidača treba da vrati fokus
   * na dugme koje ga je otvorilo.
   */
  finalFocus?: RefObject<HTMLElement | null>;
};

const ResponsiveDialog = ({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className,
  finalFocus,
}: ResponsiveDialogProps) => {
  const isDesktop = useIsDesktop();

  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          finalFocus={finalFocus}
          className={cn(
            "flex max-h-[calc(100dvh-4rem)] flex-col gap-0 p-0 transition-[filter] data-nested-dialog-open:brightness-95",
            className,
          )}
        >
          <DialogHeader className="p-6 pr-14 pb-4">
            <DialogTitle className="text-lg">{title}</DialogTitle>
            {description && (
              <DialogDescription>{description}</DialogDescription>
            )}
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
            {children}
          </div>
          {footer && (
            <DialogFooter className="border-t px-6 py-4">{footer}</DialogFooter>
          )}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle>
      <DrawerContent finalFocus={finalFocus}>
        <DrawerHeader className="relative px-12 pb-4">
          <DrawerClose
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="absolute top-3 right-3"
              />
            }
          >
            <XIcon />
            <span className="sr-only">Zatvori</span>
          </DrawerClose>
          <DrawerTitle className="text-lg">{title}</DrawerTitle>
          {description && <DrawerDescription>{description}</DrawerDescription>}
        </DrawerHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          {children}
        </div>
        {footer && (
          <DrawerFooter className="border-t pt-4">{footer}</DrawerFooter>
        )}
      </DrawerContent>
    </Drawer>
  );
};

export default ResponsiveDialog;
