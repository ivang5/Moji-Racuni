import { useMutation, useQueryClient } from "@tanstack/react-query";
import { receiptKeys, reportKeys, statsKeys } from "../../services/queryKeys";
import useApi from "../../utils/useApi";

// Uvoz računa jednim zahtevom (POST /api/receipts/import/). Greška je ApiError sa telom
// odgovora ({ code, detail }) u details; poruku za korisnika daje getReceiptImportErrorMessage.
const useAddFullReceiptMutation = () => {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (receiptLink: string) => api.importReceipt(receiptLink),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: statsKeys.all }),
        queryClient.invalidateQueries({ queryKey: receiptKeys.lastFull() }),
        queryClient.invalidateQueries({ queryKey: receiptKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: reportKeys.last() }),
      ]);
    },
  });
};

export default useAddFullReceiptMutation;
