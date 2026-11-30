import { Suspense } from "react";
import { Outlet } from "react-router";
import { LoadingState } from "@/components/common/LoadingState";
import Header from "./Header";

const AppLayout = () => (
  <div className="flex min-h-dvh flex-col">
    <a
      href="#sadrzaj"
      className="sr-only rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50"
    >
      Preskoči na sadržaj
    </a>
    <Header />
    <main
      id="sadrzaj"
      tabIndex={-1}
      className="flex flex-1 flex-col outline-none"
    >
      <Suspense fallback={<LoadingState className="flex-1" />}>
        <Outlet />
      </Suspense>
    </main>
  </div>
);

export default AppLayout;
