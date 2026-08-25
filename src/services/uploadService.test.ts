import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_CHRONICLE_ID, DEMO_USER_ID, getDemoState, resetDemoState } from "./demoStore";
import { uploadService } from "./uploadService";

const pngSignature = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe("uploadService demo contract", () => {
  beforeEach(() => resetDemoState());

  it("uses the immutable chronicle/attachment/file storage path contract", async () => {
    const file = new File([pngSignature], "court-map.png", { type: "image/png" });

    const attachment = await uploadService.upload({
      chronicleId: DEMO_CHRONICLE_ID,
      uploaderId: DEMO_USER_ID,
      file,
      kind: "handout",
      parent: { type: "session", id: "session-18" },
      visibility: "shared",
    });

    expect(attachment.storagePath).toBe(`${DEMO_CHRONICLE_ID}/${attachment.id}/court-map.png`);
    expect(attachment).toMatchObject({
      filename: "court-map.png",
      mimeType: "image/png",
      entityType: "session",
      entityId: "session-18",
      uploaderId: DEMO_USER_ID,
      uploadStatus: "ready",
    });
    expect(getDemoState().attachments).toEqual([attachment]);
  });

  it("retrieves a validated demo upload through an object URL", async () => {
    const file = new File([pngSignature], "court-map.png", { type: "image/png" });
    const attachment = await uploadService.upload({
      chronicleId: DEMO_CHRONICLE_ID,
      uploaderId: DEMO_USER_ID,
      file,
      kind: "handout",
      parent: { type: "session", id: "session-18" },
      visibility: "shared",
    });
    const createObjectUrl = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:authorized-handout");

    await expect(uploadService.createSignedUrl(attachment)).resolves.toBe("blob:authorized-handout");
    expect(createObjectUrl).toHaveBeenCalledWith(file);
  });
});
