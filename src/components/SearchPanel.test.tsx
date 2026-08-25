import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { seedData } from "../data";
import type { ChronicleState } from "../types";
import { SearchPanel } from "./SearchPanel";

describe("SearchPanel privacy", () => {
  it("never labels private records as recently relevant shared results", () => {
    const state: ChronicleState = {
      ...seedData,
      sessions: [{ ...seedData.sessions[0]!, id: "private-session", title: "Private session", visibility: "private" }, ...seedData.sessions],
      quests: [{ ...seedData.quests[0]!, id: "private-quest", title: "Private quest", visibility: "private" }, ...seedData.quests],
      npcs: [{ ...seedData.npcs[0]!, id: "private-npc", name: "Private NPC", visibility: "private" }, ...seedData.npcs],
      locations: [{ ...seedData.locations[0]!, id: "private-location", name: "Private location", visibility: "private" }, ...seedData.locations],
    };

    render(
      <MemoryRouter>
        <SearchPanel state={state} onClose={vi.fn()} searchShared={vi.fn(async () => [])} />
      </MemoryRouter>,
    );

    expect(screen.getByText("Recently relevant")).toBeInTheDocument();
    expect(screen.queryByText(/Private session/)).not.toBeInTheDocument();
    expect(screen.queryByText("Private quest")).not.toBeInTheDocument();
    expect(screen.queryByText("Private NPC")).not.toBeInTheDocument();
    expect(screen.queryByText("Private location")).not.toBeInTheDocument();
    expect(screen.getByText(/Beneath the Danube/)).toBeInTheDocument();
  });
});
