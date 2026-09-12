import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { seedData } from "../data";
import type { Membership } from "../lib/models";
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
  it("removes revoked members and updates the count after refreshing", () => {
    const member: Membership = { id: "member", chronicleId: "chronicle", profileId: "player", role: "player", status: "active", primaryCharacterId: null, createdAt: "", updatedAt: "" };
    const props = { invitations: [], characters: [], actions: actions(), loading: false, currentProfileId: "admin" };
    const { rerender } = render(<AdminMembershipPage {...props} memberships={[member]} />);
    const grid = screen.getByRole("region", { name: "Active membership" });
    expect(within(grid).getByText("1 members")).toBeInTheDocument();
    expect(within(grid).getByRole("button", { name: "Revoke" })).toBeInTheDocument();
    rerender(<AdminMembershipPage {...props} memberships={[{ ...member, status: "revoked" }]} />);
    expect(within(grid).getByText("0 members")).toBeInTheDocument();
    expect(within(grid).queryByText("Pending profile")).not.toBeInTheDocument();
    expect(within(grid).queryByRole("button", { name: "Revoke" })).not.toBeInTheDocument();
    expect(within(grid).getByText("No members found")).toBeInTheDocument();
  });

  it("keeps pending members available for revocation", () => {
    const member: Membership = { id: "member", chronicleId: "chronicle", profileId: "player", role: "player", status: "invited", primaryCharacterId: null, createdAt: "", updatedAt: "" };
    render(<AdminMembershipPage memberships={[member]} invitations={[]} characters={[]} actions={actions()} loading={false} currentProfileId="admin" />);
    expect(screen.getByRole("button", { name: "Revoke" })).toBeEnabled();
    expect(screen.getByText("1 members")).toBeInTheDocument();
  });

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
