import { useQuery } from "@tanstack/react-query";
import { getLastReceipt } from "../../services/receiptService";
import { receiptKeys } from "../../services/queryKeys";

/** Poslednji račun ili null kada ga nema (samo REGULAR, pa se ADMIN-u ne šalje). */
const useLastReceiptQuery = (enabled: boolean) =>
  useQuery({
    queryKey: receiptKeys.last(),
    queryFn: getLastReceipt,
    enabled,
  });

export default useLastReceiptQuery;
