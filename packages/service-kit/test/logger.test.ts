import { describe, expect, it } from "vitest";
import { serializeError } from "../src/logger";

const queryError = () => {
  const cause = Object.assign(new Error("duplicate key value"), {
    code: "23505",
    detail: "Key (nik)=(3171012345678901) already exists.",
  });
  return Object.assign(
    new Error(
      'Failed query: update "profil_member" set "catatan" = $1, "nik" = $2\nparams: baris satu\nbaris dua,3171012345678901',
      { cause },
    ),
    { params: ["baris satu\nbaris dua", "3171012345678901"] },
  );
};

describe("serializeError", () => {
  it("keeps the query and codes but drops the values a driver echoes", () => {
    const logged = JSON.stringify(serializeError(queryError()));

    expect(logged).not.toContain("3171012345678901");
    expect(logged).not.toContain("baris dua");
    expect(logged).toContain("    at ");
    expect(logged).toContain("Failed query");
    expect(logged).toContain("23505");
  });
});
