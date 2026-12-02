import type { Report, UserRole } from "@/types/api";

/** Zatvorena prijava čiji odgovor podnosilac još nije video (vidi ga samo podnosilac, REGULAR). */
export const hasUnseenResponse = (
  report: Pick<Report, "closed" | "seen">,
  role: UserRole | null,
) => role === "REGULAR" && report.closed && !report.seen;
