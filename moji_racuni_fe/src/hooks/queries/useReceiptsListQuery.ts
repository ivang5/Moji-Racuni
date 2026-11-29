import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { filterReceipts } from "../../services/receiptService";
import { receiptKeys } from "../../services/queryKeys";
import type { ReceiptFilterParams } from "../../types/api";

const useReceiptsListQuery = (params: ReceiptFilterParams) =>
  useQuery({
    queryKey: receiptKeys.list(params),
    queryFn: () => filterReceipts(params),
    placeholderData: keepPreviousData,
  });

export default useReceiptsListQuery;
