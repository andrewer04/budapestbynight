import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { seedData } from "../data";
import type { ChronicleState } from "../types";
import { CoteriePage, type CoterieActions } from "./CoteriePage";

function actions(): CoterieActions {
  const action = vi.fn(async () => undefined);
  return {
    saveInventory: action, archiveInventory: action, restoreInventory: action,
    saveBoon: action, archiveBoon: action, restoreBoon: action,
    saveCharacter: action, createGhoul: action, claimGhoul: action, releaseGhoul: action, archiveCharacter: action, restoreCharacter: action,
    saveWishlist: action, archiveWishlist: action, restoreWishlist: action,
  };
}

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
