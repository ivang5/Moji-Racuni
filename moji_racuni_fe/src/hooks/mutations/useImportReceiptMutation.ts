import { useMutation, useQueryClient } from "@tanstack/react-query";
import { importReceipt } from "../../services/receiptService";
import { receiptKeys, statsKeys } from "../../services/queryKeys";

// Greška je ApiError sa telom odgovora ({ code, detail }) u details; poruku za korisnika daje
// getReceiptImportErrorMessage.
const useImportReceiptMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: importReceipt,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: statsKeys.all }),
        queryClient.invalidateQueries({ queryKey: receiptKeys.lastFull() }),
        queryClient.invalidateQueries({ queryKey: receiptKeys.lists() }),
      ]),
  });
};

export default useImportReceiptMutation;
