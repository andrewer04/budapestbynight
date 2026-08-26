import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  Dialog,
  ErrorState,
  LoadingState,
  PermissionDenied,
  PrivacyBadge,
  VisibilityBadge,
} from "./ui";

describe("portal state components", () => {
  it("announces loading progress", () => {
    render(<LoadingState label="Loading private notes…" />);

    expect(screen.getByRole("status")).toHaveTextContent("Loading private notes…");
    expect(screen.getByRole("status")).toHaveTextContent("permissions and chronicle records");
  });

  it("announces errors and retries the failed request", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const onSignOut = vi.fn();
    render(<ErrorState title="Notes unavailable" message="The request timed out." onRetry={onRetry} onSignOut={onSignOut} />);

    expect(screen.getByRole("alert")).toHaveTextContent("Notes unavailable");
    expect(screen.getByRole("alert")).toHaveTextContent("The request timed out.");
    await user.click(screen.getByRole("button", { name: /try again/i }));
    expect(onRetry).toHaveBeenCalledOnce();
    await user.click(screen.getByRole("button", { name: /sign out/i }));
    expect(onSignOut).toHaveBeenCalledOnce();
  });

  it("renders permission denial as an alert", () => {
    render(<PermissionDenied message="Only administrators can manage invitations." />);

    expect(screen.getByRole("alert")).toHaveTextContent("Permission denied");
    expect(screen.getByRole("alert")).toHaveTextContent("Only administrators can manage invitations.");
  });
});

describe("privacy badges", () => {
  it("distinguishes private, shared, storyteller, and scheduled visibility", () => {
    const { container } = render(
      <>
        <PrivacyBadge />
        <PrivacyBadge compact />
        <VisibilityBadge visibility="shared" />
        <VisibilityBadge visibility="storyteller_only" />
        <VisibilityBadge visibility="scheduled_reveal" />
      </>,
    );

    expect(screen.getByText("Private — only you can see this")).toBeInTheDocument();
    expect(screen.getByText("Private")).toHaveClass("privacy-badge--compact");
    expect(screen.getByText("Shared — chronicle members")).toHaveClass("visibility-badge--shared");
    expect(screen.getByText("Storyteller only")).toHaveClass("visibility-badge--storyteller_only");
    expect(screen.getByText("Scheduled reveal")).toHaveClass("visibility-badge--scheduled_reveal");
    expect(container.querySelectorAll("svg[aria-hidden='true']")).toHaveLength(5);
  });

  it("uses the private badge treatment for private visibility", () => {
    render(<VisibilityBadge visibility="private" compact />);

    expect(screen.getByText("Private")).toHaveClass("privacy-badge", "privacy-badge--compact");
    expect(document.querySelector(".visibility-badge--private")).not.toBeInTheDocument();
  });
});

function DialogHarness({ onClose }: { onClose: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open details</button>
      {open ? (
        <Dialog
          title="Nightly record"
          description="Review this chronicle entry."
          onClose={() => {
            onClose();
            setOpen(false);
          }}
        >
          <input aria-label="Record title" autoFocus />
          <button>Save record</button>
        </Dialog>
      ) : null}
    </>
  );
}

describe("Dialog keyboard and focus behavior", () => {
  it("moves focus inside, traps Tab, closes with Escape, and restores focus", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<DialogHarness onClose={onClose} />);

    const trigger = screen.getByRole("button", { name: "Open details" });
    trigger.focus();
    await user.click(trigger);

    const dialog = screen.getByRole("dialog", { name: "Nightly record" });
    const closeButton = screen.getByRole("button", { name: "Close dialog" });
    const titleInput = screen.getByRole("textbox", { name: "Record title" });
    const saveButton = screen.getByRole("button", { name: "Save record" });

    expect(dialog.closest(".dialog-backdrop")?.parentElement).toBe(document.body);
    expect(dialog).toHaveAccessibleDescription("Review this chronicle entry.");
    expect(titleInput).toHaveFocus();
    expect(document.body).toHaveStyle({ overflow: "hidden" });

    saveButton.focus();
    await user.tab();
    expect(closeButton).toHaveFocus();

    await user.tab({ shift: true });
    expect(saveButton).toHaveFocus();

    titleInput.focus();
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(document.body).not.toHaveStyle({ overflow: "hidden" });
  });
});
