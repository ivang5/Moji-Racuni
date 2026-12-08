import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { Toaster } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/errors";
import ReceiptImportCard from "@/components/home/ReceiptImportCard";
import AuthContext, { type AuthContextValue } from "@/context/AuthContext";
import { NOT_RECEIPT_MESSAGE, PASTE_LINK_HINT } from "@/lib/qrScanner";
import { importReceipt } from "@/services/receiptService";
import type { ReceiptDetail } from "@/types/api";
import type { QrWorkerResponse } from "@/workers/WorkerQR";

vi.mock("@/services/receiptService", () => ({
  getReceipt: vi.fn(),
  importReceipt: vi.fn(),
  deleteReceipt: vi.fn(),
}));

/** Sintetički link (nije pravi račun). */
const LINK = "https://suf.purs.gov.rs/v/?vl=SINTETICKI-LINK";

const IMPORTED: ReceiptDetail = {
  id: 701,
  date: "2026-12-06T10:15:00+01:00",
  link: LINK,
  invoiceNumber: "ABCD1234-ABCD1234-102",
  totalPrice: 450,
  totalVat: 75,
  items: [],
  companyUnit: {
    id: 3,
    name: "Market Šumadija 2",
    address: "Kralja Petra I 5",
    place: "Beograd",
    municipality: "Stari grad",
    category: "Promet",
  },
  company: { tin: 900000001, name: "Market Šumadija", image: null },
};

/** Dekoder u worker-u: svaki frejm daje `FakeWorker.text` (null = na frejmu nema QR koda). */
class FakeWorker {
  static text: string | null = null;
  static fail = false;
  static instances: FakeWorker[] = [];
  onmessage: ((event: MessageEvent<QrWorkerResponse>) => void) | null = null;
  onerror: (() => void) | null = null;
  frames = 0;
  terminated = false;

  constructor() {
    FakeWorker.instances.push(this);
    const fail = FakeWorker.fail;
    queueMicrotask(() => this.emit({ type: fail ? "error" : "ready" }));
  }

  emit(data: QrWorkerResponse) {
    if (!this.terminated) {
      this.onmessage?.({ data } as MessageEvent<QrWorkerResponse>);
    }
  }

  postMessage() {
    this.frames += 1;
    const text = FakeWorker.text;
    queueMicrotask(() => this.emit({ type: "result", text }));
  }

  terminate() {
    this.terminated = true;
  }
}

type FakeTrack = {
  readyState: "live" | "ended";
  stop: () => void;
  getCapabilities: () => Record<string, unknown>;
  getSettings: () => { deviceId: string };
  applyConstraints: ReturnType<typeof vi.fn>;
};

let tracks: FakeTrack[];
let capabilities: Record<string, unknown>;
const getUserMedia = vi.fn();
const enumerateDevices = vi.fn();

const createStream = (constraints?: MediaStreamConstraints) => {
  const video = constraints?.video as MediaTrackConstraints | undefined;
  const deviceId =
    (video?.deviceId as { exact: string } | undefined)?.exact ?? "kamera-1";
  const track: FakeTrack = {
    readyState: "live",
    stop: () => {
      track.readyState = "ended";
    },
    getCapabilities: () => capabilities,
    getSettings: () => ({ deviceId }),
    applyConstraints: vi.fn(async () => undefined),
  };
  tracks.push(track);
  return {
    getTracks: () => [track],
    getVideoTracks: () => [track],
  } as unknown as MediaStream;
};

let visibility: DocumentVisibilityState = "visible";
const setVisibility = (state: DocumentVisibilityState) => {
  visibility = state;
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
};

const renderCard = () => {
  const auth: AuthContextValue = {
    user: {
      user_id: "7",
      username: "qa_korisnik",
      role: "REGULAR",
      exp: 0,
      iat: 0,
    },
    loggedOut: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  };
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={auth}>
        <MemoryRouter>
          <ReceiptImportCard />
          <Toaster theme="light" />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
};

const openScanner = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Skeniraj QR kod" }));
  // Skener se učitava lenjo
  return screen.findByRole(
    "dialog",
    { name: "Skeniranje QR koda" },
    { timeout: 3000 },
  );
};

const allTracksEnded = () =>
  tracks.length > 0 && tracks.every((track) => track.readyState === "ended");

beforeEach(() => {
  tracks = [];
  capabilities = {};
  visibility = "visible";
  FakeWorker.text = null;
  FakeWorker.fail = false;
  FakeWorker.instances = [];
  vi.stubGlobal("Worker", FakeWorker);
  vi.stubGlobal("isSecureContext", true);
  getUserMedia.mockImplementation(async (constraints) =>
    createStream(constraints),
  );
  enumerateDevices.mockResolvedValue([]);
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia, enumerateDevices },
  });
  vi.spyOn(document, "visibilityState", "get").mockImplementation(
    () => visibility,
  );
  // jsdom ne reprodukuje video i ne crta na canvas-u
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.spyOn(HTMLVideoElement.prototype, "videoWidth", "get").mockReturnValue(
    1280,
  );
  vi.spyOn(HTMLVideoElement.prototype, "videoHeight", "get").mockReturnValue(
    720,
  );
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(640);
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(480);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage: vi.fn(),
    getImageData: () => ({
      data: new Uint8ClampedArray(4),
      width: 1,
      height: 1,
    }),
  } as unknown as CanvasRenderingContext2D);
});

afterEach(() => {
  // Skener se uklanja pre vraćanja stub-ova, da njegovi efekti ne bi radili sa pravim jsdom API-jem
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: undefined,
  });
});

describe("skeniranje QR koda", () => {
  it("prepoznat link računa šalje se istim tokom kao nalepljen, a kamera se gasi", async () => {
    vi.mocked(importReceipt).mockResolvedValue(IMPORTED);
    FakeWorker.text = LINK;
    renderCard();

    await openScanner();

    await waitFor(() => expect(importReceipt).toHaveBeenCalledTimes(1));
    expect(vi.mocked(importReceipt).mock.calls[0]![0]).toBe(LINK);
    expect(await screen.findByText("Račun je uspešno dodat.")).toBeVisible();
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Skeniranje QR koda" }),
      ).not.toBeInTheDocument(),
    );
    expect(allTracksEnded()).toBe(true);
    // Fokus posle zatvaranja ide na polje za link
    await waitFor(() =>
      expect(screen.getByLabelText("Link fiskalnog računa")).toHaveFocus(),
    );
    // Kamera se traži zadnja i u većoj rezoluciji (gust QR kod)
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: false,
      video: expect.objectContaining({
        facingMode: { ideal: "environment" },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      }),
    });
  });

  it("greška linka sa BE-a (već unet račun) ide uz polje, kao kod lepljenja", async () => {
    vi.mocked(importReceipt).mockRejectedValue(
      new ApiError("duplikat", { code: "DUPLICATE", status: 409 }),
    );
    FakeWorker.text = LINK;
    renderCard();

    await openScanner();

    expect(
      await screen.findByText("Ovaj račun ste već uneli!"),
    ).toBeInTheDocument();
    const input = screen.getByLabelText("Link fiskalnog računa");
    expect(input).toHaveValue(LINK);
    await waitFor(() => expect(input).toHaveFocus());
  });

  it("QR kod koji nije sa računa daje poruku, ne šalje zahtev i skeniranje se nastavlja", async () => {
    vi.mocked(importReceipt).mockResolvedValue(IMPORTED);
    FakeWorker.text = "https://example.com/neki-drugi-qr";
    renderCard();

    const dialog = await openScanner();

    const status = await within(dialog).findByRole(
      "status",
      {},
      { timeout: 3000 },
    );
    await waitFor(() => expect(status).toHaveTextContent(NOT_RECEIPT_MESSAGE));
    const worker = FakeWorker.instances.at(-1)!;
    const frames = worker.frames;
    await waitFor(() => expect(worker.frames).toBeGreaterThan(frames + 2));
    expect(importReceipt).not.toHaveBeenCalled();
    // Isti kod u narednim frejmovima: poruka je i dalje jedna
    expect(within(dialog).getAllByText(NOT_RECEIPT_MESSAGE)).toHaveLength(2); // vidljiva + najava

    // Skeniranje i dalje radi: sledeći kod je sa računa
    FakeWorker.text = LINK;
    await waitFor(() => expect(importReceipt).toHaveBeenCalledTimes(1));
    expect(vi.mocked(importReceipt).mock.calls[0]![0]).toBe(LINK);
  });

  it("bez HTTPS-a skener objašnjava zašto ne radi i ne traži kameru", async () => {
    vi.stubGlobal("isSecureContext", false);
    renderCard();

    const dialog = await openScanner();

    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent("Skeniranje radi samo preko HTTPS veze");
    expect(alert).toHaveTextContent(PASTE_LINK_HINT);
    expect(
      within(dialog).queryByRole("button", { name: "Pokušaj ponovo" }),
    ).not.toBeInTheDocument();
    expect(getUserMedia).not.toHaveBeenCalled();
    // Dekoder (WASM) se tada ni ne učitava
    expect(FakeWorker.instances).toHaveLength(0);
  });

  it.each([
    ["NotAllowedError", "Pristup kameri nije dozvoljen"],
    ["NotFoundError", "Kamera nije pronađena"],
    ["NotReadableError", "Kamera je zauzeta"],
    ["TypeError", "Kamera ne može da se pokrene"],
  ])("greška kamere %s -> „%s”, pa ponovni pokušaj", async (name, title) => {
    getUserMedia.mockRejectedValueOnce(new DOMException("", name));
    renderCard();

    const dialog = await openScanner();

    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent(title);
    expect(alert).toHaveTextContent(PASTE_LINK_HINT);

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Pokušaj ponovo" }),
    );
    expect(
      await within(dialog).findByLabelText("Prikaz kamere"),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
    expect(getUserMedia).toHaveBeenCalledTimes(2);
  });

  it("dekoder koji ne može da se učita daje poruku, a novi pokušaj pravi nov worker", async () => {
    FakeWorker.fail = true;
    renderCard();

    const dialog = await openScanner();

    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent("Skener ne može da se učita");
    FakeWorker.fail = false;
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Pokušaj ponovo" }),
    );
    await waitFor(() =>
      expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument(),
    );
    expect(FakeWorker.instances).toHaveLength(2);
    expect(FakeWorker.instances[0]!.terminated).toBe(true);
  });

  it("kamera se gasi pri zatvaranju skenera", async () => {
    renderCard();

    const dialog = await openScanner();
    await waitFor(() => expect(tracks).toHaveLength(1));

    fireEvent.click(within(dialog).getByRole("button", { name: "Zatvori" }));

    await waitFor(() => expect(allTracksEnded()).toBe(true));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Skeniranje QR koda" }),
      ).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(FakeWorker.instances.every((worker) => worker.terminated)).toBe(
        true,
      ),
    );
  });

  it("kamera se gasi pri unmount-u", async () => {
    const { unmount } = renderCard();

    await openScanner();
    await waitFor(() => expect(tracks).toHaveLength(1));
    unmount();

    expect(allTracksEnded()).toBe(true);
  });

  it("kamera se gasi dok je tab skriven i ponovo pali po povratku", async () => {
    renderCard();

    await openScanner();
    await waitFor(() => expect(tracks).toHaveLength(1));

    setVisibility("hidden");
    expect(allTracksEnded()).toBe(true);

    setVisibility("visible");
    await waitFor(() => expect(tracks).toHaveLength(2));
    expect(tracks[1]!.readyState).toBe("live");
  });

  it("lampa i izbor kamere se nude samo kada ih uređaj ima", async () => {
    capabilities = { torch: true };
    enumerateDevices.mockResolvedValue([
      { kind: "videoinput", deviceId: "kamera-1", label: "Zadnja kamera" },
      { kind: "videoinput", deviceId: "kamera-2", label: "Prednja kamera" },
      { kind: "audioinput", deviceId: "mikrofon", label: "Mikrofon" },
    ]);
    renderCard();

    const dialog = await openScanner();

    const torch = await within(dialog).findByRole("button", { name: "Lampa" });
    expect(torch).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(torch);
    await waitFor(() => expect(torch).toHaveAttribute("aria-pressed", "true"));
    expect(tracks[0]!.applyConstraints).toHaveBeenCalledWith({
      advanced: [{ torch: true }],
    });

    const select = within(dialog).getByRole("combobox", { name: "Kamera" });
    expect(select).toHaveTextContent("Zadnja kamera");
    fireEvent.click(select);
    fireEvent.keyDown(
      await screen.findByRole("option", { name: "Prednja kamera" }),
      { key: "Enter" },
    );

    await waitFor(() => expect(tracks).toHaveLength(2));
    expect(tracks[0]!.readyState).toBe("ended");
    expect(getUserMedia).toHaveBeenLastCalledWith({
      audio: false,
      video: expect.objectContaining({ deviceId: { exact: "kamera-2" } }),
    });
  });

  it("bez lampe i sa jednom kamerom nema dodatnih kontrola", async () => {
    enumerateDevices.mockResolvedValue([
      { kind: "videoinput", deviceId: "kamera-1", label: "Kamera" },
    ]);
    renderCard();

    const dialog = await openScanner();
    await waitFor(() => expect(tracks).toHaveLength(1));
    await waitFor(() => expect(enumerateDevices).toHaveBeenCalled());

    expect(
      within(dialog).queryByRole("button", { name: "Lampa" }),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).queryByRole("combobox", { name: "Kamera" }),
    ).not.toBeInTheDocument();
  });
});
