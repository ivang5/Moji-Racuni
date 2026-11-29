import { skipToken, useQuery } from "@tanstack/react-query";
import { getReceiptFull } from "../../services/receiptService";
import { receiptKeys } from "../../services/queryKeys";

/** Račun sa stavkama, prodajnim mestom i preduzećem; bez upita dok id nije izabran. */
const useReceiptFullQuery = (id: number | null) =>
  useQuery({
    queryKey: receiptKeys.detail(id),
    queryFn: id !== null ? () => getReceiptFull(id) : skipToken,
  });

export default useReceiptFullQuery;
