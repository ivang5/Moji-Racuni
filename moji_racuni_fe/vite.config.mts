/// <reference types="vitest/config" />
import { readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type ProxyOptions } from "vite";

// The app is also opened from other devices on the LAN (http://<ip>:3000),
// so the dev and preview servers listen on all interfaces.
const APP_PORT = 3000;

// `vite --mode https` (npm run dev:https / preview:https): local HTTPS, so that
// the camera also works on a phone in the LAN (browsers only allow it in a
// secure context). The page then calls the API on its own origin and the
// server forwards /api and /media to the backend: an https page must not
// call http://<ip>:8000 (mixed content).
const HTTPS_MODE = "https";

const readCertificateFile = (path: string) => {
  try {
    return readFileSync(path);
  } catch {
    throw new Error(
      `Sertifikat za HTTPS nije pronađen: ${path} (vidi "Kamera na telefonu" u README.md).`,
    );
  }
};

// The Host header stays as the browser sent it (no changeOrigin): the backend
// builds absolute URLs of company logos from it. X-Forwarded-Proto tells it
// that the page is on https (DJANGO_SECURE_PROXY_SSL_HEADER on the backend).
const backendProxy = (target: string): ProxyOptions => ({ target, xfwd: true });

export default defineConfig(({ command, mode, isPreview }) => {
  // Empty prefix: also read variables without the VITE_ prefix
  // (e.g. GENERATE_SOURCEMAP). Only VITE_* variables reach the client code.
  const env = loadEnv(mode, process.cwd(), "");
  const isHttps = mode === HTTPS_MODE;

  if (isHttps && env.VITE_API_BASE_URL) {
    throw new Error(
      "U HTTPS režimu API ide preko proxy-ja na istoj adresi, pa VITE_API_BASE_URL mora biti prazan.",
    );
  }

  // Only the dev and preview servers use the certificate (not the build)
  const https =
    isHttps && command === "serve"
      ? {
          cert: readCertificateFile(env.DEV_HTTPS_CERT || ".cert/cert.pem"),
          key: readCertificateFile(env.DEV_HTTPS_KEY || ".cert/key.pem"),
        }
      : undefined;
  const proxyTarget = env.DEV_API_PROXY_TARGET || "http://127.0.0.1:8000";
  const proxy = isHttps
    ? { "/api": backendProxy(proxyTarget), "/media": backendProxy(proxyTarget) }
    : undefined;

  // Only the dev server warns: a production build leaves the variable empty on
  // purpose (the reverse proxy serves the app and forwards /api and /media on
  // the same origin), and the preview server only serves an existing build.
  if (
    command === "serve" &&
    !isPreview &&
    !isHttps &&
    mode !== "test" &&
    !env.VITE_API_BASE_URL
  ) {
    console.warn(
      "VITE_API_BASE_URL nije podešen (vidi .env.example); API zahtevi idu na adresu sa koje je aplikacija učitana.",
    );
  }

  return {
    plugins: [
      react({
        // Components rendered inside the PDF web worker must not get the
        // Fast Refresh runtime, which needs `window`.
        exclude: [
          /\/node_modules\//,
          /\/src\/components\/(RenderPDF|Review)\.tsx$/,
        ],
      }),
      tailwindcss(),
    ],
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    // preview.https and preview.proxy default to the server values
    server: {
      host: true,
      port: APP_PORT,
      strictPort: true,
      https,
      proxy,
    },
    preview: {
      host: true,
      port: APP_PORT,
      strictPort: true,
    },
    build: {
      sourcemap: env.GENERATE_SOURCEMAP === "true",
      // Fonts are split into unicode-range subsets that the browser downloads
      // only when needed; inlining the small ones would put them all into the CSS.
      assetsInlineLimit: (filePath) =>
        /\.woff2?$/.test(filePath) ? false : undefined,
      rolldownOptions: {
        output: {
          // Libraries every page loads (React, and the UI primitives used by
          // the header and toasts) get their own chunks: they change rarely,
          // so the browser keeps them cached across app releases. Only list
          // libraries the entry chunk imports; a group would pull a lazily
          // loaded library into the initial download.
          codeSplitting: {
            groups: [
              {
                name: "react-vendor",
                test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              },
              {
                name: "ui-vendor",
                test: /node_modules[\\/](@base-ui|@floating-ui|cn|sonner)[\\/]/,
              },
            ],
          },
        },
      },
    },
    optimizeDeps: {
      // Only imported from web workers (PDF, QR scanner), which the dependency
      // scanner does not follow; without this the first visit to /statistika
      // or the first opening of the scanner triggers a re-optimization and a
      // full page reload in dev.
      include: ["@react-pdf/renderer", "zxing-wasm/reader"],
    },
    worker: {
      // The PDF worker is a module worker and lazy-loads the renderer,
      // which needs code splitting (not supported by the iife format).
      format: "es",
    },
    // Tests load the QR decoder's .wasm directly (`?inline`), without a server
    assetsInclude: mode === "test" ? ["**/*.wasm"] : undefined,
    test: {
      environment: "jsdom",
      setupFiles: ["./src/test/setup.ts"],
    },
  };
});
