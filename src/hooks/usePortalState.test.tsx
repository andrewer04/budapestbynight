import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import { ChronicleProvider } from "../context/ChronicleContext";
import { useChronicleContext } from "../context/ChronicleContext";
import { StaleWriteError } from "../lib/errors";
import { chronicleService } from "../services/chronicleService";
import { DEMO_CHRONICLE_ID, getDemoState, resetDemoState, updateDemoState } from "../services/demoStore";
import { queryClient } from "../lib/queryClient";
import { noteService } from "../services/noteService";
import { inventoryService } from "../services/inventoryService";
import { worldService } from "../services/worldService";
import { boonService } from "../services/boonService";
import { sessionService } from "../services/sessionService";
import type { Session } from "../types";
import { usePortalState } from "./usePortalState";

function Providers({ children }: { children: ReactNode }) {
  return <AuthProvider><ChronicleProvider>{children}</ChronicleProvider></AuthProvider>;
}

async function renderReadyPortal() {
  const rendered = renderHook(() => usePortalState(), { wrapper: Providers });
  await waitFor(() => {
    expect(rendered.result.current.state.chronicle.id).toBe(DEMO_CHRONICLE_ID);
    expect(rendered.result.current.loading).toBe(false);
    expect(rendered.result.current.state.sessions.length).toBeGreaterThan(0);
    expect(rendered.result.current.state.characters.some((character) => character.subjectId)).toBe(true);
  });
  return rendered;
}

describe("usePortalState demo integration", () => {
  beforeEach(() => resetDemoState());

  it("maps complete character profile text into the UI state", async () => {
    updateDemoState("world", (state) => ({
      ...state,
      characters: state.characters.map((character, index) => index === 0 ? { ...character, knownConnections: "Ágnes keeps a careful eye on her." } : character),
    }));
    const { result } = await renderReadyPortal();
    const character = result.current.state.characters.find((item) => item.characterName === "Ilona Székely");

    expect(character?.background).toContain("Ilona navigates the court");
    expect(character?.knownConnections).toBe("Ágnes keeps a careful eye on her.");
  });

  it("maps create, edit, archive, and restore through live optimistic-concurrency stamps", async () => {
    const { result } = await renderReadyPortal();
    const draft: Session = {
      id: crypto.randomUUID(),
      number: 19,
      title: "A regression in moonlight",
      date: "2026-08-25",
      summary: "The coterie tests the portal.",
      plot: "The entire regression unfolds under a red moon.",
      majorEvents: ["The record was created."],
      questIds: [],
      npcIds: [],
      locationIds: [],
      author: "Dóra Kiss",
      updated: "Just now",
      visibility: "shared",
    };

    await act(async () => { await result.current.sessionActions.save(draft); });
    await waitFor(() => expect(result.current.state.sessions.some((session) => session.title === draft.title)).toBe(true));

    let saved = result.current.state.sessions.find((session) => session.title === draft.title)!;
    expect(saved.revision).toBe(1);
    expect(saved.plot).toBe(draft.plot);
    await expect(result.current.searchShared("red moon")).resolves.toContainEqual(expect.objectContaining({ entityId: saved.id }));
    await act(async () => { await result.current.sessionActions.save({ ...saved, title: "A regression resolved" }); });
    await waitFor(() => expect(result.current.state.sessions.find((session) => session.id === saved.id)?.revision).toBe(2));

    saved = result.current.state.sessions.find((session) => session.id === saved.id)!;
    await act(async () => { await result.current.sessionActions.archive(saved); });
    await waitFor(() => expect(result.current.state.sessions.some((session) => session.id === saved.id)).toBe(false));

    const archivedView = renderHook(() => usePortalState(undefined, "/chronicle", "archived=1"), { wrapper: Providers });
    await waitFor(() => expect(archivedView.result.current.loading).toBe(false));
    const archived = archivedView.result.current.state.sessions.find((session) => session.id === saved.id)!;
    expect(archived.archivedAt).toBeTruthy();
    await act(async () => { await archivedView.result.current.sessionActions.restore(archived); });
    await waitFor(() => expect(getDemoState().sessions.find((session) => session.id === saved.id)?.archivedAt).toBeNull());
  });

  it("keeps private inventory out of shared search and persists demo invitations", async () => {
    const { result } = await renderReadyPortal();

    await expect(result.current.searchShared("Red ledger rubbing")).resolves.toEqual([]);
    await expect(result.current.mySpaceActions.searchPrivate("Red ledger rubbing")).resolves.toContainEqual({
      entityType: "inventory",
      entityId: "private-1",
    });

    await act(async () => { await result.current.memberships.invite("new-player@example.test", "storyteller"); });
    await waitFor(() => expect(result.current.memberships.invitations).toHaveLength(1));
    const invitation = result.current.memberships.invitations[0]!;
    expect(invitation).toMatchObject({ email: "new-player@example.test", role: "storyteller", status: "pending" });

    await act(async () => { await result.current.memberships.resend(invitation); });
    await waitFor(() => expect(result.current.memberships.invitations).toHaveLength(1));
    expect(result.current.memberships.invitations[0]?.id).toBe(invitation.id);
  });

  it("clears an indexed quest location when the label becomes free text", async () => {
    const { result } = await renderReadyPortal();
    let quest = result.current.state.quests[0]!;
    const knownLocation = result.current.state.locations[0]!;

    await act(async () => { await result.current.questActions.save({ ...quest, location: knownLocation.name }); });
    await waitFor(() => expect(getDemoState().quests.find((item) => item.id === quest.id)?.locationIds).toEqual([knownLocation.id]));

    quest = result.current.state.quests.find((item) => item.id === quest.id)!;
    await act(async () => { await result.current.questActions.save({ ...quest, location: "An unmapped safehouse" }); });
    await waitFor(() => expect(getDemoState().quests.find((item) => item.id === quest.id)?.locationIds).toEqual([]));
  });

  it("preserves the final active administrator when a self-demotion is attempted", async () => {
    const { result } = renderHook(() => ({ portal: usePortalState(), chronicle: useChronicleContext() }), { wrapper: Providers });
    await waitFor(() => {
      expect(result.current.portal.loading).toBe(false);
      expect(result.current.chronicle.role).toBe("administrator");
      expect(result.current.portal.memberships.members).toHaveLength(1);
    });

    const self = result.current.portal.memberships.members[0]!;
    await expect(result.current.portal.memberships.setRole(self, "storyteller")).rejects.toMatchObject({
      code: "conflict",
      userMessage: "The final active administrator cannot be removed.",
    });
    expect(result.current.chronicle.role).toBe("administrator");
    expect(result.current.chronicle.permissions.canManageMembership).toBe(true);
    expect(getDemoState().membership).toMatchObject({ role: "administrator", status: "active" });
  });

  it("rejects a stale editor record even after the hook cache has received a newer version", async () => {
    const { result } = await renderReadyPortal();
    const staleSession = result.current.state.sessions[0]!;

    await act(async () => {
      await sessionService.update(
        staleSession.id,
        { title: "Saved in another browser" },
        { revision: staleSession.revision!, updatedAt: staleSession.updatedAt! },
      );
    });
    await waitFor(() => expect(result.current.state.sessions.find((item) => item.id === staleSession.id)?.title).toBe("Saved in another browser"));

    await expect(result.current.sessionActions.save({ ...staleSession, title: "Stale overwrite" })).rejects.toBeInstanceOf(StaleWriteError);
    expect(getDemoState().sessions.find((item) => item.id === staleSession.id)?.title).toBe("Saved in another browser");

    const staleChronicle = result.current.state.chronicle;
    await act(async () => {
      await chronicleService.update(staleChronicle.id, { summary: "A newer chronicle summary" }, staleChronicle.updatedAt!);
      await result.current.retry();
    });
    await waitFor(() => expect(result.current.state.chronicle.storySummary).toBe("A newer chronicle summary"));

    await expect(result.current.sessionActions.saveChronicle({ ...staleChronicle, storySummary: "Stale chronicle overwrite" })).rejects.toBeInstanceOf(StaleWriteError);
    expect(getDemoState().chronicle.storySummary).toBe("A newer chronicle summary");
  });

  it("does not recreate a persisted editor record that disappeared from the hook cache", async () => {
    const { result } = await renderReadyPortal();
    const removedSession = result.current.state.sessions[0]!;

    act(() => {
      updateDemoState("sessions", (state) => ({
        ...state,
        sessions: state.sessions.filter((session) => session.id !== removedSession.id),
      }));
    });
    await waitFor(() => expect(result.current.state.sessions.some((session) => session.id === removedSession.id)).toBe(false));

    await expect(result.current.sessionActions.save({
      ...removedSession,
      title: "This must not become a duplicate",
    })).rejects.toBeInstanceOf(StaleWriteError);
    expect(getDemoState().sessions.some((session) => session.id === removedSession.id)).toBe(false);
    expect(getDemoState().sessions.some((session) => session.title === "This must not become a duplicate")).toBe(false);
  });
});

describe("paginated detail isolation", () => {
  beforeEach(() => { resetDemoState(); queryClient.clear(); });

  it("loads an archived character and its connected records directly from World", async () => {
    const source = getDemoState();
    const character = { ...source.characters[0]!, archivedAt: "2026-09-01T00:00:00Z" };
    updateDemoState("world", (state) => ({ ...state, characters: [character] }));
    const rendered = renderHook(() => usePortalState(new Set(["world", "memberships", "boons"]), `/world/characters/${character.id}`), { wrapper: Providers });
    await waitFor(() => {
      expect(rendered.result.current.loading).toBe(false);
      expect(rendered.result.current.state.characters.find((record) => record.id === character.id)?.archivedAt).toBe(character.archivedAt);
    });
    for (const id of character.npcIds) expect(rendered.result.current.state.npcs.some((record) => record.id === id)).toBe(true);
    for (const id of character.locationIds) expect(rendered.result.current.state.locations.some((record) => record.id === id)).toBe(true);
    for (const id of character.sessionIds) expect(rendered.result.current.state.sessions.some((record) => record.id === id)).toBe(true);
    for (const id of character.questIds) expect(rendered.result.current.state.quests.some((record) => record.id === id)).toBe(true);
  });

  it("selects the paginated character collection under World and applies archive filtering", async () => {
    const source = getDemoState().characters[0]!;
    const characters = Array.from({ length: 30 }, (_, index) => ({ ...source, id: `world-character-${index}`, archivedAt: "2026-09-01T00:00:00Z" }));
    updateDemoState("world", (state) => ({ ...state, characters }));
    const rendered = renderHook(() => usePortalState(new Set(["world"]), "/world", "tab=characters&archived=1&page=2"), { wrapper: Providers });
    await waitFor(() => expect(rendered.result.current.state.characters).toHaveLength(5));
    expect(rendered.result.current.state.characters.every((record) => record.archivedAt)).toBe(true);
    expect(rendered.result.current.page.index).toBe(1);
    expect(rendered.result.current.state.npcs).toHaveLength(0);
  });

  it("retains an off-page session when the list resolves later and refreshes", async () => {
    const detail = getDemoState().sessions[0]!;
    let finish!: (value: { items: typeof detail[]; hasMore: boolean }) => void;
    const request = new Promise<{ items: typeof detail[]; hasMore: boolean }>((resolve) => { finish = resolve; });
    const list = vi.spyOn(sessionService, "listPage").mockReturnValue(request);
    const rendered = renderHook(() => usePortalState(new Set(["sessions"]), "/chronicle/sessions/" + detail.id), { wrapper: Providers });
    await waitFor(() => expect(rendered.result.current.state.sessions.some((record) => record.id === detail.id)).toBe(true));
    await act(async () => { finish({ items: [], hasMore: true }); await request; });
    await waitFor(() => expect(rendered.result.current.loading).toBe(false));
    expect(rendered.result.current.state.sessions.some((record) => record.id === detail.id)).toBe(true);
    list.mockResolvedValue({ items: [], hasMore: true });
    await act(async () => { await queryClient.invalidateQueries({ predicate: (query) => query.queryKey[4] === "sessions" }); });
    expect(rendered.result.current.state.sessions.some((record) => record.id === detail.id)).toBe(true);
    expect(queryClient.getQueriesData<{ items: unknown[] }>({ predicate: (query) => query.queryKey[4] === "sessions" })[0]?.[1]?.items).toEqual([]);
    list.mockRestore();
  });

  it("loads an archived note directly even when active page one excludes it", async () => {
    const note = { ...getDemoState().notes[0]!, archivedAt: "2026-09-01T00:00:00Z" };
    updateDemoState("notes", (state) => ({ ...state, notes: [note] }));
    const rendered = renderHook(() => usePortalState(new Set(["notes"]), "/my-space", "note=" + note.id), { wrapper: Providers });
    await waitFor(() => expect(rendered.result.current.state.notes.find((record) => record.id === note.id)?.archivedAt).toBe(note.archivedAt));
  });

  it("filters private records before taking a page", async () => {
    const note = getDemoState().notes[0]!;
    const item = getDemoState().inventory.find((record) => record.visibility === "private")!;
    updateDemoState("notes", (state) => ({ ...state, notes: Array.from({ length: 40 }, (_, index) => ({ ...note, id: "note-" + index, title: index === 39 ? "needle" : "ordinary", pinned: false })) }));
    updateDemoState("inventory", (state) => ({ ...state, inventory: Array.from({ length: 40 }, (_, index) => ({ ...item, id: "item-" + index, name: index === 39 ? "needle" : "ordinary" })) }));
    expect((await noteService.listPage(DEMO_CHRONICLE_ID, { query: "needle", ownerId: note.ownerId!, limit: 25 })).items.map((record) => record.id)).toEqual(["note-39"]);
    expect((await inventoryService.listPage(DEMO_CHRONICLE_ID, { query: "needle", ownerId: item.ownerId!, scope: "private", limit: 25 })).items.map((record) => record.id)).toEqual(["item-39"]);
  });
});


describe("review regressions", () => {
  beforeEach(() => { resetDemoState(); queryClient.clear(); });

  it("finds shared inventory and debtor records beyond the unfiltered first page", async () => {
    const base = getDemoState().inventory[0]!;
    updateDemoState("inventory", (state) => ({ ...state, inventory: Array.from({ length: 40 }, (_, i) => ({ ...base, id: `item-${i}`, visibility: i < 30 ? "private" : "shared", holder: i === 39 ? "needle holder" : "ordinary" })) }));
    const portal = renderHook(() => usePortalState(new Set(["inventory"]), "/coterie", "tab=inventory&q=needle"), { wrapper: Providers });
    await waitFor(() => expect(portal.result.current.state.inventory.map((item) => item.id)).toEqual(["item-39"]));
    const boon = getDemoState().boons[0]!;
    updateDemoState("boons", (state) => ({ ...state, boons: Array.from({ length: 40 }, (_, i) => ({ ...boon, id: `boon-${i}`, debtorSubjectId: i === 39 ? "mine" : "other", creditorSubjectId: "someone" })) }));
    expect((await boonService.listPage(DEMO_CHRONICLE_ID, { subjectId: "mine", party: "debtor", limit: 25 })).items.map((item) => item.id)).toEqual(["boon-39"]);
    expect((await boonService.listPage(DEMO_CHRONICLE_ID, { subjectId: "mine", party: "creditor", limit: 25 })).items).toEqual([]);
  });

  it.each(["quest", "inventory", "rule"] as const)("loads an off-page %s selected by a search URL", async (kind) => {
    const current = getDemoState();
    updateDemoState("quests", (state) => ({ ...state, quests: Array.from({ length: 40 }, (_, i) => ({ ...current.quests[0]!, id: `quest-${String(i).padStart(2, "0")}` })) }));
    updateDemoState("inventory", (state) => ({ ...state, inventory: Array.from({ length: 40 }, (_, i) => ({ ...current.inventory[0]!, visibility: "shared", id: `inventory-${String(i).padStart(2, "0")}` })) }));
    updateDemoState("world", (state) => ({ ...state, rules: Array.from({ length: 40 }, (_, i) => ({ ...current.rules[0]!, id: `rule-${String(i).padStart(2, "0")}` })) }));
    const resource = kind === "quest" ? "quests" : kind === "inventory" ? "inventory" : "world";
    const route = kind === "quest" ? "/quests" : kind === "inventory" ? "/coterie" : "/world";
    const portal = renderHook(() => usePortalState(new Set([resource]), route, `tab=${kind === "rule" ? "rules" : "inventory"}&record=${kind}-39`), { wrapper: Providers });
    const records = () => kind === "quest" ? portal.result.current.state.quests : kind === "inventory" ? portal.result.current.state.inventory : portal.result.current.state.rules;
    await waitFor(() => expect(records().some((record) => record.id === `${kind}-39`)).toBe(true));
  });

  it("keeps a successful NPC save and its revision when the following refresh fails", async () => {
    const portal = renderHook(() => usePortalState(new Set(["world"]), "/world"), { wrapper: Providers });
    await waitFor(() => expect(portal.result.current.state.npcs.length).toBeGreaterThan(0));
    const npc = portal.result.current.state.npcs[0]!;
    vi.spyOn(worldService, "list").mockRejectedValue(new Error("Refresh unavailable"));
    await act(async () => { await portal.result.current.worldActions.saveNpc({ ...npc, name: "Saved name" }); });
    await waitFor(() => expect(portal.result.current.state.npcs.find((record) => record.id === npc.id)?.name).toBe("Saved name"));
    expect(portal.result.current.state.npcs.find((record) => record.id === npc.id)?.revision).toBe(npc.revision! + 1);
  });
});
