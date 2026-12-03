import { createElement, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "cn";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

type StatCardProps = {
  label: string;
  icon: LucideIcon;
  children: ReactNode;
  headingLevel?: 2 | 3;
  className?: string;
};

export const StatCard = ({
  label,
  icon: Icon,
  children,
  headingLevel = 3,
  className,
}: StatCardProps) => (
  <Card size="sm" className={className}>
    <CardHeader>
      {createElement(
        `h${headingLevel}`,
        {
          className:
            "flex items-center gap-2 text-sm font-medium text-muted-foreground",
        },
        <Icon className="size-4" aria-hidden="true" />,
        label,
      )}
    </CardHeader>
    <CardContent className="flex flex-1 flex-col gap-2">{children}</CardContent>
  </Card>
);

export const StatValue = ({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) => (
  <p
    className={cn(
      "font-heading text-2xl font-semibold tracking-tight tabular-nums",
      className,
    )}
  >
    {children}
  </p>
);

export const StatName = ({ children }: { children: ReactNode }) => (
  <p className="font-heading text-lg leading-snug font-semibold wrap-break-word">
    {children}
  </p>
);
