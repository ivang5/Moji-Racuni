import { useEffect } from "react";
import { useNavigate } from "react-router";
import { getPageNumberList } from "../utils/utils";

type PaginatorProps = {
  pageCount: number;
  activePage: number;
  path: string;
};

const Paginator = ({ pageCount, activePage, path }: PaginatorProps) => {
  const navigate = useNavigate();
  const pageNumbers = getPageNumberList(pageCount, activePage);

  useEffect(() => {
    if (activePage > pageCount) {
      navigate("/not-found");
    }
  }, [activePage, navigate, pageCount]);

  return (
    <div className="paginator">
      <div
        className={
          activePage === 1
            ? "paginator__step paginator__step--inactive"
            : "paginator__step"
        }
        onClick={() =>
          activePage !== 1 && navigate(`${path}/strana/${activePage - 1}`)
        }
      >
        <i className="arrow arrow--left"></i> Prethodna
      </div>
      {pageNumbers.map((pageNumber) => {
        return pageNumber > 0 ? (
          <div
            key={pageNumber}
            className={
              pageNumber === activePage
                ? "paginator__page paginator__page--active"
                : "paginator__page"
            }
            onClick={() => navigate(`${path}/strana/${pageNumber}`)}
          >
            {pageNumber}
          </div>
        ) : (
          <div key={pageNumber}>...</div>
        );
      })}
      <div
        className={
          activePage === pageCount
            ? "paginator__step paginator__step--inactive"
            : "paginator__step"
        }
        onClick={() =>
          activePage !== pageCount &&
          navigate(`${path}/strana/${activePage + 1}`)
        }
      >
        Sledeća <i className="arrow arrow--right"></i>
      </div>
    </div>
  );
};

export default Paginator;
