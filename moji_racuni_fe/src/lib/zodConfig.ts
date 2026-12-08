import { z } from "zod";

// Zod probes `new Function` to compile faster parsers. The production
// Content-Security-Policy forbids eval, and the browser reports the probe as a
// violation even though zod then falls back to its regular parser. The probe
// result is cached on first use, so this module is imported before any other.
z.config({ jitless: true });
