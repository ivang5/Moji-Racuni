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

/** 409 (ApiError code CONFLICT) kada korisnik već ima tip sa istim nazivom. */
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

/** Dodela tipa preduzeću; "none" uklanja korisnikov tip. */
export const useSetCompanyTypeMutation = () => {
  const invalidate = useInvalidateCompanyTypes();
  return useMutation({
    mutationFn: ({ tin, type }: { tin: number; type: number | "none" }) =>
      setCompanyType(tin, type),
    onSuccess: invalidate,
  });
};
