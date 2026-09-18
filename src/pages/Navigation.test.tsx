import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { seedData } from "../data";
import { ChroniclePage } from "./ChroniclePage";
import { CoteriePage, type CoterieActions } from "./CoteriePage";
import { WorldPage, type WorldActions } from "./WorldPage";
import { MySpacePage, type MySpaceActions } from "./MySpacePage";

const action = () => vi.fn(async () => undefined);
function characterActions() {
  return { saveCharacter: action(), createGhoul: action(), claimGhoul: action(), releaseGhoul: action(), archiveCharacter: action(), restoreCharacter: action() };
}
function renderPage(element: ReactNode, url: string) {
  const router = createMemoryRouter([{ path: "*", element }], { initialEntries: [url] });
  render(<RouterProvider router={router} />);
  return router;
}

it("separates Chronicle panels, preserves archive state, resets pagination, and saves the story", async () => {
  const user = userEvent.setup();
  const actions = { save: action(), archive: action(), restore: action(), saveChronicle: action(), uploadAttachment: action(), openAttachment: vi.fn(async () => "") };
  const router = renderPage(<ChroniclePage state={seedData} actions={actions} />, "/chronicle?page=3");
  expect(screen.getByRole("heading", { name: "Sessions" })).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Story so far" })).not.toBeInTheDocument();
  const archive = screen.getByRole("button", { name: "Archived sessions" });
  expect(archive.closest(".subnav")).toBeNull();
  await user.click(archive);
  expect(router.state.location.search).toBe("?archived=1");
  await user.click(screen.getByRole("button", { name: "Story so far" }));
  expect(router.state.location.search).toContain("tab=story");
  expect(screen.queryByRole("button", { name: "Active sessions" })).not.toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Archived sessions" })).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Edit" }));
  const summary = screen.getByRole("textbox", { name: "Chronicle summary" });
  await user.clear(summary);
  await user.type(summary, "Updated story");
  await user.click(screen.getByRole("button", { name: "Save overview" }));
  expect(actions.saveChronicle).toHaveBeenCalledWith(expect.objectContaining({ storySummary: "Updated story" }));
  await user.click(screen.getByRole("button", { name: "Sessions" }));
  expect(screen.getByRole("heading", { name: "Archived sessions" })).toBeInTheDocument();
});

it("keeps Coterie archive filtering outside navigation and restores matching records", async () => {
  const user = userEvent.setup();
  const actions: CoterieActions = { ...characterActions(), saveInventory: action(), archiveInventory: action(), restoreInventory: action(), saveBoon: action(), archiveBoon: action(), restoreBoon: action(), saveWishlist: action(), archiveWishlist: action(), restoreWishlist: action() };
  const item = { ...seedData.inventory[0]!, visibility: "shared" as const, archivedAt: "2026-09-01" };
  const router = renderPage(<CoteriePage state={{ ...seedData, inventory: [item] }} actions={actions} />, "/coterie?q=ledger&page=2");
  expect(screen.queryByRole("button", { name: "Characters" })).not.toBeInTheDocument();
  expect(screen.queryByText(item.name)).not.toBeInTheDocument();
  const archive = screen.getByRole("button", { name: "Archived" });
  expect(archive.closest(".subnav")).toBeNull();
  await user.click(archive);
  expect(router.state.location.search).toBe("?q=ledger&archived=1");
  expect(screen.getByText(item.name)).toBeInTheDocument();
  await user.click(screen.getByTitle("Restore"));
  expect(actions.restoreInventory).toHaveBeenCalledWith(item);
});

it.each(["npcs", "locations", "rules"])("preserves World %s search while toggling archive records", async (tab) => {
  const user = userEvent.setup();
  const actions: WorldActions = { saveNpc: action(), archiveNpc: action(), restoreNpc: action(), saveLocation: action(), archiveLocation: action(), restoreLocation: action(), saveRule: action(), archiveRule: action(), restoreRule: action() };
  const router = renderPage(<WorldPage state={seedData} actions={actions} characterActions={characterActions()} />, `/world?tab=${tab}&q=city&page=3`);
  const archive = screen.getByRole("button", { name: "Archived" });
  expect(archive.closest(".subnav")).toBeNull();
  await user.click(archive);
  expect(new URLSearchParams(router.state.location.search).get("q")).toBe("city");
  expect(new URLSearchParams(router.state.location.search).get("archived")).toBe("1");
  expect(new URLSearchParams(router.state.location.search).has("page")).toBe(false);
  await user.click(screen.getByRole("button", { name: "Active records" }));
  expect(new URLSearchParams(router.state.location.search).has("archived")).toBe(false);
});

it("switches private notes from pinned to archived and back to all, retaining search and ownership", async () => {
  const user = userEvent.setup();
  const actions: MySpaceActions = { saveNote: action(), toggleNotePin: action(), archiveNote: action(), restoreNote: action(), saveInventory: action(), archiveInventory: action(), restoreInventory: action(), searchPrivate: vi.fn(async () => []) };
  const archived = { ...seedData.notes[0]!, id: "archived-note", title: "Archived personal note", archived: true, ownerId: "reka" };
  const privateOther = { ...archived, id: "other", ownerId: "someone-else", title: "Someone else's note" };
  const state = { ...seedData, notes: [...seedData.notes, archived, privateOther] };
  const router = renderPage(<MySpacePage state={state} actions={actions} currentProfileId="reka" />, "/my-space?filter=pinned&q=note&page=2");
  expect(within(screen.getByRole("navigation", { name: "Note filters" })).queryByRole("button", { name: /Archived/ })).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Archived notes" }));
  expect(router.state.location.search).toBe("?filter=archived&q=note");
  expect(screen.getByText(archived.title)).toBeInTheDocument();
  expect(screen.queryByText(privateOther.title)).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Restore" }));
  expect(actions.restoreNote).toHaveBeenCalledWith(archived);
  await user.click(screen.getByRole("button", { name: "Active notes" }));
  expect(router.state.location.search).toBe("?q=note");
  expect(screen.queryByText(archived.title)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /All notes/ })).toHaveClass("active");
});
