import { describe, expect, it } from "vitest";
import {
  MAX_UPLOAD_BYTES,
  identifyUploadKind,
  validateUpload,
  validateUploadMetadata,
  type UploadCandidate,
} from "./uploads";

const signatures = {
  jpeg: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
  png: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  webp: new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x08, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
  ]),
  pdf: new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]),
};

function candidate(
  name: string,
  type: string,
  bytes: Uint8Array,
  size = bytes.length,
): UploadCandidate {
  return { name, type, size, bytes };
}

describe("upload validation", () => {
  it.each([
    ["portrait.jpg", "image/jpeg", signatures.jpeg, "jpeg"],
    ["portrait.jpeg", "image/jpeg", signatures.jpeg, "jpeg"],
    ["map.PNG", "image/png", signatures.png, "png"],
    ["location.webp", "image/webp", signatures.webp, "webp"],
    ["handout.pdf", "application/pdf", signatures.pdf, "pdf"],
  ] as const)("accepts %s", async (name, type, bytes, kind) => {
    const result = await validateUpload(candidate(name, type, bytes));

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.kind).toBe(kind);
    }
  });

  it("accepts a generic browser MIME only after matching magic bytes", async () => {
    const result = await validateUpload(
      candidate("handout.pdf", "application/octet-stream", signatures.pdf),
    );

    expect(result).toMatchObject({
      ok: true,
      value: { kind: "pdf", mimeType: "application/pdf" },
    });
  });

  it("allows exactly 10 MB and rejects anything larger", () => {
    expect(
      validateUploadMetadata(candidate("map.png", "image/png", signatures.png, MAX_UPLOAD_BYTES)),
    ).toEqual([]);
    expect(
      validateUploadMetadata(
        candidate("map.png", "image/png", signatures.png, MAX_UPLOAD_BYTES + 1),
      ),
    ).toContainEqual(expect.objectContaining({ code: "too_large" }));
  });

  it("rejects empty files and unsupported extensions", () => {
    expect(validateUploadMetadata(candidate("empty.png", "image/png", signatures.png, 0))).toContainEqual(
      expect.objectContaining({ code: "empty_file" }),
    );
    expect(validateUploadMetadata(candidate("notes.txt", "text/plain", signatures.pdf))).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "unsupported_extension" }),
        expect.objectContaining({ code: "unsupported_type" }),
      ]),
    );
  });

  it("rejects MIME and extension mismatches", () => {
    expect(
      validateUploadMetadata(candidate("portrait.jpg", "image/png", signatures.png)),
    ).toContainEqual(expect.objectContaining({ code: "type_mismatch" }));
  });

  it("rejects executable double extensions even with valid PDF bytes", async () => {
    const result = await validateUpload(
      candidate("court-ledger.exe.pdf", "application/pdf", signatures.pdf),
    );

    expect(result).toEqual({
      ok: false,
      issues: [
        {
          code: "dangerous_extension",
          message: "Executable or active-content files are not allowed.",
        },
      ],
    });
  });

  it("rejects a renamed executable by its signature", async () => {
    const result = await validateUpload(
      candidate("definitely-a-portrait.jpg", "image/jpeg", new Uint8Array([0x4d, 0x5a, 0x90, 0x00])),
    );

    expect(result).toMatchObject({
      ok: false,
      issues: [{ code: "unrecognized_content" }],
    });
  });

  it("rejects valid content whose signature does not match its extension", async () => {
    const result = await validateUpload(
      candidate("portrait.jpg", "image/jpeg", signatures.png),
    );

    expect(result).toMatchObject({
      ok: false,
      issues: [{ code: "signature_mismatch" }],
    });
  });

  it("recognizes only the supported signatures", () => {
    expect(identifyUploadKind(signatures.webp)).toBe("webp");
    expect(identifyUploadKind(new Uint8Array([0x4d, 0x5a]))).toBeNull();
  });
});
