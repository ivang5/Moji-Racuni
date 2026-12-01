import { useCallback, useMemo } from "react";
import {
  useLocation,
  useSearchParams,
  type NavigateOptions,
} from "react-router";
import {
  PAGE_PARAM,
  parseListParams,
  parsePage,
  serializeListParams,
  type ListParams,
  type ListParamsSchema,
} from "@/lib/listSearchParams";

/**
 * Stanje liste u URL-u (pretraga, filteri, sortiranje, strana), tipizirano zod šemom liste.
 * Svaka izmena pretrage, filtera ili sortiranja vraća listu na prvu stranu.
 */
const useListSearchParams = <T extends ListParams>(
  schema: ListParamsSchema<T>,
) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { pathname } = useLocation();
  const defaults = useMemo(() => schema.parse({}), [schema]);
  const params = useMemo(
    () => parseListParams(schema, searchParams),
    [schema, searchParams],
  );
  const page = parsePage(searchParams.get(PAGE_PARAM));

  const setParams = useCallback(
    (patch: Partial<T>, options?: NavigateOptions) => {
      setSearchParams(
        serializeListParams({ ...params, ...patch }, defaults),
        options,
      );
    },
    [defaults, params, setSearchParams],
  );

  const clearFilters = useCallback(
    (keep: readonly (keyof T)[] = ["sort"]) => {
      const kept = Object.fromEntries(keep.map((key) => [key, params[key]]));
      setSearchParams(serializeListParams({ ...defaults, ...kept }, defaults));
    },
    [defaults, params, setSearchParams],
  );

  const setPage = useCallback(
    (nextPage: number, options?: NavigateOptions) => {
      setSearchParams(serializeListParams(params, defaults, nextPage), options);
    },
    [defaults, params, setSearchParams],
  );

  const getPageHref = useCallback(
    (nextPage: number) => {
      const search = serializeListParams(params, defaults, nextPage).toString();
      return search ? `${pathname}?${search}` : pathname;
    },
    [defaults, params, pathname],
  );

  return {
    params,
    page,
    setParams,
    clearFilters,
    setPage,
    getPageHref,
  };
};

export default useListSearchParams;
