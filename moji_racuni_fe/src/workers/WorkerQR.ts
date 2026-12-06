import { prepareZXingModule } from "zxing-wasm/reader";
import wasmUrl from "zxing-wasm/reader/zxing_reader.wasm?url";
import { decodeQrCode } from "../lib/qrDecoder";

export type QrWorkerRequest = { image: ImageData };

export type QrWorkerResponse =
  | { type: "ready" }
  | { type: "result"; text: string | null }
  | { type: "error" };

const respond = (response: QrWorkerResponse) => postMessage(response);

// Biblioteka bi .wasm inače preuzela sa CDN-a; ovako ga servira aplikacija (fajl iz build-a).
// Preuzimanje počinje odmah, dok korisnik još odobrava kameru.
prepareZXingModule({
  overrides: {
    locateFile: (path: string, prefix: string) =>
      path.endsWith(".wasm") ? wasmUrl : prefix + path,
  },
  fireImmediately: true,
}).then(
  () => respond({ type: "ready" }),
  () => respond({ type: "error" }),
);

onmessage = async (e: MessageEvent<QrWorkerRequest>) => {
  try {
    respond({ type: "result", text: await decodeQrCode(e.data.image) });
  } catch {
    respond({ type: "error" });
  }
};
