import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getCameraErrorProblem,
  getCameraSupportProblem,
  getScanRegion,
  parseScannedReceiptLink,
} from "@/lib/qrScanner";

const LINK = "https://suf.purs.gov.rs/v/?vl=SINTETICKI-LINK";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getCameraSupportProblem", () => {
  it("bez secure context-a (http://<ip>) kamera nije dostupna", () => {
    vi.stubGlobal("isSecureContext", false);
    expect(getCameraSupportProblem()).toBe("insecure");
  });

  it("browser bez mediaDevices ne podržava kameru", () => {
    vi.stubGlobal("isSecureContext", true);
    vi.stubGlobal("navigator", { mediaDevices: undefined });
    expect(getCameraSupportProblem()).toBe("unsupported");
  });

  it("secure context sa getUserMedia je u redu", () => {
    vi.stubGlobal("isSecureContext", true);
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: vi.fn() } });
    expect(getCameraSupportProblem()).toBeNull();
  });
});

describe("getCameraErrorProblem", () => {
  it.each([
    ["NotAllowedError", "denied"],
    ["SecurityError", "denied"],
    ["NotFoundError", "notFound"],
    ["OverconstrainedError", "notFound"],
    ["NotReadableError", "busy"],
    ["AbortError", "busy"],
    ["TypeError", "unknown"],
  ])("%s -> %s", (name, problem) => {
    expect(getCameraErrorProblem(new DOMException("", name))).toBe(problem);
  });

  it("nepoznata vrednost -> unknown", () => {
    expect(getCameraErrorProblem("greška")).toBe("unknown");
  });
});

describe("parseScannedReceiptLink", () => {
  it("prihvata link fiskalnog računa (bez razmaka sa krajeva)", () => {
    expect(parseScannedReceiptLink(LINK)).toBe(LINK);
    expect(parseScannedReceiptLink(` ${LINK}\n`)).toBe(LINK);
  });

  it.each([
    "https://example.com/neki-drugi-qr",
    "http://suf.purs.gov.rs/v/?vl=SINTETICKI-LINK",
    "https://suf.purs.gov.rs/drugo/?vl=X",
    "Običan tekst",
    "",
  ])("odbija tekst koji nije link računa: %j", (text) => {
    expect(parseScannedReceiptLink(text)).toBeNull();
  });
});

describe("getScanRegion", () => {
  it("prikaz istog oblika kao video: okvir + margina, centrirano", () => {
    // 1920×1080 u prikazu 640×360 (razmera 3): okvir 0,7 × 360 = 252 px, sa marginom 327,6 px
    expect(
      getScanRegion({ width: 1920, height: 1080 }, { width: 640, height: 360 }),
    ).toEqual({ x: 469, y: 49, width: 983, height: 983 });
  });

  it("vodoravan video u uspravnom prikazu (cover odseca levo i desno)", () => {
    // Razmera = max(390/1920, 700/1080) ≈ 0,648; okvir 273 px -> 421 px videa, sa marginom ~548
    const region = getScanRegion(
      { width: 1920, height: 1080 },
      { width: 390, height: 700 },
    );
    expect(region).toEqual({ x: 686, y: 266, width: 548, height: 548 });
  });

  it("oblast nikad nije veća od frejma", () => {
    expect(
      getScanRegion(
        { width: 640, height: 480 },
        { width: 640, height: 480 },
        1,
      ),
    ).toEqual({ x: 80, y: 0, width: 480, height: 480 });
  });

  it("bez veličine videa ili prikaza nema oblasti", () => {
    expect(
      getScanRegion({ width: 0, height: 0 }, { width: 640, height: 480 }),
    ).toBeNull();
    expect(
      getScanRegion({ width: 1280, height: 720 }, { width: 0, height: 0 }),
    ).toBeNull();
  });
});
