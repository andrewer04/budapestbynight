import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import { ChronicleProvider } from "../context/ChronicleContext";
import { useChronicleContext } from "../context/ChronicleContext";
import { StaleWriteError } from "../lib/errors";
import { chronicleService } from "../services/chronicleService";
import { DEMO_CHRONICLE_ID, getDemoState, resetDemoState, updateDemoState } from "../services/demoStore";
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
    await waitFor(() => expect(result.current.state.sessions.find((session) => session.id === saved.id)?.archivedAt).toBeTruthy());

    saved = result.current.state.sessions.find((session) => session.id === saved.id)!;
    await act(async () => { await result.current.sessionActions.restore(saved); });
    await waitFor(() => expect(result.current.state.sessions.find((session) => session.id === saved.id)?.archivedAt).toBeNull());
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
