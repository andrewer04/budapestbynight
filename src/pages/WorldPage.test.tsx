import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import { ChronicleProvider } from "../context/ChronicleContext";
import { seedData } from "../data";
import { getDemoState, resetDemoState, updateDemoState } from "../services/demoStore";
import { WorldPage, type WorldActions } from "./WorldPage";

it("preserves an archived off-page location while editing an NPC from its directory", async () => {
  resetDemoState();
  const base = getDemoState().locations[0]!;
  updateDemoState("world", (state) => ({ ...state, locations: Array.from({ length: 130 }, (_, i) => ({ ...base, id: `place-${i}`, name: `Place ${i}`, archivedAt: i === 129 ? "2026-09-01T00:00:00Z" : null })) }));
  const actions: WorldActions = { saveNpc: vi.fn().mockResolvedValue(undefined), archiveNpc: vi.fn(), restoreNpc: vi.fn(), saveLocation: vi.fn(), archiveLocation: vi.fn(), restoreLocation: vi.fn(), saveRule: vi.fn(), archiveRule: vi.fn(), restoreRule: vi.fn() };
  const state = { ...seedData, locations: [], npcs: [{ ...seedData.npcs[0]!, locationIds: ["place-129"] }] };
  render(<AuthProvider><ChronicleProvider><MemoryRouter><WorldPage state={state} actions={actions} characterActions={{ saveCharacter: vi.fn(), createGhoul: vi.fn(), claimGhoul: vi.fn(), releaseGhoul: vi.fn(), archiveCharacter: vi.fn(), restoreCharacter: vi.fn() }} /></MemoryRouter></ChronicleProvider></AuthProvider>);
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Edit" }));
  await screen.findByRole("checkbox", { name: "Place 129" });
  await user.type(screen.getByRole("textbox", { name: "Alias or title" }), " revised");
  await user.click(screen.getByRole("button", { name: "Save record" }));
  await waitFor(() => expect(actions.saveNpc).toHaveBeenCalledWith(expect.objectContaining({ locationIds: ["place-129"] })));
});
