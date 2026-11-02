import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const composeFile = new URL("../../../docker-compose.yml", import.meta.url);
const gitignoreFile = new URL("../../../.gitignore", import.meta.url);

describe("fake GCS development storage", () => {
  it("writes uploaded objects to the bind-mounted data directory", async () => {
    const compose = await readFile(composeFile, "utf8");
    const gcsService = compose.slice(
      compose.indexOf("  gcs:"),
      compose.indexOf("\n  # Optional"),
    );

    expect(gcsService).toContain("./docker/gcs-data:/data");
    expect(gcsService).toMatch(/"-filesystem-root",\s*"\/data"/);
    expect(gcsService).not.toMatch(/"-data",\s*"\/data"/);
  });

  it("keeps persisted emulator objects out of Git", async () => {
    const gitignore = await readFile(gitignoreFile, "utf8");

    expect(gitignore).toContain("/docker/gcs-data/*");
    expect(gitignore).toContain(
      "!/docker/gcs-data/lh-dev-documents/.gitkeep",
    );
  });
});
