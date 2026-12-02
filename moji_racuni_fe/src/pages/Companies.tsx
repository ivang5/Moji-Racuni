import { useState } from "react";
import { TagsIcon } from "lucide-react";
import CompanyCard from "@/components/companies/CompanyCard";
import CompanyDialog from "@/components/companies/CompanyDialog";
import CompanyTypesManagerDialog from "@/components/companies/CompanyTypesManagerDialog";
import PageContainer from "@/components/layout/PageContainer";
import PageHeader from "@/components/layout/PageHeader";
import ChoiceFilter from "@/components/list/ChoiceFilter";
import type { FilterChip } from "@/components/list/FilterChips";
import ListResults from "@/components/list/ListResults";
import ListToolbar from "@/components/list/ListToolbar";
import { Button } from "@/components/ui/button";
import useCompaniesListQuery from "@/hooks/queries/useCompaniesListQuery";
import useCompanyTypesQuery from "@/hooks/queries/useCompanyTypesQuery";
import useAuthUser from "@/hooks/useAuthUser";
import useListSearchParams from "@/hooks/useListSearchParams";
import {
  getCompanyListConfig,
  NO_TYPE,
  toCompanyApiParams,
} from "@/lib/lists/companies";

const Companies = () => {
  // Tin ostaje posle zatvaranja dijaloga (sadržaj se ne menja tokom animacije)
  const [dialogTin, setDialogTin] = useState<number | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [typesOpen, setTypesOpen] = useState(false);

  const { isAdmin } = useAuthUser();
  // Tipovi preduzeća su lični: ADMIN ih nema, pa nema ni filtera, sortiranja i izbora tipa
  const listConfig = getCompanyListConfig(isAdmin);
  const { params, page, setParams, clearFilters, setPage, getPageHref } =
    useListSearchParams(listConfig.schema);
  const typesQuery = useCompanyTypesQuery(!isAdmin);
  const companyTypes = typesQuery.data ?? [];
  const companiesQuery = useCompaniesListQuery(
    toCompanyApiParams(params, page),
  );

  const typeOptions = [
    { value: NO_TYPE, label: "Bez tipa" },
    ...companyTypes.map((type) => ({
      value: String(type.id),
      label: type.name,
    })),
  ];
  const chips: FilterChip[] = [];
  if (params.tip !== undefined) {
    const type = typeOptions.find((option) => option.value === params.tip);
    chips.push({
      key: "tip",
      label: `Tip: ${type?.label ?? "nepoznat"}`,
      onRemove: () => setParams({ tip: undefined }),
    });
  }

  const openCompany = (tin: number) => {
    setDialogTin(tin);
    setDialogOpen(true);
  };

  return (
    <>
      <PageContainer>
        <PageHeader
          title="Preduzeća"
          description={
            isAdmin
              ? "Sva preduzeća sa unetih računa."
              : "Preduzeća u kojima imate račune."
          }
          actions={
            !isAdmin && (
              <Button variant="outline" onClick={() => setTypesOpen(true)}>
                <TagsIcon data-icon="inline-start" />
                Tipovi preduzeća
              </Button>
            )
          }
        />
        <ListToolbar
          id="preduzeca"
          search={{
            label: "Pretraga preduzeća",
            placeholder: "Naziv ili PIB preduzeća",
            value: params.q,
            onChange: (q) => setParams({ q }, { replace: true }),
          }}
          sort={{
            options: listConfig.sortOptions,
            value: params.sort,
            onChange: (sort) => setParams({ sort }),
          }}
          filters={
            isAdmin ? undefined : (
              <ChoiceFilter
                id="preduzeca-tip"
                label="Tip preduzeća"
                allLabel="Svi tipovi"
                options={typeOptions}
                value={params.tip}
                onChange={(tip) => setParams({ tip })}
              />
            )
          }
          chips={chips}
          onClearFilters={() => setParams({ tip: undefined })}
          onClearAll={() => clearFilters()}
          resultCount={companiesQuery.data?.count}
        />
        <ListResults
          query={companiesQuery}
          page={page}
          onPageCorrection={(nextPage) => setPage(nextPage, { replace: true })}
          getPageHref={getPageHref}
          countForms={{
            one: "Pronađeno {n} preduzeće",
            few: "Pronađena {n} preduzeća",
            other: "Pronađeno {n} preduzeća",
          }}
          filtered={params.q !== undefined || chips.length > 0}
          onClearFilters={() => clearFilters()}
          emptyTitle="Još nema nijednog preduzeća"
          emptyDescription={
            isAdmin
              ? undefined
              : "Preduzeće se dodaje automatski kada unesete račun iz njega."
          }
          errorTitle="Preduzeća nisu učitana"
        >
          {(companies) => (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {companies.map((company) => (
                <CompanyCard
                  key={company.tin}
                  company={company}
                  showType={!isAdmin}
                  onOpen={() => openCompany(company.tin)}
                />
              ))}
            </div>
          )}
        </ListResults>
      </PageContainer>
      <CompanyDialog
        companyTin={dialogTin}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        companyTypes={companyTypes}
      />
      {!isAdmin && (
        <CompanyTypesManagerDialog
          open={typesOpen}
          onOpenChange={setTypesOpen}
          types={typesQuery.data}
          isError={typesQuery.isError}
          onRetry={() => typesQuery.refetch()}
        />
      )}
    </>
  );
};

export default Companies;
