import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  CircleAlertIcon,
  CircleCheckIcon,
  FlashlightIcon,
  FlashlightOffIcon,
  RotateCcwIcon,
  SwitchCameraIcon,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Toggle } from "@/components/ui/toggle";
import useCamera from "@/hooks/useCamera";
import useQrScanLoop from "@/hooks/useQrScanLoop";
import {
  DETECTED_MESSAGE,
  NOT_RECEIPT_MESSAGE,
  PASTE_LINK_HINT,
  SCANNER_PROBLEM_MESSAGES,
  parseScannedReceiptLink,
  type ScannerProblem,
} from "@/lib/qrScanner";

/** Koliko dugo poruka o pogrešnom QR kodu ostaje posle poslednjeg viđenja tog koda (ms). */
const NOT_RECEIPT_MESSAGE_MS = 2500;
/** Koliko dugo se vidi zeleni okvir pre zatvaranja skenera (ms). */
const DETECTED_DELAY_MS = 300;

const CAMERA_SELECT_ID = "skener-kamera";

type QrScannerProps = {
  /** Da li je skener otvoren (kamera se gasi čim počne zatvaranje). */
  active: boolean;
  /** Prepoznat link fiskalnog računa. */
  onScan: (link: string) => void;
};

const ScannerProblemAlert = ({
  problem,
  onRetry,
}: {
  problem: ScannerProblem;
  onRetry: () => void;
}) => {
  const { title, description, canRetry } = SCANNER_PROBLEM_MESSAGES[problem];
  return (
    <div className="flex flex-1 flex-col justify-center gap-4 p-4 md:p-6 md:pt-0">
      <Alert variant="destructive">
        <CircleAlertIcon />
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription>
          <p>{description}</p>
          <p>{PASTE_LINK_HINT}</p>
        </AlertDescription>
      </Alert>
      {canRetry && (
        <Button variant="outline" className="self-start" onClick={onRetry}>
          <RotateCcwIcon data-icon="inline-start" />
          Pokušaj ponovo
        </Button>
      )}
    </div>
  );
};

const QrScanner = ({ active, onScan }: QrScannerProps) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const viewRef = useRef<HTMLDivElement | null>(null);
  const notReceiptTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [detectedLink, setDetectedLink] = useState<string | null>(null);
  const [notReceiptText, setNotReceiptText] = useState<string | null>(null);

  const camera = useCamera({ enabled: active && !detectedLink, deviceId });
  const stream = camera.state.status === "active" ? camera.state.stream : null;

  const handleText = (text: string) => {
    const link = parseScannedReceiptLink(text);
    if (link) {
      // Poslednji frejm ostaje na ekranu dok se kamera gasi
      videoRef.current?.pause();
      if (typeof navigator.vibrate === "function") {
        navigator.vibrate(100);
      }
      setNotReceiptText(null);
      setDetectedLink(link);
      return;
    }
    // Isti kod u narednim frejmovima ne menja stanje, pa se poruka ne najavljuje ponovo
    setNotReceiptText(text);
    clearTimeout(notReceiptTimerRef.current);
    notReceiptTimerRef.current = setTimeout(
      () => setNotReceiptText(null),
      NOT_RECEIPT_MESSAGE_MS,
    );
  };

  const decoder = useQrScanLoop({
    // Bez HTTPS-a ili podrške za kameru WASM se ne preuzima uzalud
    enabled: !(
      camera.state.status === "error" &&
      !SCANNER_PROBLEM_MESSAGES[camera.state.problem].canRetry
    ),
    videoRef,
    viewRef,
    active: stream !== null && !detectedLink,
    onText: handleText,
  });

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !stream) {
      return;
    }
    video.srcObject = stream;
    // Autoplay može da bude odbijen (npr. režim uštede energije); prikaz tada čeka sledeći pokušaj
    video.play().catch(() => undefined);
  }, [stream]);

  const submitDetected = useEffectEvent((link: string) => onScan(link));
  useEffect(() => {
    if (!detectedLink || !active) {
      return;
    }
    const timer = setTimeout(
      () => submitDetected(detectedLink),
      DETECTED_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [detectedLink, active]);

  useEffect(() => () => clearTimeout(notReceiptTimerRef.current), []);

  let problem: ScannerProblem | null = null;
  let retry = camera.retry;
  if (camera.state.status === "error") {
    problem = camera.state.problem;
  } else if (decoder.status === "error") {
    problem = "decoder";
    retry = decoder.retry;
  }

  let announcement = "";
  if (detectedLink) {
    announcement = DETECTED_MESSAGE;
  } else if (notReceiptText) {
    announcement = NOT_RECEIPT_MESSAGE;
  }

  const showCameraSelect = stream !== null && camera.devices.length > 1;
  const showControls =
    !detectedLink && (camera.torch.supported || showCameraSelect);
  const selectedDeviceId = deviceId ?? camera.activeDeviceId;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {problem ? (
        <ScannerProblemAlert
          problem={problem}
          onRetry={() => {
            setNotReceiptText(null);
            retry();
          }}
        />
      ) : (
        <div
          ref={viewRef}
          className="@container-size relative min-h-0 flex-1 overflow-hidden bg-black md:aspect-[4/3] md:flex-none"
        >
          <video
            ref={videoRef}
            aria-label="Prikaz kamere"
            className="absolute inset-0 size-full object-cover"
            playsInline
            muted
            autoPlay
          />
          {stream && (
            // Okvir za nišanjenje; ista veličina kao SCAN_BOX_RATIO u lib/qrScanner.ts
            <div
              aria-hidden="true"
              data-detected={detectedLink ? "" : undefined}
              className="absolute inset-0 m-auto flex size-[70cqmin] items-center justify-center rounded-2xl border-[3px] border-white/90 shadow-[0_0_0_100vmax_rgb(0_0_0/0.45)] transition-colors data-detected:border-emerald-400"
            >
              {detectedLink && (
                <CircleCheckIcon className="size-16 rounded-full bg-black/50 text-emerald-400" />
              )}
            </div>
          )}
          {(!stream || decoder.status === "loading") && !detectedLink && (
            <div className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-white">
              <Spinner aria-hidden="true" className="size-5" />
              {stream ? "Priprema skenera…" : "Pokretanje kamere…"}
            </div>
          )}
          {notReceiptText && (
            <p
              aria-hidden="true"
              className="absolute inset-x-4 bottom-4 mx-auto w-fit rounded-lg bg-black/75 px-3 py-2 text-center text-sm font-medium text-white"
            >
              {NOT_RECEIPT_MESSAGE}
            </p>
          )}
        </div>
      )}
      <p role="status" className="sr-only">
        {announcement}
      </p>
      {showControls && (
        <div className="flex flex-wrap items-center gap-2 p-4 md:px-6">
          {camera.torch.supported && (
            <Toggle
              variant="outline"
              pressed={camera.torch.on}
              onPressedChange={(on) => void camera.torch.set(on)}
              className="max-md:border-white/40 max-md:text-white max-md:hover:bg-white/15 max-md:hover:text-white max-md:aria-pressed:bg-white/25"
            >
              {camera.torch.on ? <FlashlightIcon /> : <FlashlightOffIcon />}
              Lampa
            </Toggle>
          )}
          {showCameraSelect && (
            <Select
              items={camera.devices.map((device) => ({
                value: device.deviceId,
                label: device.label,
              }))}
              value={selectedDeviceId}
              onValueChange={(next) => {
                if (next !== null) {
                  setNotReceiptText(null);
                  setDeviceId(next);
                }
              }}
            >
              <SelectTrigger
                id={CAMERA_SELECT_ID}
                aria-label="Kamera"
                className="min-w-0 flex-1 max-md:border-white/40 max-md:bg-transparent max-md:text-white md:max-w-72"
              >
                <SwitchCameraIcon aria-hidden="true" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                {camera.devices.map((device) => (
                  <SelectItem key={device.deviceId} value={device.deviceId}>
                    {device.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      )}
    </div>
  );
};

export default QrScanner;
