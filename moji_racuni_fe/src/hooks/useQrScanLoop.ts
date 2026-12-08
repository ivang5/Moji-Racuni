import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type RefObject,
} from "react";
import { getScanRegion } from "@/lib/qrScanner";
import type { QrWorkerRequest, QrWorkerResponse } from "@/workers/WorkerQR";

/** Najmanji razmak između dva pokušaja (ms): nekoliko pokušaja u sekundi, bez trošenja baterije. */
const SCAN_INTERVAL_MS = 150;

type DecoderStatus = "loading" | "ready" | "error";

type UseQrScanLoopOptions = {
  /** Da li dekoder treba da postoji (false kada kamera sigurno neće raditi, npr. bez HTTPS-a). */
  enabled: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  /** Element u kome se video prikazuje (`object-fit: cover`), za preračunavanje okvira. */
  viewRef: RefObject<HTMLElement | null>;
  /** Da li se frejmovi trenutno dekodiraju (kamera radi, kod još nije prepoznat). */
  active: boolean;
  onText: (text: string) => void;
};

/**
 * Neprekidno dekodiranje QR koda iz videa: oblast okvira iz svakog novog frejma ide u Web Worker
 * (ZXing u WASM-u), najviše jedan frejm u isto vreme, pa dekodiranje ne koči prikaz.
 * Worker (i WASM) se učitava čim se skener otvori, dok se još čeka dozvola za kameru.
 */
const useQrScanLoop = ({
  enabled,
  videoRef,
  viewRef,
  active,
  onText,
}: UseQrScanLoopOptions) => {
  const [attempt, setAttempt] = useState(0);
  const [decoder, setDecoder] = useState<{
    attempt: number;
    status: DecoderStatus;
  } | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const resultHandlerRef = useRef<((text: string | null) => void) | null>(null);
  const handleText = useEffectEvent(onText);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const worker = new Worker(
      new URL("../workers/WorkerQR.ts", import.meta.url),
      {
        type: "module",
      },
    );
    workerRef.current = worker;
    const setStatus = (status: DecoderStatus) =>
      setDecoder({ attempt, status });
    worker.onmessage = (e: MessageEvent<QrWorkerResponse>) => {
      if (e.data.type === "result") {
        resultHandlerRef.current?.(e.data.text);
      } else {
        setStatus(e.data.type === "ready" ? "ready" : "error");
      }
    };
    worker.onerror = () => setStatus("error");
    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, [attempt, enabled]);

  const status: DecoderStatus =
    decoder?.attempt === attempt ? decoder.status : "loading";

  useEffect(() => {
    const worker = workerRef.current;
    if (!active || status !== "ready" || !worker) {
      return;
    }
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) {
      return;
    }
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let frameRequest: { video: HTMLVideoElement; handle: number } | null = null;
    let startedAt = 0;

    const capture = () => {
      frameRequest = null;
      if (stopped) {
        return;
      }
      const video = videoRef.current;
      const view = viewRef.current;
      const region =
        video && view
          ? getScanRegion(
              { width: video.videoWidth, height: video.videoHeight },
              { width: view.clientWidth, height: view.clientHeight },
            )
          : null;
      if (!video || !region) {
        // Video još nema frejm (ili prikaz nema veličinu)
        timer = setTimeout(waitForFrame, SCAN_INTERVAL_MS);
        return;
      }
      canvas.width = region.width;
      canvas.height = region.height;
      context.drawImage(
        video,
        region.x,
        region.y,
        region.width,
        region.height,
        0,
        0,
        region.width,
        region.height,
      );
      const image = context.getImageData(0, 0, region.width, region.height);
      startedAt = performance.now();
      const request: QrWorkerRequest = { image };
      worker.postMessage(request, [image.data.buffer]);
    };

    // Sledeći pokušaj čeka nov frejm (isti frejm bi dao isti rezultat)
    function waitForFrame() {
      const video = videoRef.current;
      if (video && typeof video.requestVideoFrameCallback === "function") {
        frameRequest = {
          video,
          handle: video.requestVideoFrameCallback(capture),
        };
      } else {
        capture();
      }
    }

    resultHandlerRef.current = (text) => {
      if (stopped) {
        return;
      }
      if (text) {
        handleText(text);
      }
      const elapsed = performance.now() - startedAt;
      timer = setTimeout(waitForFrame, Math.max(0, SCAN_INTERVAL_MS - elapsed));
    };
    waitForFrame();

    return () => {
      stopped = true;
      clearTimeout(timer);
      if (frameRequest) {
        frameRequest.video.cancelVideoFrameCallback(frameRequest.handle);
      }
      resultHandlerRef.current = null;
    };
  }, [active, status, videoRef, viewRef]);

  return { status, retry: () => setAttempt((value) => value + 1) };
};

export default useQrScanLoop;
