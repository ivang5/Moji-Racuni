import type { ReactNode } from "react";
import { Link } from "react-router";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { cn } from "cn";
import { buttonVariants } from "@/components/ui/button";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
} from "@/components/ui/pagination";
import useMediaQuery from "@/hooks/useMediaQuery";
import { getCompactPageNumberList, getPageNumberList } from "@/utils/utils";

type PageLinkProps = {
  to: string | null;
  label: string;
  isActive?: boolean;
  wide?: boolean;
  children: ReactNode;
};

const PageLink = ({ to, label, isActive, wide, children }: PageLinkProps) => {
  const className = cn(
    buttonVariants({
      variant: isActive ? "outline" : "ghost",
      size: wide ? "default" : "icon",
    }),
    wide && "px-2",
  );

  if (to === null) {
    return (
      <a
        role="link"
        aria-disabled="true"
        aria-label={label}
        className={cn(className, "pointer-events-none opacity-50")}
      >
        {children}
      </a>
    );
  }
  return (
    <Link
      to={to}
      aria-label={label}
      aria-current={isActive ? "page" : undefined}
      className={className}
    >
      {children}
    </Link>
  );
};

type ListPaginationProps = {
  page: number;
  pageCount: number;
  getHref: (page: number) => string;
  className?: string;
};

/** Tailwind breakpoint `sm` (40rem): ispod njega cela lista strana ne staje u red. */
const WIDE_QUERY = "(min-width: 40rem)";

const ListPagination = ({
  page,
  pageCount,
  getHref,
  className,
}: ListPaginationProps) => {
  const isWide = useMediaQuery(WIDE_QUERY, true);

  if (pageCount <= 1) {
    return null;
  }

  return (
    <Pagination className={className}>
      <PaginationContent>
        <PaginationItem>
          <PageLink
            to={page > 1 ? getHref(page - 1) : null}
            label="Prethodna strana"
            wide
          >
            <ChevronLeftIcon data-icon="inline-start" />
            <span className="hidden sm:block">Prethodna</span>
          </PageLink>
        </PaginationItem>
        {(isWide ? getPageNumberList : getCompactPageNumberList)(
          pageCount,
          page,
        ).map((pageNumber) => (
          <PaginationItem key={pageNumber}>
            {/* 0, -1 i -2 označavaju preskočene strane */}
            {pageNumber > 0 ? (
              <PageLink
                to={getHref(pageNumber)}
                label={`Strana ${pageNumber}`}
                isActive={pageNumber === page}
              >
                {pageNumber}
              </PageLink>
            ) : (
              <PaginationEllipsis />
            )}
          </PaginationItem>
        ))}
        <PaginationItem>
          <PageLink
            to={page < pageCount ? getHref(page + 1) : null}
            label="Sledeća strana"
            wide
          >
            <span className="hidden sm:block">Sledeća</span>
            <ChevronRightIcon data-icon="inline-end" />
          </PageLink>
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
};

export default ListPagination;
