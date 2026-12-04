import useMediaQuery from "@/hooks/useMediaQuery";

/** Tailwind breakpoint `md` (48rem): od njega naviše je "desktop" raspored. */
const DESKTOP_QUERY = "(min-width: 48rem)";

/** Da li je ekran širok bar kao `md` breakpoint (prati promenu veličine prozora). */
const useIsDesktop = () => useMediaQuery(DESKTOP_QUERY);

export default useIsDesktop;
