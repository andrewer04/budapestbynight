import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { seedData } from "../data";
import { AdminMembershipPage, type MembershipAdminActions } from "./AdminMembershipPage";

function actions(): MembershipAdminActions {
  return {
    invite: vi.fn(async () => undefined),
    resend: vi.fn(async () => undefined),
    revoke: vi.fn(async () => undefined),
    setRole: vi.fn(async () => undefined),
    retry: vi.fn(),
  };
}

describe("character-backed invitations", () => {
  it("requires an available character for Player invitations", async () => {
    const user = userEvent.setup();
    const membershipActions = actions();
    const [available, owned, reserved] = seedData.characters;
    const ghoul = { ...reserved!, id: "ghoul-1", characterName: "Available Ghoul", characterKind: "ghoul" as const };
    render(<AdminMembershipPage
      memberships={[]}
      invitations={[{ id: "invite-1", chronicleId: "chronicle", email: "reserved@example.test", role: "player", characterId: reserved!.id, status: "pending", lastSentAt: new Date().toISOString(), createdAt: new Date().toISOString() }]}
      characters={[available!, { ...owned!, profileId: "profile-1" }, reserved!, ghoul]}
      actions={membershipActions}
      loading={false}
      currentProfileId="admin"
    />);

    await user.click(screen.getByRole("button", { name: /Invite member/i }));
    const character = screen.getByRole("combobox", { name: "Character" });
    expect(within(character).getByRole("option", { name: available!.characterName })).toBeInTheDocument();
    expect(within(character).queryByRole("option", { name: owned!.characterName })).not.toBeInTheDocument();
    expect(within(character).queryByRole("option", { name: reserved!.characterName })).not.toBeInTheDocument();
    expect(within(character).queryByRole("option", { name: ghoul.characterName })).not.toBeInTheDocument();

    await user.type(screen.getByRole("textbox", { name: "Email address" }), "player@example.test");
    await user.selectOptions(character, available!.id);
    await user.click(screen.getByRole("button", { name: "Send invitation" }));
    expect(membershipActions.invite).toHaveBeenCalledWith("player@example.test", "player", available!.id);
  });

  it("does not request a character for staff invitations", async () => {
    const user = userEvent.setup();
    render(<AdminMembershipPage memberships={[]} invitations={[]} characters={seedData.characters} actions={actions()} loading={false} currentProfileId="admin" />);
    await user.click(screen.getByRole("button", { name: /Invite member/i }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Role" }), "storyteller");
    expect(screen.queryByRole("combobox", { name: "Character" })).not.toBeInTheDocument();
  });
});
