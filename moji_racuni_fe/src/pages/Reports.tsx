import { useState } from "react";
import PageContainer from "@/components/layout/PageContainer";
import PageHeader from "@/components/layout/PageHeader";
import ChoiceFilter from "@/components/list/ChoiceFilter";
import type { FilterChip } from "@/components/list/FilterChips";
import ListResults from "@/components/list/ListResults";
import ListToolbar from "@/components/list/ListToolbar";
import PeriodFilter from "@/components/list/PeriodFilter";
import ReportCard from "@/components/reports/ReportCard";
import ReportDialog from "@/components/reports/ReportDialog";
import useReportsListQuery from "@/hooks/queries/useReportsListQuery";
import useAuthUser from "@/hooks/useAuthUser";
import useListSearchParams from "@/hooks/useListSearchParams";
import { formatDateRange, fromIsoDates } from "@/lib/dateRanges";
import { findOption } from "@/lib/listSearchParams";
import {
  REPORT_SORT_OPTIONS,
  REPORT_STATUS_OPTIONS,
  reportListSchema,
  toReportApiParams,
} from "@/lib/lists/reports";

const Reports = () => {
  // Id ostaje posle zatvaranja dijaloga (sadržaj se ne menja tokom animacije)
  const [dialogReportId, setDialogReportId] = useState<number | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const { userRole, isAdmin } = useAuthUser();
  const { params, page, setParams, clearFilters, setPage, getPageHref } =
    useListSearchParams(reportListSchema);
  const reportsQuery = useReportsListQuery(toReportApiParams(params, page));

  // "Neviđen odgovor" ima smisla samo za korisnika koji je podneo prijavu
  const statusOptions = isAdmin
    ? REPORT_STATUS_OPTIONS.filter((option) => option.value !== "nevidjen")
    : REPORT_STATUS_OPTIONS;
  const chips: FilterChip[] = [];
  if (params.od || params.do) {
    chips.push({
      key: "period",
      label: `Period: ${formatDateRange(fromIsoDates(params.od, params.do))}`,
      onRemove: () => setParams({ od: undefined, do: undefined }),
    });
  }
  if (params.status) {
    chips.push({
      key: "status",
      label: `Status: ${findOption(REPORT_STATUS_OPTIONS, params.status)?.label}`,
      onRemove: () => setParams({ status: undefined }),
    });
  }

  const openReport = (reportId: number) => {
    setDialogReportId(reportId);
    setDialogOpen(true);
  };

  return (
    <>
      <PageContainer>
        <PageHeader
          title={isAdmin ? "Prijave" : "Moje prijave"}
          description={
            isAdmin
              ? "Prijave nepravilnosti na računima svih korisnika."
              : "Vaše prijave nepravilnosti na računima i odgovori na njih."
          }
        />
        <ListToolbar
          id="prijave"
          search={{
            label: "Pretraga prijava",
            placeholder: isAdmin
              ? "Tekst prijave, korisnik, ID prijave ili računa"
              : "Tekst prijave, ID prijave ili računa",
            value: params.q,
            onChange: (q) => setParams({ q }, { replace: true }),
          }}
          sort={{
            options: REPORT_SORT_OPTIONS,
            value: params.sort,
            onChange: (sort) => setParams({ sort }),
          }}
          filters={
            <>
              <PeriodFilter
                id="prijave-period"
                from={params.od}
                to={params.do}
                onChange={(from, to) => setParams({ od: from, do: to })}
              />
              <ChoiceFilter
                id="prijave-status"
                label="Status"
                options={statusOptions}
                value={params.status}
                onChange={(status) =>
                  setParams({
                    status: findOption(REPORT_STATUS_OPTIONS, status)?.value,
                  })
                }
              />
            </>
          }
          chips={chips}
          onClearFilters={() =>
            setParams({ od: undefined, do: undefined, status: undefined })
          }
          onClearAll={() => clearFilters()}
          resultCount={reportsQuery.data?.count}
        />
        <ListResults
          query={reportsQuery}
          page={page}
          onPageCorrection={(nextPage) => setPage(nextPage, { replace: true })}
          getPageHref={getPageHref}
          countForms={{
            one: "Pronađena {n} prijava",
            few: "Pronađene {n} prijave",
            other: "Pronađeno {n} prijava",
          }}
          filtered={params.q !== undefined || chips.length > 0}
          onClearFilters={() => clearFilters()}
          emptyTitle={
            isAdmin ? "Još nema nijedne prijave" : "Još nemate nijednu prijavu"
          }
          emptyDescription={
            isAdmin
              ? undefined
              : "Nepravilnost na računu prijavljujete iz detalja računa."
          }
          errorTitle="Prijave nisu učitane"
        >
          {(reports) => (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {reports.map((report) => (
                <ReportCard
                  key={report.id}
                  report={report}
                  role={userRole}
                  onOpen={() => openReport(report.id)}
                />
              ))}
            </div>
          )}
        </ListResults>
      </PageContainer>
      <ReportDialog
        reportId={dialogReportId}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
      />
    </>
  );
};

export default Reports;
