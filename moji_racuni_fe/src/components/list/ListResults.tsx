import { useEffect, useRef, type ReactNode } from "react";
import { SearchXIcon, TriangleAlertIcon } from "lucide-react";
import { cn } from "cn";
import EmptyState from "@/components/common/EmptyState";
import ListPagination from "@/components/common/ListPagination";
import { CardGridSkeleton } from "@/components/common/LoadingState";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { pluralize, type PluralForms } from "@/lib/plural";

type Page<T> = {
  results: T[];
  page: number;
  pageCount: number;
  count: number;
};

type ListResultsProps<T> = {
  query: {
    data: Page<T> | undefined;
    isError: boolean;
    isFetching: boolean;
    isPlaceholderData: boolean;
    refetch: () => unknown;
  };
  page: number;
  /** BE za nepostojeću stranu vraća prvu: URL se ispravlja bez novog unosa u istoriji. */
  onPageCorrection: (page: number) => void;
  getPageHref: (page: number) => string;
  countForms: PluralForms;
  filtered: boolean;
  onClearFilters: () => void;
  emptyTitle: string;
  emptyDescription?: string;
  errorTitle: string;
  skeleton?: ReactNode;
  children: (items: T[]) => ReactNode;
};

const ListResults = <T,>({
  query,
  page,
  onPageCorrection,
  getPageHref,
  countForms,
  filtered,
  onClearFilters,
  emptyTitle,
  emptyDescription,
  errorTitle,
  skeleton = <CardGridSkeleton />,
  children,
}: ListResultsProps<T>) => {
  const { data, isError, isFetching, isPlaceholderData, refetch } = query;
  const isFirstPage = useRef(true);

  useEffect(() => {
    if (data && !isPlaceholderData && data.page !== page) {
      onPageCorrection(data.page);
    }
  }, [data, isPlaceholderData, page, onPageCorrection]);

  useEffect(() => {
    if (isFirstPage.current) {
      isFirstPage.current = false;
      return;
    }
    window.scrollTo(0, 0);
  }, [page]);

  if (!data) {
    return isError ? (
      <EmptyState
        icon={<TriangleAlertIcon />}
        title={errorTitle}
        description="Proverite vezu i pokušajte ponovo."
        action={
          <Button variant="outline" onClick={() => refetch()}>
            Pokušaj ponovo
          </Button>
        }
      />
    ) : (
      skeleton
    );
  }

  const updating = isFetching && isPlaceholderData;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex min-h-5 items-center gap-2 text-sm text-muted-foreground">
        <p role="status">{pluralize(data.count, countForms)}</p>
        {updating && (
          <Spinner
            className="size-4"
            role="presentation"
            aria-label={undefined}
          />
        )}
      </div>
      {data.results.length === 0 ? (
        filtered ? (
          <EmptyState
            icon={<SearchXIcon />}
            title="Nema rezultata"
            description="Pokušajte sa drugom pretragom ili uklonite filtere."
            action={
              <Button variant="outline" onClick={onClearFilters}>
                Obriši filtere
              </Button>
            }
          />
        ) : (
          <EmptyState title={emptyTitle} description={emptyDescription} />
        )
      ) : (
        <div
          aria-busy={updating || undefined}
          className={cn(
            "transition-opacity",
            updating && "pointer-events-none opacity-60",
          )}
        >
          {children(data.results)}
        </div>
      )}
      <ListPagination
        page={data.page}
        pageCount={data.pageCount}
        getHref={getPageHref}
        className="pt-2"
      />
    </div>
  );
};

export default ListResults;
