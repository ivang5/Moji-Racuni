import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";

const NOT_FOUND_PATH = "/not-found";

/** Strana iz URL-a (/.../strana/:page): bez parametra 1, za neispravnu vrednost null. */
export const parsePageParam = (page: string | undefined): number | null => {
  if (page === undefined) {
    return 1;
  }
  return /^[1-9]\d*$/.test(page) ? Number(page) : null;
};

type PaginatedListStateOptions<TSearch> = {
  initialSortBy: string;
  initialSortType: string;
  initialSearchObj: TSearch;
  /** Stranica nije dostupna korisniku (vodi na 404). */
  isBlocked?: boolean;
};

const usePaginatedListState = <TSearch>({
  initialSortBy,
  initialSortType,
  initialSearchObj,
  isBlocked = false,
}: PaginatedListStateOptions<TSearch>) => {
  const { page } = useParams();
  const navigate = useNavigate();
  const parsedPage = parsePageParam(page);
  const pageNum = parsedPage ?? 1;
  const [searchOpen, setSearchOpen] = useState(false);
  const [sortBy, setSortBy] = useState(initialSortBy);
  const [sortType, setSortType] = useState(initialSortType);
  const [searchObj, setSearchObj] = useState(initialSearchObj);
  const showNotFound = isBlocked || parsedPage === null;

  useEffect(() => {
    if (showNotFound) {
      navigate(NOT_FOUND_PATH);
    }
  }, [navigate, showNotFound]);

  // Nova strana liste se prikazuje od vrha (deklarativni Router ne upravlja skrolom)
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pageNum]);

  return {
    pageNum,
    searchOpen,
    setSearchOpen,
    sortBy,
    setSortBy,
    sortType,
    setSortType,
    searchObj,
    setSearchObj,
  };
};

export default usePaginatedListState;
