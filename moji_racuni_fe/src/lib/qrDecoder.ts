import { readBarcodes, type ReaderOptions } from "zxing-wasm/reader";

/**
 * QR kod fiskalnog računa je gust (link od ~800 znakova, verzija ~20), pa se traži samo QR i samo
 * jedan kod; ZXing tada ne pokušava ostale formate. `Plain` vraća tekst bez dodatnih oznaka.
 */
const READER_OPTIONS: ReaderOptions = {
  formats: ["QRCode"],
  maxNumberOfSymbols: 1,
  textMode: "Plain",
};

/** Tekst prvog prepoznatog QR koda na slici, ili null. WASM mora biti pripremljen (`prepareZXingModule`). */
export const decodeQrCode = async (
  image: ImageData | Uint8Array,
): Promise<string | null> => {
  const [result] = await readBarcodes(image, READER_OPTIONS);
  return result?.isValid ? result.text : null;
};
