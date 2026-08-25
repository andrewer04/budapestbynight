import { beforeEach, describe, expect, it } from "vitest";
import {
  DEMO_CHRONICLE_ID,
  DEMO_USER_ID,
  getDemoState,
  resetDemoState,
  subscribeDemo,
} from "./demoStore";
import { questService } from "./questService";
import { sessionService } from "./sessionService";
import { worldService } from "./worldService";

describe("demo aggregate relationship parity", () => {
  beforeEach(() => resetDemoState());

  it("round-trips session-owned quest, NPC, and location links through both projections", async () => {
    const initial = getDemoState();
    const [firstQuest, secondQuest] = initial.quests;
    const [firstNpc, secondNpc] = initial.npcs;
    const [firstLocation, secondLocation] = initial.locations;
    expect(firstQuest && secondQuest && firstNpc && secondNpc && firstLocation && secondLocation).toBeTruthy();

    let relationshipWasAtomic = false;
    const unsubscribe = subscribeDemo("sessions", () => {
      const state = getDemoState();
      const session = state.sessions.find((item) => item.title === "A linked demo session");
      if (!session) return;
      relationshipWasAtomic = Boolean(
        state.quests.find((item) => item.id === firstQuest!.id)?.sessionIds.includes(session.id) &&
        state.npcs.find((item) => item.id === firstNpc!.id)?.sessionIds.includes(session.id) &&
        state.locations.find((item) => item.id === firstLocation!.id)?.sessionIds.includes(session.id),
      );
    });

    const created = await sessionService.create({
      chronicleId: DEMO_CHRONICLE_ID,
      createdBy: DEMO_USER_ID,
      number: 91,
      title: "A linked demo session",
      date: "2026-08-25",
      questIds: [firstQuest!.id, firstQuest!.id],
      npcIds: [firstNpc!.id, firstNpc!.id],
      locationIds: [firstLocation!.id, firstLocation!.id],
    });
    unsubscribe();

    expect(relationshipWasAtomic).toBe(true);
    expect(created).toMatchObject({
      questIds: [firstQuest!.id],
      npcIds: [firstNpc!.id],
      locationIds: [firstLocation!.id],
    });

    const updated = await sessionService.update(created.id, {
      questIds: [secondQuest!.id],
      npcIds: [secondNpc!.id],
      locationIds: [secondLocation!.id],
    }, created);

    const state = getDemoState();
    expect(state.quests.find((item) => item.id === firstQuest!.id)?.sessionIds).not.toContain(created.id);
    expect(state.quests.find((item) => item.id === secondQuest!.id)?.sessionIds).toContain(created.id);
    expect(state.npcs.find((item) => item.id === firstNpc!.id)?.sessionIds).not.toContain(created.id);
    expect(state.npcs.find((item) => item.id === secondNpc!.id)?.sessionIds).toContain(created.id);
    expect(state.locations.find((item) => item.id === firstLocation!.id)?.sessionIds).not.toContain(created.id);
    expect(state.locations.find((item) => item.id === secondLocation!.id)?.sessionIds).toContain(created.id);

    const sessions = await sessionService.list(DEMO_CHRONICLE_ID, { archived: "include" });
    const quests = await questService.list(DEMO_CHRONICLE_ID, { archived: "include" });
    const world = await worldService.list(DEMO_CHRONICLE_ID, true);
    expect(sessions.find((item) => item.id === updated.id)?.questIds).toEqual([secondQuest!.id]);
    expect(quests.find((item) => item.id === secondQuest!.id)?.sessionIds).toContain(updated.id);
    expect(world.npcs.find((item) => item.id === secondNpc!.id)?.sessionIds).toContain(updated.id);
    expect(world.locations.find((item) => item.id === secondLocation!.id)?.sessionIds).toContain(updated.id);
  });

  it("lets quests own NPC/location links without overwriting session ownership", async () => {
    const initial = getDemoState();
    const [firstNpc, secondNpc] = initial.npcs;
    const [firstLocation, secondLocation] = initial.locations;
    expect(firstNpc && secondNpc && firstLocation && secondLocation).toBeTruthy();

    const quest = await questService.create({
      chronicleId: DEMO_CHRONICLE_ID,
      createdBy: DEMO_USER_ID,
      title: "A relationship round trip",
      npcIds: [firstNpc!.id],
      locationIds: [firstLocation!.id],
    });
    expect(quest.sessionIds).toEqual([]);
    expect(getDemoState().npcs.find((item) => item.id === firstNpc!.id)?.questIds).toContain(quest.id);
    expect(getDemoState().locations.find((item) => item.id === firstLocation!.id)?.questIds).toContain(quest.id);
    expect(getDemoState().sessions.every((item) => !item.questIds.includes(quest.id))).toBe(true);

    const session = await sessionService.create({
      chronicleId: DEMO_CHRONICLE_ID,
      createdBy: DEMO_USER_ID,
      number: 92,
      title: "The canonical session owner",
      date: "2026-08-25",
      questIds: [quest.id],
    });
    const linkedQuest = getDemoState().quests.find((item) => item.id === quest.id)!;
    expect(linkedQuest.sessionIds).toEqual([session.id]);

    await questService.update(quest.id, {
      npcIds: [secondNpc!.id],
      locationIds: [secondLocation!.id],
    }, linkedQuest);

    const state = getDemoState();
    expect(state.sessions.find((item) => item.id === session.id)?.questIds).toEqual([quest.id]);
    expect(state.quests.find((item) => item.id === quest.id)?.sessionIds).toEqual([session.id]);
    expect(state.npcs.find((item) => item.id === firstNpc!.id)?.questIds).not.toContain(quest.id);
    expect(state.npcs.find((item) => item.id === secondNpc!.id)?.questIds).toContain(quest.id);
    expect(state.locations.find((item) => item.id === firstLocation!.id)?.questIds).not.toContain(quest.id);
    expect(state.locations.find((item) => item.id === secondLocation!.id)?.questIds).toContain(quest.id);
  });

  it("round-trips NPC-owned location links", async () => {
    const [firstLocation, secondLocation] = getDemoState().locations;
    expect(firstLocation && secondLocation).toBeTruthy();

    const npc = await worldService.createNpc({
      chronicleId: DEMO_CHRONICLE_ID,
      createdBy: DEMO_USER_ID,
      name: "The Link Keeper",
      locationIds: [firstLocation!.id, firstLocation!.id],
    });
    expect(npc.locationIds).toEqual([firstLocation!.id]);
    expect(getDemoState().locations.find((item) => item.id === firstLocation!.id)?.npcIds).toContain(npc.id);

    await worldService.updateNpc(npc.id, { locationIds: [secondLocation!.id] }, npc);

    const world = await worldService.list(DEMO_CHRONICLE_ID, true);
    const roundTrippedNpc = world.npcs.find((item) => item.id === npc.id)!;
    expect(roundTrippedNpc.locationIds).toEqual([secondLocation!.id]);
    expect(world.locations.find((item) => item.id === firstLocation!.id)?.npcIds).not.toContain(npc.id);
    expect(world.locations.find((item) => item.id === secondLocation!.id)?.npcIds).toContain(npc.id);
  });
});
