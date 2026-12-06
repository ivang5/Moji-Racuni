// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { prepareZXingModule } from "zxing-wasm/reader";
import wasmDataUrl from "zxing-wasm/reader/zxing_reader.wasm?inline";
import { decodeQrCode } from "@/lib/qrDecoder";
import qrPngDataUrl from "@/test/fixtures/racun-qr.png?inline";
import qrText from "@/test/fixtures/racun-qr.txt?raw";

/** `data:` URL (Vite `?inline`) -> bajtovi. */
const toBytes = (dataUrl: string) =>
  Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(",") + 1)), (char) =>
    char.charCodeAt(0),
  );

describe("decodeQrCode", () => {
  beforeAll(async () => {
    // U testu se WASM ne preuzima, nego se daje direktno
    await prepareZXingModule({
      overrides: { wasmBinary: toBytes(wasmDataUrl).buffer },
      fireImmediately: true,
    });
  });

  it("čita gust QR kod računa (sintetički link od ~800 znakova, zarotiran i zamućen)", async () => {
    expect(await decodeQrCode(toBytes(qrPngDataUrl))).toBe(qrText.trim());
  });

  it("vraća null kada na slici nema QR koda", async () => {
    // 1×1 PNG bez koda
    const empty = toBytes(
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==",
    );
    expect(await decodeQrCode(empty)).toBeNull();
  });
});
