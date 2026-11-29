import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  createCompanyType,
  deleteCompanyType,
  setCompanyType,
  updateCompanyType,
} from "../../services/companyService";
import { companyKeys, statsKeys } from "../../services/queryKeys";
import type { CompanyTypeInput } from "../../types/api";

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

export const useDeleteCompanyTypeMutation = () => {
  const invalidate = useInvalidateCompanyTypes();
  return useMutation({ mutationFn: deleteCompanyType, onSuccess: invalidate });
};

/** Dodela tipa preduzeću; null uklanja korisnikov tip. */
export const useSetCompanyTypeMutation = () => {
  const invalidate = useInvalidateCompanyTypes();
  return useMutation({
    mutationFn: ({ tin, type }: { tin: number; type: number | null }) =>
      setCompanyType(tin, type),
    onSuccess: invalidate,
  });
};
