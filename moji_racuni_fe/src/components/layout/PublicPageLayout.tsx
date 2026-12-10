import { Suspense } from "react";
import { Link, Outlet } from "react-router";
import { cn } from "cn";
import { LoadingState } from "@/components/common/LoadingState";
import { buttonVariants } from "@/components/ui/button";
import useAuthUser from "@/hooks/useAuthUser";
import Logo from "@/icons/logo/Logo_bg_color.svg";
import AppLayout from "./AppLayout";

/**
 * Stranice dostupne i bez prijave (O podacima): prijavljen korisnik ih vidi sa zaglavljem
 * aplikacije, a ostali sa logoom i linkom za prijavu.
 */
const PublicPageLayout = () => {
  const { isAuthenticated } = useAuthUser();

  if (isAuthenticated) {
    return <AppLayout />;
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-16 max-w-360 items-center gap-6 px-5">
          <Link
            to="/prijava"
            className="flex shrink-0 items-center gap-2 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <img src={Logo} alt="" className="size-10" />
            <span className="font-heading text-lg font-semibold">
              Moji Računi
            </span>
          </Link>
          <Link
            to="/prijava"
            className={cn(buttonVariants({ variant: "outline" }), "ml-auto")}
          >
            Prijava
          </Link>
        </div>
      </header>
      <main id="sadrzaj" className="flex flex-1 flex-col">
        <Suspense fallback={<LoadingState className="flex-1" />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
};

export default PublicPageLayout;
