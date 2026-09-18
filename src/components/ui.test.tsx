import { EditorGuardProvider, useEditorGuard } from "./EditorGuard";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import {
  Button,
  Dialog,
  ConfirmDialog,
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

describe("reliable dialog actions", () => {
  it("submits a confirmation once and closes only after success", async () => {
    let resolveConfirmation: (() => void) | undefined;
    const onConfirm = vi.fn(() => new Promise<void>((resolve) => { resolveConfirmation = resolve; }));
    const onClose = vi.fn();
    render(<ConfirmDialog title="Archive?" description="Keep history." confirmLabel="Archive" onClose={onClose} onConfirm={onConfirm} />);

    const confirm = screen.getByRole("button", { name: "Archive" });
    fireEvent.click(confirm);
    fireEvent.click(confirm);

    expect(onConfirm).toHaveBeenCalledOnce();
    expect(screen.getByRole("dialog")).toHaveAttribute("aria-busy", "true");
    expect(onClose).not.toHaveBeenCalled();

    resolveConfirmation?.();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });

  it("keeps a confirmation open and exposes an actionable error after failure", async () => {
    const onConfirm = vi.fn().mockRejectedValue(new Error("The record changed. Reload before archiving."));
    const onClose = vi.fn();
    render(<ConfirmDialog title="Archive?" description="Keep history." confirmLabel="Archive" onClose={onClose} onConfirm={onConfirm} />);

    await userEvent.click(screen.getByRole("button", { name: "Archive" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("The record changed. Reload before archiving.");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("guards changed drafts and clears the dirty state after values are restored", async () => {
    const onClose = vi.fn();
    const router = createMemoryRouter([{
      path: "/",
      element: (
        <Dialog title="Edit note" onClose={onClose}>
          <form>
            <input aria-label="Title" name="title" defaultValue="Original" />
            <Button type="button" onClick={onClose}>Cancel edit</Button>
          </form>
        </Dialog>
      ),
    }], { initialEntries: ["/"] });
    render(<RouterProvider router={router} />);
    const input = screen.getByRole("textbox", { name: "Title" });
    const user = userEvent.setup();

    await waitFor(() => expect(input).toHaveFocus());
    await user.clear(input);
    await user.type(input, "Changed");
    await user.click(screen.getByRole("button", { name: "Cancel edit" }));
    expect(screen.getByRole("alertdialog", { name: "Discard unsaved changes?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Keep editing" })).toHaveFocus();
    expect(onClose).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Keep editing" }));
    await user.clear(input);
    await user.type(input, "Original");
    await user.click(screen.getByRole("button", { name: "Cancel edit" }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});

it("guards intentional sign-out and blocks it during saving", async () => {
  const user = userEvent.setup();
  const signOut = vi.fn();
  function Fixture({ busy = false }: { busy?: boolean }) {
    const guard = useEditorGuard();
    return <><button onClick={() => guard.request(signOut)}>Intentional sign out</button>
      <Dialog title="Editor" onClose={() => undefined} busy={busy}><form><input aria-label="Draft" defaultValue="original" /></form></Dialog></>;
  }
  const view = render(<EditorGuardProvider><Fixture /></EditorGuardProvider>);
  await user.type(screen.getByRole("textbox", { name: "Draft" }), " changed");
  await user.click(screen.getByText("Intentional sign out"));
  expect(signOut).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Keep editing" })).toHaveFocus();
  await user.click(screen.getByRole("button", { name: "Keep editing" }));
  view.rerender(<EditorGuardProvider><Fixture busy /></EditorGuardProvider>);
  await user.click(screen.getByText("Intentional sign out"));
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  expect(signOut).not.toHaveBeenCalled();
  view.rerender(<EditorGuardProvider><Fixture /></EditorGuardProvider>);
  await user.click(screen.getByText("Intentional sign out"));
  await user.click(screen.getByRole("button", { name: "Discard changes" }));
  expect(signOut).toHaveBeenCalledOnce();
});
