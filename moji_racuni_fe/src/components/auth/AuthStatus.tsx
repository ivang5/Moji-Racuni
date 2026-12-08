import { useEffect, useRef, type ReactNode } from "react";

type AuthStatusProps = {
  title: string;
  description: ReactNode;
  children?: ReactNode;
};

const AuthStatus = ({ title, description, children }: AuthStatusProps) => {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="font-heading text-lg font-semibold outline-none"
        >
          {title}
        </h2>
        <div className="flex flex-col gap-2 text-muted-foreground">
          {description}
        </div>
      </div>
      {children}
    </div>
  );
};

export default AuthStatus;
