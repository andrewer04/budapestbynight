import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { seedData } from "../data";
import type { ChronicleState } from "../types";
import { WorldPage, type WorldActions } from "./WorldPage";
import type { CharacterActions } from "./Characters";

const worldActions: WorldActions = { saveNpc: vi.fn(), archiveNpc: vi.fn(), restoreNpc: vi.fn(), saveLocation: vi.fn(), archiveLocation: vi.fn(), restoreLocation: vi.fn(), saveRule: vi.fn(), archiveRule: vi.fn(), restoreRule: vi.fn() };

Object.defineProperty(window, "scrollTo", { value: vi.fn(), writable: true });

function actions(): CharacterActions {
  const action = vi.fn(async () => undefined);
  return {
    saveCharacter: action, createGhoul: action, claimGhoul: action, releaseGhoul: action, archiveCharacter: action, restoreCharacter: action,
  };
}

function renderCharacters(path: string, state: ChronicleState, pageActions = actions(), props: Partial<ComponentProps<typeof WorldPage>> = {}) {
  const page = <WorldPage actions={worldActions} state={state} characterActions={pageActions} {...props} />;
  return render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/world" element={page} /><Route path="/world/characters/:characterId" element={page} /></Routes></MemoryRouter>);
}

describe("character profiles", () => {
  it("opens a complete read-only profile from the character card", async () => {
    const user = userEvent.setup();
    const source = seedData.characters[0]!;
    const character = {
      ...source,
      subjectId: "ilona-subject",
      playerDisplayName: "Dóra Kiss",
      knownConnections: "Trusted by **Ágnes**, watched by the court.",
    };
    const state: ChronicleState = {
      ...seedData,
      characters: [character],
      boons: [{ ...seedData.boons[0]!, debtorSubjectId: "ilona-subject" }],
    };

    renderCharacters("/world?tab=characters", state, actions(), { canEdit: false });
    await user.click(screen.getByRole("link", { name: `View profile for ${character.characterName}` }));

    expect(screen.getByRole("heading", { level: 1, name: character.characterName })).toBeInTheDocument();
    expect(screen.getByText(character.background!)).toBeInTheDocument();
    expect(screen.getByText(/Trusted by/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Ágnes Farkas/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Széchenyi Baths/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Session 18/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Minor boon/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(screen.getByText("This profile is available in read-only mode.")).toBeInTheDocument();
  });

  it("keeps card management actions separate from profile navigation", async () => {
    const user = userEvent.setup();
    renderCharacters("/world?tab=characters", seedData);
    const card = screen.getByRole("link", { name: `View profile for ${seedData.characters[0]!.characterName}` }).closest("article")!;

    await user.click(within(card).getByRole("button", { name: "Edit" }));

    expect(screen.getByRole("heading", { name: "Edit character" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: `View profile for ${seedData.characters[0]!.characterName}` })).toBeInTheDocument();
  });

  it("opens archived character cards and exposes the restore action", async () => {
    const user = userEvent.setup();
    const archived = { ...seedData.characters[0]!, archivedAt: "2026-08-27T20:00:00.000Z" };
    renderCharacters("/world?tab=characters", { ...seedData, characters: [archived] });

    await user.click(screen.getByRole("button", { name: "Archived" }));
    await user.click(screen.getByRole("link", { name: `View profile for ${archived.characterName}` }));

    expect(screen.getByText("Archived profile")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Restore" })).toBeInTheDocument();
  });

  it("preserves ghoul owner actions on the detail page", async () => {
    const user = userEvent.setup();
    const pageActions = actions();
    const primary = { ...seedData.characters[0]!, id: "primary", characterKind: "player_character" as const, profileId: "profile-a" };
    const ghoul = { ...seedData.characters[1]!, id: "owned-ghoul", characterName: "Bence", characterKind: "ghoul" as const, profileId: "profile-a", playerDisplayName: "Dóra Kiss", ghoulMasterCharacterId: primary.id };

    renderCharacters(`/world/characters/${ghoul.id}`, { ...seedData, characters: [primary, ghoul] }, pageActions, { currentProfileId: "profile-a", currentRole: "player", primaryCharacterId: primary.id });

    expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Release" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Claim ghoul" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Release" }));
    await user.click(screen.getByRole("button", { name: "Release ghoul" }));
    expect(pageActions.releaseGhoul).toHaveBeenCalledWith(ghoul);
  });

  it("shows a recoverable error for an unavailable character", () => {
    renderCharacters("/world/characters/missing", seedData);
    expect(screen.getByRole("alert")).toHaveTextContent("Character not found");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});

describe("character ownership", () => {
  it("derives character ownership from the linked profile display name", () => {
    const state: ChronicleState = {
      ...seedData,
      characters: seedData.characters.map((character, index) => index === 0
        ? { ...character, profileId: "profile-a", playerDisplayName: "Dóra Kiss" }
        : { ...character, profileId: undefined, playerDisplayName: undefined }),
    };
    render(<MemoryRouter initialEntries={["/world?tab=characters"]}><WorldPage actions={worldActions} state={state} characterActions={actions()} /></MemoryRouter>);
    expect(screen.getByText("Played by Dóra Kiss")).toBeInTheDocument();
    expect(screen.getAllByText("Unassigned")).toHaveLength(2);
  });

});

describe("player-owned ghouls", () => {
  it("separates ghouls and lets a Player claim and release eligible records", async () => {
    const user = userEvent.setup();
    const membershipActions = actions();
    const primary = { ...seedData.characters[0]!, id: "primary", characterKind: "player_character" as const, profileId: "profile-a", playerDisplayName: "Dóra Kiss" };
    const ownedGhoul = { ...seedData.characters[1]!, id: "owned-ghoul", characterName: "Bence", characterKind: "ghoul" as const, profileId: "profile-a", playerDisplayName: "Dóra Kiss", ghoulMasterCharacterId: primary.id };
    const unassignedGhoul = { ...seedData.characters[2]!, id: "free-ghoul", characterName: "Júlia", characterKind: "ghoul" as const, profileId: undefined, playerDisplayName: undefined, ghoulMasterCharacterId: undefined };
    const state = { ...seedData, characters: [primary, ownedGhoul, unassignedGhoul] };

    render(<MemoryRouter initialEntries={["/world?tab=characters"]}><WorldPage actions={worldActions} state={state} characterActions={membershipActions} currentProfileId="profile-a" currentRole="player" primaryCharacterId="primary" /></MemoryRouter>);

    expect(screen.getByRole("heading", { name: "Player characters" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Ghouls/ })).toBeInTheDocument();
    expect(screen.getByText("Ghoul of Ilona Székely")).toBeInTheDocument();
    expect(screen.getByText("Unassigned ghoul")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Claim ghoul" }));
    expect(membershipActions.claimGhoul).toHaveBeenCalledWith(unassignedGhoul);

    await user.click(screen.getByRole("button", { name: "Release" }));
    expect(screen.getByRole("heading", { name: "Release this ghoul?" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Release ghoul" }));
    expect(membershipActions.releaseGhoul).toHaveBeenCalledWith(ownedGhoul);
  });

  it("lets staff edit another player's ghoul without exposing ownership actions", () => {
    const otherGhoul = { ...seedData.characters[1]!, id: "other-ghoul", characterKind: "ghoul" as const, profileId: "other-player", playerDisplayName: "Other Player", ghoulMasterCharacterId: "other-primary" };
    render(<MemoryRouter initialEntries={["/world?tab=characters"]}><WorldPage actions={worldActions} state={{ ...seedData, characters: [otherGhoul] }} characterActions={actions()} currentProfileId="staff" currentRole="storyteller" /></MemoryRouter>);
    expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Claim ghoul" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Release" })).not.toBeInTheDocument();
  });
});
