import { useQuery } from "@tanstack/react-query";
import { getLastReceiptFull } from "../../services/receiptService";
import { receiptKeys } from "../../services/queryKeys";

/** Poslednji račun ili null kada ga nema (samo REGULAR, pa se ADMIN-u ne šalje). */
const useLastReceiptFullQuery = (enabled: boolean) =>
  useQuery({
    queryKey: receiptKeys.lastFull(),
    queryFn: getLastReceiptFull,
    enabled,
  });

export default useLastReceiptFullQuery;
