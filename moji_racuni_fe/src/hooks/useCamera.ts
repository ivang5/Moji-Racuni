import { useEffect, useState, useSyncExternalStore } from "react";
import {
  getCameraErrorProblem,
  getCameraSupportProblem,
  type ScannerProblem,
} from "@/lib/qrScanner";

// Lampa i režim fokusa nisu u TypeScript DOM tipovima (Image Capture specifikacija)
type CameraCapabilities = MediaTrackCapabilities & {
  torch?: boolean;
  focusMode?: string[];
};
type CameraConstraintSet = MediaTrackConstraintSet & {
  torch?: boolean;
  focusMode?: string;
};

export type CameraDevice = { deviceId: string; label: string };

type CameraSession = {
  /** Zahtev kome rezultat pripada (kamera + pokušaj). */
  key: string;
  stream: MediaStream | null;
  problem: ScannerProblem | null;
  torchSupported: boolean;
};

export type CameraState =
  | { status: "idle" | "starting" }
  | { status: "active"; stream: MediaStream }
  | { status: "error"; problem: ScannerProblem };

/**
 * Gust QR kod računa traži veću rezoluciju: u 720p se kod sa malo piksela po modulu ne čita.
 * Bez izabrane kamere traži se zadnja (`ideal`, pa radi i na uređaju koji ima samo prednju).
 */
const getVideoConstraints = (
  deviceId: string | null,
): MediaTrackConstraints => ({
  ...(deviceId
    ? { deviceId: { exact: deviceId } }
    : { facingMode: { ideal: "environment" } }),
  width: { ideal: 1920 },
  height: { ideal: 1080 },
});

const getCapabilities = (track: MediaStreamTrack | undefined) =>
  track?.getCapabilities?.() as CameraCapabilities | undefined;

const applyAdvanced = (track: MediaStreamTrack, set: CameraConstraintSet) =>
  track.applyConstraints({ advanced: [set] });

const stopStream = (stream: MediaStream) => {
  for (const track of stream.getTracks()) {
    track.stop();
  }
};

const listCameras = async (): Promise<CameraDevice[]> => {
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices
    .filter((device) => device.kind === "videoinput" && device.deviceId)
    .map((device, index) => ({
      deviceId: device.deviceId,
      label: device.label || `Kamera ${index + 1}`,
    }));
};

const subscribeVisibility = (onChange: () => void) => {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
};
const isDocumentVisible = () => document.visibilityState !== "hidden";

type UseCameraOptions = {
  enabled: boolean;
  /** Izabrana kamera; null = zadnja kamera po izboru browser-a. */
  deviceId: string | null;
};

/**
 * Kamera za skener: pali se dok je `enabled`, a gasi (svi track-ovi) kada `enabled` postane false,
 * pri unmount-u i dok je tab skriven; kada se korisnik vrati na tab, pali se ponovo.
 */
const useCamera = ({ enabled, deviceId }: UseCameraOptions) => {
  const visible = useSyncExternalStore(subscribeVisibility, isDocumentVisible);
  const [attempt, setAttempt] = useState(0);
  const [session, setSession] = useState<CameraSession | null>(null);
  const [devices, setDevices] = useState<CameraDevice[]>([]);
  const [torchOn, setTorchOn] = useState(false);

  const supportProblem = enabled ? getCameraSupportProblem() : null;
  const running = enabled && visible && supportProblem === null;
  const key = `${deviceId ?? ""}|${attempt}`;

  useEffect(() => {
    if (!running) {
      return;
    }
    let cancelled = false;
    let stream: MediaStream | null = null;

    const start = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: getVideoConstraints(deviceId),
          audio: false,
        });
      } catch (error) {
        if (!cancelled) {
          setSession({
            key,
            stream: null,
            problem: getCameraErrorProblem(error),
            torchSupported: false,
          });
        }
        return;
      }
      if (cancelled) {
        stopStream(stream);
        return;
      }
      const [track] = stream.getVideoTracks();
      const capabilities = getCapabilities(track);
      if (track && capabilities?.focusMode?.includes("continuous")) {
        // Neprekidni autofokus: bez njega neki telefoni ostanu izoštreni na daljinu
        await applyAdvanced(track, { focusMode: "continuous" }).catch(
          () => undefined,
        );
      }
      // Nazivi kamera su dostupni tek posle dozvole
      const cameras = await listCameras().catch(() => []);
      if (cancelled) {
        return;
      }
      setDevices(cameras);
      setSession({
        key,
        stream,
        problem: null,
        torchSupported: capabilities?.torch === true,
      });
    };
    void start();

    return () => {
      cancelled = true;
      if (stream) {
        stopStream(stream);
      }
      setSession(null);
      setTorchOn(false);
    };
  }, [running, key, deviceId]);

  let state: CameraState;
  if (!enabled) {
    state = { status: "idle" };
  } else if (supportProblem) {
    state = { status: "error", problem: supportProblem };
  } else if (session?.key === key && session.problem) {
    state = { status: "error", problem: session.problem };
  } else if (session?.key === key && session.stream) {
    state = { status: "active", stream: session.stream };
  } else {
    state = { status: "starting" };
  }

  const activeTrack =
    state.status === "active" ? state.stream.getVideoTracks()[0] : undefined;

  const setTorch = async (on: boolean) => {
    if (!activeTrack) {
      return;
    }
    try {
      await applyAdvanced(activeTrack, { torch: on });
      setTorchOn(on);
    } catch {
      // Uređaj je prijavio lampu, ali je nije uključio; dugme ostaje u prethodnom stanju
    }
  };

  return {
    state,
    devices,
    /** Kamera koja je trenutno uključena. */
    activeDeviceId: activeTrack?.getSettings().deviceId ?? null,
    torch: {
      supported: state.status === "active" && !!session?.torchSupported,
      on: torchOn,
      set: setTorch,
    },
    retry: () => setAttempt((value) => value + 1),
  };
};

export default useCamera;
