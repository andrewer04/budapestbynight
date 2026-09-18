import { fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { seedData } from "./data";
import { App } from "./App";

const mocks = vi.hoisted(() => ({
  auth: {
    status: "authenticated",
    session: null,
    user: { id: "profile-dora", email: "dora@example.test" },
    profile: {
      id: "profile-dora",
      displayName: "Dóra Kiss",
      avatarPath: null,
      onboardingCompleted: true,
      createdAt: "2026-08-25T00:00:00.000Z",
      updatedAt: "2026-08-25T00:00:00.000Z",
    },
    error: null,
    signInWithMagicLink: vi.fn(async () => undefined),
    signOut: vi.fn(async () => undefined),
    completeOnboarding: vi.fn(),
    retry: vi.fn(async () => undefined),
  },
  chronicle: {
    status: "ready",
    chronicles: [],
    activeChronicle: {
      id: "chronicle-1",
      name: "Budapest by Night",
      description: "",
      createdBy: "profile-dora",
      createdAt: "2026-08-25T00:00:00.000Z",
      updatedAt: "2026-08-25T00:00:00.000Z",
    },
    membership: {
      id: "membership-dora",
      chronicleId: "chronicle-1",
      profileId: "profile-dora",
      role: "administrator",
      status: "active",
      createdAt: "2026-08-25T00:00:00.000Z",
      updatedAt: "2026-08-25T00:00:00.000Z",
    },
    role: "administrator",
    permissions: {
      canReadShared: true,
      canEditShared: true,
      canReadPrivate: true,
      canManageMembership: true,
      canReadStorytellerContent: false,
      canScheduleReveal: false,
    },
    error: null,
    setActiveChronicle: vi.fn(),
    updateChronicle: vi.fn(),
    retry: vi.fn(async () => undefined),
  },
  portal: undefined as unknown,
}));

vi.mock("./context/AuthContext", () => ({ useAuth: () => mocks.auth }));
vi.mock("./context/ChronicleContext", () => ({ useChronicleContext: () => mocks.chronicle }));
vi.mock("./hooks/usePortalState", () => ({ usePortalState: () => mocks.portal }));

function asyncAction() {
  return vi.fn(async () => undefined);
}

function portalState() {
  return {
    state: seedData,
    loading: false,
    error: null,
    retry: asyncAction(),
    sessionActions: {
      save: asyncAction(), archive: asyncAction(), restore: asyncAction(), saveChronicle: asyncAction(),
      uploadAttachment: asyncAction(), openAttachment: vi.fn(async () => "blob:test"),
    },
    questActions: { save: asyncAction(), archive: asyncAction(), restore: asyncAction() },
    coterieActions: {
      saveInventory: asyncAction(), archiveInventory: asyncAction(), restoreInventory: asyncAction(),
      saveBoon: asyncAction(), archiveBoon: asyncAction(), restoreBoon: asyncAction(),
      saveCharacter: asyncAction(), createGhoul: asyncAction(), claimGhoul: asyncAction(), releaseGhoul: asyncAction(), archiveCharacter: asyncAction(), restoreCharacter: asyncAction(),
      saveWishlist: asyncAction(), archiveWishlist: asyncAction(), restoreWishlist: asyncAction(),
    },
    mySpaceActions: {
      saveNote: asyncAction(), toggleNotePin: asyncAction(), archiveNote: asyncAction(), restoreNote: asyncAction(),
      saveInventory: asyncAction(), archiveInventory: asyncAction(), restoreInventory: asyncAction(),
      searchPrivate: vi.fn(async () => []),
    },
    worldActions: {
      saveNpc: asyncAction(), archiveNpc: asyncAction(), restoreNpc: asyncAction(),
      saveLocation: asyncAction(), archiveLocation: asyncAction(), restoreLocation: asyncAction(),
      saveRule: asyncAction(), archiveRule: asyncAction(), restoreRule: asyncAction(),
    },
    memberships: {
      members: [], invitations: [], loading: false, error: null, retry: asyncAction(),
      invite: asyncAction(), resend: asyncAction(), revoke: asyncAction(), setRole: asyncAction(),
    },
    searchShared: vi.fn(async () => []),
  };
}

describe("App portal routing", () => {
  it("uses the authenticated profile for the dashboard greeting", async () => {
    mocks.portal = portalState();

    render(<MemoryRouter initialEntries={["/"]}><App /></MemoryRouter>);

    expect(await screen.findByRole("heading", { name: "Good evening, Dóra" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Good evening, Réka" })).not.toBeInTheDocument();
  });

  it("does not render cached chronicle data while an authenticated identity changes", () => {
    mocks.portal = portalState();
    mocks.chronicle.membership.profileId = "profile-from-previous-session";

    render(<MemoryRouter initialEntries={["/"]}><App /></MemoryRouter>);

    expect(screen.getByText("Checking your chronicle invitation…")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Good evening, Dóra" })).not.toBeInTheDocument();
    mocks.chronicle.membership.profileId = "profile-dora";
  });

  it("does not trust onboarding or portal data from a different profile identity", () => {
    mocks.portal = portalState();
    mocks.auth.profile.id = "profile-from-previous-session";

    render(<MemoryRouter initialEntries={["/"]}><App /></MemoryRouter>);

    expect(screen.getByText("Verifying your chronicle profile…")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Good evening, Dóra" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Create your chronicle profile" })).not.toBeInTheDocument();
    mocks.auth.profile.id = "profile-dora";
  });
});

it("keeps an open draft mounted after a background refresh error", async () => {
  const portal = portalState();
  mocks.portal = portal;
  const view = render(<MemoryRouter initialEntries={["/quests"]}><App /></MemoryRouter>);
  fireEvent.click(await screen.findByRole("button", { name: "Add quest" }));
  const title = screen.getByRole("textbox", { name: "Title" });
  fireEvent.change(title, { target: { value: "Unsubmitted draft" } });
  mocks.portal = { ...portal, error: "Refresh failed" };
  view.rerender(<MemoryRouter initialEntries={["/quests"]}><App /></MemoryRouter>);
  expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue("Unsubmitted draft");
  expect(screen.getByText("Refresh failed")).toBeInTheDocument();
});

it.each([
  ["/coterie?tab=characters&archived=1&page=2", "/world", "?tab=characters&archived=1&page=2"],
  [`/coterie/characters/${seedData.characters[0]!.id}?archived=1`, `/world/characters/${seedData.characters[0]!.id}`, "?archived=1"],
])("redirects legacy character URL %s with query state and history replacement", async (oldUrl, pathname, search) => {
  mocks.portal = portalState();
  const router = createMemoryRouter([{ path: "*", element: <App /> }], { initialEntries: [oldUrl] });
  render(<RouterProvider router={router} />);
  await screen.findByRole("heading", { level: 1, name: pathname === "/world" ? "World" : seedData.characters[0]!.characterName });
  expect(router.state.location.pathname).toBe(pathname);
  expect(router.state.location.search).toBe(search);
  expect(router.state.historyAction).toBe("REPLACE");
});

it("opens the story tab directly without session pagination", async () => {
  mocks.portal = { ...portalState(), page: { index: 2, hasMore: true } };
  render(<MemoryRouter initialEntries={["/chronicle?tab=story&page=3"]}><App /></MemoryRouter>);
  expect(await screen.findByRole("heading", { name: "Story so far" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Next" })).not.toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Sessions" })).not.toBeInTheDocument();
});
