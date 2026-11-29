// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { format, resolveConfig } from "prettier";
import { describe, expect, it } from "vitest";

const ROOT = resolve(__dirname, "../..");
const SCHEMA = resolve(ROOT, "../moji_racuni_be/openapi.yaml");
const GENERATED = resolve(ROOT, "src/types/openapi.gen.ts");

describe("openapi.gen.ts", () => {
  it("odgovara OpenAPI šemi BE-a (npm run gen:api)", async () => {
    const output = join(mkdtempSync(join(tmpdir(), "openapi-")), "openapi.ts");
    execFileSync(
      resolve(ROOT, "node_modules/.bin/openapi-typescript"),
      [SCHEMA, "-o", output],
      { stdio: "pipe" },
    );
    const options = await resolveConfig(GENERATED);
    const expected = await format(readFileSync(output, "utf8"), {
      ...options,
      filepath: GENERATED,
    });

    expect(readFileSync(GENERATED, "utf8")).toBe(expected);
  });
});
