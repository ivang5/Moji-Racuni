import { receiptLinkSchema } from "@/lib/validation/schemas";

/** Razlog zbog kog skener ne može da radi. */
export type ScannerProblem =
  | "insecure"
  | "unsupported"
  | "denied"
  | "notFound"
  | "busy"
  | "decoder"
  | "unknown";

type ProblemMessage = {
  title: string;
  description: string;
  /** Da li ima smisla pokušati ponovo bez promene podešavanja. */
  canRetry: boolean;
};

export const SCANNER_PROBLEM_MESSAGES: Record<ScannerProblem, ProblemMessage> =
  {
    insecure: {
      title: "Skeniranje radi samo preko HTTPS veze",
      description:
        "Browser dozvoljava kameru samo kada je aplikacija otvorena preko sigurne (https://) adrese.",
      canRetry: false,
    },
    unsupported: {
      title: "Browser ne podržava kameru",
      description:
        "Ovaj browser ne dozvoljava stranicama pristup kameri. Probajte u novijem Chrome-u, Safari-ju ili Firefox-u.",
      canRetry: false,
    },
    denied: {
      title: "Pristup kameri nije dozvoljen",
      description:
        "Dozvolite kameru u podešavanjima sajta (ikonica pored adrese u browser-u), pa pokušajte ponovo.",
      canRetry: true,
    },
    notFound: {
      title: "Kamera nije pronađena",
      description: "Na ovom uređaju nema dostupne kamere.",
      canRetry: true,
    },
    busy: {
      title: "Kamera je zauzeta",
      description:
        "Zatvorite druge aplikacije ili tabove koji koriste kameru, pa pokušajte ponovo.",
      canRetry: true,
    },
    decoder: {
      title: "Skener ne može da se učita",
      description: "Proverite internet vezu i pokušajte ponovo.",
      canRetry: true,
    },
    unknown: {
      title: "Kamera ne može da se pokrene",
      description: "Došlo je do greške pri pokretanju kamere.",
      canRetry: true,
    },
  };

export const NOT_RECEIPT_MESSAGE = "Ovaj QR kod nije sa fiskalnog računa.";
export const DETECTED_MESSAGE = "QR kod je prepoznat.";

/** Uputstvo koje uz svaku grešku skenera nudi lepljenje linka. */
export const PASTE_LINK_HINT =
  "Račun možete da dodate i tako što nalepite link sa QR koda u polje „Link fiskalnog računa”.";

/** Da li browser uopšte može da da kameru (null = može). */
export const getCameraSupportProblem = (): ScannerProblem | null => {
  if (!window.isSecureContext) {
    return "insecure";
  }
  if (typeof navigator.mediaDevices?.getUserMedia !== "function") {
    return "unsupported";
  }
  return null;
};

/** Greška iz `getUserMedia` -> razlog za korisnika. */
export const getCameraErrorProblem = (error: unknown): ScannerProblem => {
  // DOMException nije svuda instanceof Error, pa se gleda samo ime
  const name =
    typeof error === "object" && error !== null && "name" in error
      ? error.name
      : "";
  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
      return "denied";
    case "NotFoundError":
    case "OverconstrainedError":
      return "notFound";
    case "NotReadableError":
    case "AbortError":
      return "busy";
    default:
      return "unknown";
  }
};

/** Tekst sa QR koda -> link računa, ili null ako to nije link fiskalnog računa. */
export const parseScannedReceiptLink = (text: string): string | null => {
  const result = receiptLinkSchema.safeParse(text);
  return result.success ? result.data : null;
};

type Size = { width: number; height: number };

export type ScanRegion = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** Deo kraće stranice prikaza koji zauzima okvir za nišanjenje (isti broj koristi i CSS okvira). */
export const SCAN_BOX_RATIO = 0.7;

/** Koliko se oko okvira dekodira i deo slike van njega (kod koji malo viri iz okvira se i dalje čita). */
const SCAN_REGION_MARGIN = 0.15;

/**
 * Oblast frejma (u pikselima videa) koja odgovara okviru za nišanjenje. Video ispunjava prikaz kao
 * `object-fit: cover` (centriran, višak se odseca), a okvir je kvadrat u sredini prikaza.
 */
export const getScanRegion = (
  video: Size,
  view: Size,
  boxRatio = SCAN_BOX_RATIO,
): ScanRegion | null => {
  if (!video.width || !video.height || !view.width || !view.height) {
    return null;
  }
  const scale = Math.max(view.width / video.width, view.height / video.height);
  const boxInView = Math.min(view.width, view.height) * boxRatio;
  const side = Math.min(
    (boxInView * (1 + 2 * SCAN_REGION_MARGIN)) / scale,
    video.width,
    video.height,
  );
  const width = Math.round(side);
  const height = Math.round(side);
  return {
    x: Math.round((video.width - width) / 2),
    y: Math.round((video.height - height) / 2),
    width,
    height,
  };
};
