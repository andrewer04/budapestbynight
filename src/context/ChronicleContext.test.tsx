import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChronicleAccess } from "../services/chronicleService";
import { ChronicleProvider, useChronicleContext } from "./ChronicleContext";

const mocks = vi.hoisted(() => ({
  auth: {
    status: "authenticated" as const,
    user: { id: "member-a", email: "player@example.test" },
  },
  listForCurrentUser: vi.fn(),
}));

vi.mock("./AuthContext", () => ({ useAuth: () => mocks.auth }));
vi.mock("../services/chronicleService", async (importOriginal) => {
  const original = await importOriginal<typeof import("../services/chronicleService")>();
  return {
    ...original,
    chronicleService: {
      ...original.chronicleService,
      listForCurrentUser: mocks.listForCurrentUser,
    },
  };
});

const access: ChronicleAccess = {
  chronicle: {
    id: "chronicle-a",
    name: "Budapest by Night",
    description: "A chronicle",
    createdBy: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  membership: {
    id: "membership-a",
    chronicleId: "chronicle-a",
    profileId: "member-a",
    role: "player",
    status: "active",
    primaryCharacterId: "character-a",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    chronicle: {
      id: "chronicle-a",
      name: "Budapest by Night",
      description: "A chronicle",
      createdBy: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  },
};

const coMemberAccess: ChronicleAccess = {
  chronicle: {
    ...access.chronicle,
    id: "chronicle-admin",
    name: "Another chronicle",
  },
  membership: {
    ...access.membership,
    id: "membership-admin",
    chronicleId: "chronicle-admin",
    profileId: "other-admin",
    role: "administrator",
    chronicle: undefined,
  },
};

function Wrapper({ children }: { children: ReactNode }) {
  return <ChronicleProvider>{children}</ChronicleProvider>;
}

describe("ChronicleProvider membership revalidation", () => {
  beforeEach(() => {
    mocks.listForCurrentUser.mockReset().mockResolvedValue([access]);
  });

  it("passes the authenticated identity and never selects a co-member result", async () => {
    mocks.listForCurrentUser.mockResolvedValueOnce([coMemberAccess, access]);

    const { result } = renderHook(() => useChronicleContext(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(mocks.listForCurrentUser).toHaveBeenCalledWith("member-a");
    expect(result.current.chronicles.map((chronicle) => chronicle.id)).toEqual(["chronicle-a"]);
    expect(result.current.activeChronicle?.id).toBe("chronicle-a");
    expect(result.current.membership?.profileId).toBe("member-a");
    expect(result.current.role).toBe("player");
  });

  it("removes stale access and permissions when a focused tab discovers revocation", async () => {
    const { result } = renderHook(() => useChronicleContext(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.activeChronicle?.id).toBe("chronicle-a");
    expect(result.current.permissions.canReadShared).toBe(true);

    mocks.listForCurrentUser.mockResolvedValueOnce([]);
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });

    await waitFor(() => expect(result.current.status).toBe("no_membership"));
    expect(result.current.activeChronicle).toBeNull();
    expect(result.current.membership).toBeNull();
    expect(result.current.role).toBeNull();
    expect(result.current.permissions.canReadShared).toBe(false);
  });

  it("does not restore stale access when an older revalidation resolves last", async () => {
    let resolveOlder: ((value: ChronicleAccess[]) => void) | undefined;
    let resolveNewer: ((value: ChronicleAccess[]) => void) | undefined;
    mocks.listForCurrentUser
      .mockResolvedValueOnce([access])
      .mockImplementationOnce(() => new Promise((resolve) => { resolveOlder = resolve; }))
      .mockImplementationOnce(() => new Promise((resolve) => { resolveNewer = resolve; }));

    const { result } = renderHook(() => useChronicleContext(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.status).toBe("ready"));

    act(() => window.dispatchEvent(new Event("focus")));
    act(() => window.dispatchEvent(new Event("focus")));
    await waitFor(() => expect(resolveOlder).toBeTypeOf("function"));
    await waitFor(() => expect(resolveNewer).toBeTypeOf("function"));

    await act(async () => resolveNewer?.([]));
    await waitFor(() => expect(result.current.status).toBe("no_membership"));
    await act(async () => resolveOlder?.([access]));

    expect(result.current.status).toBe("no_membership");
    expect(result.current.activeChronicle).toBeNull();
    expect(result.current.permissions.canReadShared).toBe(false);
  });
});
