import { Navigate } from "react-router";
import { TableSkeleton } from "@/components/common/LoadingState";
import PageContainer from "@/components/layout/PageContainer";
import PageHeader from "@/components/layout/PageHeader";
import ChoiceFilter from "@/components/list/ChoiceFilter";
import type { FilterChip } from "@/components/list/FilterChips";
import ListResults from "@/components/list/ListResults";
import ListToolbar from "@/components/list/ListToolbar";
import UsersTable from "@/components/users/UsersTable";
import useUsersListQuery from "@/hooks/queries/useUsersListQuery";
import useAuthUser from "@/hooks/useAuthUser";
import useListSearchParams from "@/hooks/useListSearchParams";
import { findOption } from "@/lib/listSearchParams";
import {
  USER_SORT_OPTIONS,
  USER_STATUS_OPTIONS,
  toUserApiParams,
  userListSchema,
} from "@/lib/lists/users";

const Users = () => {
  const { isAdmin } = useAuthUser();
  const { params, page, setParams, clearFilters, setPage, getPageHref } =
    useListSearchParams(userListSchema);
  const usersQuery = useUsersListQuery(toUserApiParams(params, page), isAdmin);

  const chips: FilterChip[] = [];
  if (params.status) {
    chips.push({
      key: "status",
      label: `Status: ${findOption(USER_STATUS_OPTIONS, params.status)?.label}`,
      onRemove: () => setParams({ status: undefined }),
    });
  }

  // Stranica postoji samo za administratora
  if (!isAdmin) {
    return <Navigate to="/not-found" replace />;
  }

  return (
    <PageContainer>
      <PageHeader
        title="Korisnici"
        description="Nalozi korisnika aplikacije; blokiran korisnik ne može da se prijavi."
      />
      <ListToolbar
        id="korisnici"
        search={{
          label: "Pretraga korisnika",
          placeholder: "Korisničko ime, email ili ID",
          value: params.q,
          onChange: (q) => setParams({ q }, { replace: true }),
        }}
        sort={{
          options: USER_SORT_OPTIONS,
          value: params.sort,
          onChange: (sort) => setParams({ sort }),
        }}
        filters={
          <ChoiceFilter
            id="korisnici-status"
            label="Status naloga"
            allLabel="Svi"
            options={USER_STATUS_OPTIONS}
            value={params.status}
            onChange={(status) =>
              setParams({
                status: findOption(USER_STATUS_OPTIONS, status)?.value,
              })
            }
          />
        }
        chips={chips}
        onClearFilters={() => setParams({ status: undefined })}
        onClearAll={() => clearFilters()}
        resultCount={usersQuery.data?.count}
      />
      <ListResults
        query={usersQuery}
        page={page}
        onPageCorrection={(nextPage) => setPage(nextPage, { replace: true })}
        getPageHref={getPageHref}
        countForms={{
          one: "Pronađen {n} korisnik",
          few: "Pronađena {n} korisnika",
          other: "Pronađeno {n} korisnika",
        }}
        filtered={params.q !== undefined || chips.length > 0}
        onClearFilters={() => clearFilters()}
        emptyTitle="Još nema nijednog korisnika"
        errorTitle="Korisnici nisu učitani"
        skeleton={<TableSkeleton />}
      >
        {(users) => <UsersTable users={users} />}
      </ListResults>
    </PageContainer>
  );
};

export default Users;
