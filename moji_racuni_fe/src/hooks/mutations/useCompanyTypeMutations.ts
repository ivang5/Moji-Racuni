import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  createCompanyType,
  deleteCompanyType,
  setCompanyType,
  updateCompanyType,
} from "../../services/companyService";
import { companyKeys, statsKeys } from "../../services/queryKeys";
import type { CompanyDetail, CompanyTypeInput } from "../../types/api";

// Tipovi utiču na listu i detalje preduzeća (tip, sortiranje po tipu) i na statistiku po tipovima
const useInvalidateCompanyTypes = () => {
  const queryClient = useQueryClient();

  return () => {
    queryClient.invalidateQueries({ queryKey: companyKeys.all });
    queryClient.invalidateQueries({ queryKey: statsKeys.all });
  };
};

/** Duplikat naziva: ApiError VALIDATION_ERROR sa fieldErrors.name. */
export const useCreateCompanyTypeMutation = () => {
  const invalidate = useInvalidateCompanyTypes();
  return useMutation({ mutationFn: createCompanyType, onSuccess: invalidate });
};

export const useUpdateCompanyTypeMutation = () => {
  const invalidate = useInvalidateCompanyTypes();
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: CompanyTypeInput }) =>
      updateCompanyType(id, input),
    onSuccess: invalidate,
  });
};

/** Brisanje tipa ga uklanja i sa svih preduzeća kojima je dodeljen. */
export const useDeleteCompanyTypeMutation = () => {
  const invalidate = useInvalidateCompanyTypes();
  return useMutation({ mutationFn: deleteCompanyType, onSuccess: invalidate });
};

/** Dodela tipa preduzeću; null uklanja korisnikov tip. */
export const useSetCompanyTypeMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ tin, type }: { tin: number; type: number | null }) =>
      setCompanyType(tin, type),
    onSuccess: (company: CompanyDetail) => {
      // Odgovor je ažuran detalj: izbor tipa se ne vraća na stari dok traje ponovno učitavanje
      queryClient.setQueryData(companyKeys.detail(company.tin), company);
      queryClient.invalidateQueries({ queryKey: companyKeys.lists() });
      queryClient.invalidateQueries({ queryKey: statsKeys.all });
    },
  });
};
