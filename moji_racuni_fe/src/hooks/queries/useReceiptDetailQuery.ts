import { skipToken, useQuery } from "@tanstack/react-query";
import { getReceipt } from "../../services/receiptService";
import { receiptKeys } from "../../services/queryKeys";

/** Račun sa stavkama, prodajnim mestom i preduzećem; bez upita dok id nije izabran. */
const useReceiptDetailQuery = (id: number | null) =>
  useQuery({
    queryKey: receiptKeys.detail(id),
    queryFn: id !== null ? () => getReceipt(id) : skipToken,
  });

export default useReceiptDetailQuery;
