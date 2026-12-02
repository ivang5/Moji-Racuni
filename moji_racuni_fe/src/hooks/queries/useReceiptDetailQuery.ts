import { keepPreviousData, skipToken, useQuery } from "@tanstack/react-query";
import { getReceipt } from "../../services/receiptService";
import { receiptKeys } from "../../services/queryKeys";

/**
 * Račun sa stavkama, prodajnim mestom i preduzećem; bez upita dok id nije izabran. Kada id postane
 * null (dijalog se zatvara), ostaju podaci poslednjeg računa, pa se sadržaj ne menja tokom animacije.
 */
const useReceiptDetailQuery = (id: number | null) =>
  useQuery({
    queryKey: receiptKeys.detail(id),
    queryFn: id !== null ? () => getReceipt(id) : skipToken,
    placeholderData: id === null ? keepPreviousData : undefined,
  });

export default useReceiptDetailQuery;
