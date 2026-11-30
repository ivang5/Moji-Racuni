import { useSyncExternalStore } from "react";

/** Tailwind breakpoint `md` (48rem): od njega naviše je "desktop" raspored. */
const DESKTOP_QUERY = "(min-width: 48rem)";

const getMediaQuery = () =>
  typeof window.matchMedia === "function"
    ? window.matchMedia(DESKTOP_QUERY)
    : null;

const subscribe = (onChange: () => void) => {
  const mediaQuery = getMediaQuery();
  mediaQuery?.addEventListener("change", onChange);
  return () => mediaQuery?.removeEventListener("change", onChange);
};

const getSnapshot = () => getMediaQuery()?.matches ?? false;

/** Da li je ekran širok bar kao `md` breakpoint (prati promenu veličine prozora). */
const useIsDesktop = () => useSyncExternalStore(subscribe, getSnapshot);

export default useIsDesktop;
