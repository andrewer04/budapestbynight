import { describe, expect, it, vi } from "vitest";
import { openAttachmentInNewTab } from "./ChroniclePage";

describe("authorized handout opening", () => {
  it("opens a placeholder synchronously, severs its opener, then navigates after signing", async () => {
    let resolveUrl!: (url: string) => void;
    const signedUrl = new Promise<string>((resolve) => { resolveUrl = resolve; });
    const replace = vi.fn();
    const close = vi.fn();
    const target = { opener: window, location: { replace }, close };
    const open = vi.spyOn(window, "open").mockReturnValue(target as unknown as Window);

    const operation = openAttachmentInNewTab(() => signedUrl);

    expect(open).toHaveBeenCalledWith("about:blank", "_blank");
    expect(target.opener).toBeNull();
    expect(replace).not.toHaveBeenCalled();
    resolveUrl("https://project.supabase.co/storage/v1/object/sign/file");
    await operation;

    expect(replace).toHaveBeenCalledWith("https://project.supabase.co/storage/v1/object/sign/file");
    expect(close).not.toHaveBeenCalled();
  });

  it("does not request a signed URL when the browser blocks the placeholder", async () => {
    vi.spyOn(window, "open").mockReturnValue(null);
    const resolveUrl = vi.fn(async () => "https://example.test/file");

    await expect(openAttachmentInNewTab(resolveUrl)).rejects.toThrow("browser blocked");
    expect(resolveUrl).not.toHaveBeenCalled();
  });
});
