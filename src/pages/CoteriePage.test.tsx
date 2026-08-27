import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { seedData } from "../data";
import type { ChronicleState } from "../types";
import { CoteriePage, type CoterieActions } from "./CoteriePage";

Object.defineProperty(window, "scrollTo", { value: vi.fn(), writable: true });

function actions(): CoterieActions {
  const action = vi.fn(async () => undefined);
  return {
    saveInventory: action, archiveInventory: action, restoreInventory: action,
    saveBoon: action, archiveBoon: action, restoreBoon: action,
    saveCharacter: action, createGhoul: action, claimGhoul: action, releaseGhoul: action, archiveCharacter: action, restoreCharacter: action,
    saveWishlist: action, archiveWishlist: action, restoreWishlist: action,
  };
}

function renderCoterie(path: string, state: ChronicleState, pageActions = actions(), props: Partial<ComponentProps<typeof CoteriePage>> = {}) {
  const page = <CoteriePage state={state} actions={pageActions} {...props} />;
  return render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/coterie" element={page} /><Route path="/coterie/characters/:characterId" element={page} /></Routes></MemoryRouter>);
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

    renderCoterie("/coterie?tab=characters", state, actions(), { canEdit: false });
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
    renderCoterie("/coterie?tab=characters", seedData);
    const card = screen.getByRole("link", { name: `View profile for ${seedData.characters[0]!.characterName}` }).closest("article")!;

    await user.click(within(card).getByRole("button", { name: "Edit" }));

    expect(screen.getByRole("heading", { name: "Edit character" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: `View profile for ${seedData.characters[0]!.characterName}` })).toBeInTheDocument();
  });

  it("opens archived character cards and exposes the restore action", async () => {
    const user = userEvent.setup();
    const archived = { ...seedData.characters[0]!, archivedAt: "2026-08-27T20:00:00.000Z" };
    renderCoterie("/coterie?tab=characters", { ...seedData, characters: [archived] });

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

    renderCoterie(`/coterie/characters/${ghoul.id}`, { ...seedData, characters: [primary, ghoul] }, pageActions, { currentProfileId: "profile-a", currentRole: "player", primaryCharacterId: primary.id });

    expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Release" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Claim ghoul" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Release" }));
    await user.click(screen.getByRole("button", { name: "Release ghoul" }));
    expect(pageActions.releaseGhoul).toHaveBeenCalledWith(ghoul);
  });

  it("shows a recoverable error for an unavailable character", () => {
    renderCoterie("/coterie/characters/missing", seedData);
    expect(screen.getByRole("alert")).toHaveTextContent("Character not found");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});

describe("Coterie boon editor", () => {
  it("derives character ownership from the linked profile display name", () => {
    const state: ChronicleState = {
      ...seedData,
      characters: seedData.characters.map((character, index) => index === 0
        ? { ...character, profileId: "profile-a", playerDisplayName: "Dóra Kiss" }
        : { ...character, profileId: undefined, playerDisplayName: undefined }),
    };
    render(<MemoryRouter initialEntries={["/coterie?tab=characters"]}><CoteriePage state={state} actions={actions()} /></MemoryRouter>);
    expect(screen.getByText("Played by Dóra Kiss")).toBeInTheDocument();
    expect(screen.getAllByText("Unassigned")).toHaveLength(2);
  });

  it("preserves historical boon parties that are no longer in the visible world directory", async () => {
    const user = userEvent.setup();
    const state: ChronicleState = {
      ...seedData,
      boons: seedData.boons.map((boon) => boon.id === "boon-2"
        ? { ...boon, debtorSubjectId: "character-ilona", creditorSubjectId: "historical-prince-bathory" }
        : boon),
      characters: seedData.characters.map((character, index) => index === 0 ? { ...character, subjectId: "character-ilona" } : character),
    };

    render(<MemoryRouter initialEntries={["/coterie?tab=boons"]}><CoteriePage state={state} actions={actions()} /></MemoryRouter>);
    const record = screen.getByText("Permission to hunt in District V for one night.").closest("article")!;
    await user.click(within(record).getByTitle("Edit"));

    const creditor = screen.getByRole("combobox", { name: "Creditor" });
    expect(creditor).toHaveValue("historical-prince-bathory");
    expect(within(creditor).getByRole("option", { name: "Prince Báthory" })).toBeInTheDocument();
  });

  it("uses subject identity, not a mutable display label, for the owed-by-me view", () => {
    const state: ChronicleState = {
      ...seedData,
      boons: [
        { ...seedData.boons[0]!, id: "subject-match", debtor: "Old character label", debtorSubjectId: "current-character", reason: "Visible by subject identity", status: "Owed" },
        { ...seedData.boons[1]!, id: "label-impostor", debtor: "Dóra Kiss", debtorSubjectId: "another-character", reason: "Must not match by label", status: "Owed" },
      ],
    };

    render(<MemoryRouter initialEntries={["/coterie?tab=boons&view=owed-by-me"]}><CoteriePage state={state} actions={actions()} currentPlayerName="Dóra Kiss" currentSubjectId="current-character" /></MemoryRouter>);

    expect(screen.getByText("Visible by subject identity")).toBeInTheDocument();
    expect(screen.queryByText("Must not match by label")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Owed by me\s*1/ })).toBeInTheDocument();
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

    render(<MemoryRouter initialEntries={["/coterie?tab=characters"]}><CoteriePage state={state} actions={membershipActions} currentProfileId="profile-a" currentRole="player" primaryCharacterId="primary" /></MemoryRouter>);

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
    render(<MemoryRouter initialEntries={["/coterie?tab=characters"]}><CoteriePage state={{ ...seedData, characters: [otherGhoul] }} actions={actions()} currentProfileId="staff" currentRole="storyteller" /></MemoryRouter>);
    expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Claim ghoul" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Release" })).not.toBeInTheDocument();
  });
});
