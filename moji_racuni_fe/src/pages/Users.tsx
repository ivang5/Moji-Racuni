import { useState } from "react";
import { Navigate } from "react-router";
import { toast } from "sonner";
import Spinner from "../components/Spinner";
import User from "../components/User";
import UserCard from "../components/UserCard";
import useModalDismiss from "../hooks/useModalDismiss";
import useAuthUser from "../hooks/useAuthUser";
import useUsersListQuery from "../hooks/queries/useUsersListQuery";
import useUserByIdQuery from "../hooks/queries/useUserByIdQuery";
import useUpdateUserMutation from "../hooks/mutations/useUpdateUserMutation";
import PageContainer from "@/components/layout/PageContainer";
import PageHeader from "@/components/layout/PageHeader";
import ChoiceFilter from "@/components/list/ChoiceFilter";
import type { FilterChip } from "@/components/list/FilterChips";
import ListResults from "@/components/list/ListResults";
import ListToolbar from "@/components/list/ListToolbar";
import useListSearchParams from "@/hooks/useListSearchParams";
import { findOption } from "@/lib/listSearchParams";
import {
  USER_SORT_OPTIONS,
  USER_STATUS_OPTIONS,
  toUserApiParams,
  userListSchema,
} from "@/lib/lists/users";

const Users = () => {
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [blockingOpen, setBlockingOpen] = useState(false);

  const { isAdmin } = useAuthUser();
  const { params, page, setParams, clearFilters, setPage, getPageHref } =
    useListSearchParams(userListSchema);
  const usersQuery = useUsersListQuery(toUserApiParams(params, page), isAdmin);
  const { mutateAsync: updateUserMutation } = useUpdateUserMutation();
  const { data: modalUser } = useUserByIdQuery(selectedUserId);

  const chips: FilterChip[] = [];
  if (params.status) {
    chips.push({
      key: "status",
      label: `Status: ${findOption(USER_STATUS_OPTIONS, params.status)?.label}`,
      onRemove: () => setParams({ status: undefined }),
    });
  }

  const openModal = (userId: number) => {
    setModalOpen(true);
    setSelectedUserId(userId);
    document.body.style.overflowY = "hidden";
  };

  const resetModal = () => {
    setModalOpen(false);
    setSelectedUserId(null);
    setBlockingOpen(false);
    document.body.style.overflow = "auto";
  };

  const toggleUserBlock = async (id: number) => {
    if (!modalUser) {
      return;
    }

    const input = {
      username: modalUser.username,
      email: modalUser.email,
      is_active: !modalUser.is_active,
    };
    let newUser;
    try {
      newUser = await updateUserMutation({ id, input });
    } catch {
      toast.error("Status korisnika nije promenjen, pokušajte ponovo.");
      return;
    }
    resetModal();
    toast.success(
      newUser.is_active
        ? "Korisnik više nije blokiran."
        : "Korisnik je uspešno blokiran.",
    );
  };

  useModalDismiss(resetModal);

  // Stranica postoji samo za administratora
  if (!isAdmin) {
    return <Navigate to="/not-found" replace />;
  }

  return (
    <>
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
        >
          {(users) => (
            <div data-legacy>
              <div className="users__items">
                {users.map((user) => (
                  <UserCard
                    key={user.id}
                    id={user.id}
                    username={user.username}
                    email={user.email}
                    active={user.is_active}
                    openModal={openModal}
                  />
                ))}
              </div>
            </div>
          )}
        </ListResults>
      </PageContainer>
      <div data-legacy>
        {modalOpen && (
          <div className="modal">
            {modalUser?.id ? (
              <div className="modal__content">
                <User userInfo={modalUser} />
                <div className="modal__options modal__options--single">
                  {!blockingOpen ? (
                    <button
                      className="btn btn-primary btn-primary--red btn-round"
                      onClick={() => setBlockingOpen(true)}
                    >
                      {modalUser.is_active
                        ? "Blokiraj korisnika"
                        : "Odblokiraj korisnika"}
                    </button>
                  ) : (
                    <div className="modal__deletion">
                      <h4 className="modal__deletion-title">
                        {modalUser.is_active
                          ? "Blokiranje korisnika"
                          : "Uklanjanje bloka"}
                      </h4>
                      <p className="modal__deletion-text">
                        {modalUser.is_active
                          ? "Da li ste sigurni da želite da blokirate korisnika?"
                          : "Da li ste sigurni da želite da uklonite blok korisniku?"}
                      </p>
                      <div className="modal__deletion-btn-group">
                        <button
                          className="btn btn-primary btn-primary--gray btn-round"
                          onClick={() => setBlockingOpen(false)}
                        >
                          Odustani
                        </button>
                        <button
                          className="btn btn-primary btn-primary--red btn-round"
                          onClick={() => toggleUserBlock(modalUser.id)}
                        >
                          Potvrdi
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="modal-empty">
                <Spinner />
              </div>
            )}
            <span
              className="close"
              onClick={() => {
                resetModal();
              }}
            ></span>
          </div>
        )}
      </div>
    </>
  );
};

export default Users;
