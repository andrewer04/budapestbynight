import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider, MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { seedData } from "../data";
import { MySpacePage, type MySpaceActions } from "./MySpacePage";

function makeActions(): MySpaceActions {
  return {
    saveNote: vi.fn().mockResolvedValue(undefined),
    toggleNotePin: vi.fn().mockResolvedValue(undefined),
    archiveNote: vi.fn().mockResolvedValue(undefined),
    restoreNote: vi.fn().mockResolvedValue(undefined),
    saveInventory: vi.fn().mockResolvedValue(undefined),
    archiveInventory: vi.fn().mockResolvedValue(undefined),
    restoreInventory: vi.fn().mockResolvedValue(undefined),
    searchPrivate: vi.fn().mockResolvedValue([]),
  };
}

function renderMySpace(actions: MySpaceActions) {
  return render(
    <MemoryRouter initialEntries={["/my-space"]}>
      <MySpacePage state={seedData} actions={actions} currentProfileId="reka" />
    </MemoryRouter>,
  );
}

describe("MySpacePage private note forms", () => {
  it("edits a note without changing its private owner scope", async () => {
    const user = userEvent.setup();
    const actions = makeActions();
    renderMySpace(actions);

    const noteCard = screen.getByText("What Ágnes whispered").closest("article");
    expect(noteCard).not.toBeNull();
    await user.click(within(noteCard!).getByRole("button", { name: /what ágnes whispered/i }));

    const dialog = screen.getByRole("dialog", { name: "Edit private note" });
    const title = within(dialog).getByRole("textbox", { name: "Title" });
    const body = within(dialog).getByRole("textbox", { name: /^Note/ });
    await user.clear(title);
    await user.type(title, "What Ágnes revealed");
    await user.clear(body);
    await user.type(body, "The ledger page was replaced after the court meeting.");
    await user.click(within(dialog).getByRole("button", { name: /save privately/i }));

    expect(actions.saveNote).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "note-1",
        title: "What Ágnes revealed",
        body: "The ledger page was replaced after the court meeting.",
        visibility: "private",
        ownerId: "reka",
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("requires confirmation before archiving a private note", async () => {
    const user = userEvent.setup();
    const actions = makeActions();
    renderMySpace(actions);

    const noteCard = screen.getByText("What Ágnes whispered").closest("article");
    expect(noteCard).not.toBeNull();
    await user.click(within(noteCard!).getByRole("button", { name: "Archive" }));

    const dialog = screen.getByRole("dialog", { name: "Archive this private note?" });
    expect(actions.archiveNote).not.toHaveBeenCalled();
    expect(dialog).toHaveTextContent("remain private");

    await user.click(within(dialog).getByRole("button", { name: "Archive privately" }));
    expect(actions.archiveNote).toHaveBeenCalledWith(expect.objectContaining({ id: "note-1", ownerId: "reka" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

it("preserves the list URL when opening and saving an archived later-page note", async () => {
  const user = userEvent.setup();
  const actions = makeActions();
  const state = { ...seedData, notes: seedData.notes.map((note) => ({ ...note, archived: true, archivedAt: "2026-09-01T00:00:00Z" })) };
  const router = createMemoryRouter([{ path: "/my-space", element: <MySpacePage state={state} actions={actions} currentProfileId="reka" /> }], { initialEntries: ["/my-space?page=2&filter=archived"] });
  render(<RouterProvider router={router} />);
  await user.click(screen.getByRole("button", { name: /what ágnes whispered/i }));
  expect(router.state.location.search).toContain("page=2");
  expect(router.state.location.search).toContain("filter=archived");
  await user.type(screen.getByRole("textbox", { name: "Title" }), " revised");
  await user.click(screen.getByRole("button", { name: /save privately/i }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(router.state.location.search).toBe("?page=2&filter=archived");
  expect(actions.saveNote).toHaveBeenCalledOnce();
});


it("retains the Markdown draft when preview is toggled and dismissal is cancelled", async () => {
  const user = userEvent.setup();
  renderMySpace(makeActions());
  await user.click(screen.getByRole("button", { name: /what ágnes whispered/i }));
  const body = screen.getByRole("textbox", { name: /^Note/ });
  await user.clear(body);
  await user.type(body, "A controlled draft");
  await user.click(screen.getByRole("button", { name: "Preview" }));
  await user.click(screen.getByRole("button", { name: "Close dialog" }));
  await user.click(screen.getByRole("button", { name: "Keep editing" }));
  await user.click(screen.getByRole("button", { name: "Edit Markdown" }));
  expect(screen.getByRole("textbox", { name: /^Note/ })).toHaveValue("A controlled draft");
});


it.each(["Cancel", "Close dialog"])("discards a note through %s with a single confirmation", async (closeLabel) => {
  const user = userEvent.setup();
  const router = createMemoryRouter([{ path: "/my-space", element: <MySpacePage state={seedData} actions={makeActions()} currentProfileId="reka" /> }], { initialEntries: ["/my-space?note=note-1&page=2"] });
  render(<RouterProvider router={router} />);
  await user.type(screen.getByRole("textbox", { name: "Title" }), " changed");
  await user.click(screen.getByRole("button", { name: closeLabel }));
  await user.click(screen.getByRole("button", { name: "Discard changes" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  expect(router.state.location.search).toBe("?page=2");
});
