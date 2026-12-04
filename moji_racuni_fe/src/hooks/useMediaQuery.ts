import { useCallback, useSyncExternalStore } from "react";

const getMediaQueryList = (query: string) =>
  typeof window.matchMedia === "function" ? window.matchMedia(query) : null;

/**
 * Da li ekran odgovara media upitu (prati promenu veličine prozora). `fallback` je vrednost
 * kada browser nema `matchMedia` (npr. jsdom u testovima).
 */
const useMediaQuery = (query: string, fallback = false) => {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mediaQueryList = getMediaQueryList(query);
      mediaQueryList?.addEventListener("change", onChange);
      return () => mediaQueryList?.removeEventListener("change", onChange);
    },
    [query],
  );
  const getSnapshot = () => getMediaQueryList(query)?.matches ?? fallback;
  return useSyncExternalStore(subscribe, getSnapshot);
};

export default useMediaQuery;
