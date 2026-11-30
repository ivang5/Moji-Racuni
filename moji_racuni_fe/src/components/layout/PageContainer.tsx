import type { ReactNode } from "react";
import { cn } from "cn";

type PageContainerProps = {
  children: ReactNode;
  className?: string;
};

const PageContainer = ({ children, className }: PageContainerProps) => (
  <div
    className={cn(
      "mx-auto w-full max-w-360 px-5 pt-6 pb-10 md:pt-8",
      className,
    )}
  >
    {children}
  </div>
);

export default PageContainer;
