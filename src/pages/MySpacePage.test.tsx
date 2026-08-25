import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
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
