import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { seedData } from "../data";
import type { ChronicleState } from "../types";
import { Dashboard } from "./Dashboard";

describe("Dashboard shared summaries", () => {
  it("excludes private records from quest, latest-session, and wishlist previews", async () => {
    const user = userEvent.setup();
    const state: ChronicleState = {
      ...seedData,
      sessions: [{ ...seedData.sessions[0]!, id: "private-session", title: "Private latest session", visibility: "private" }, ...seedData.sessions],
      quests: [{ ...seedData.quests[0]!, id: "private-quest", title: "Private active quest", visibility: "private", status: "ongoing" }, ...seedData.quests],
      wishlist: [{ ...seedData.wishlist[0]!, id: "private-wish", name: "Private wish", visibility: "private" }, ...seedData.wishlist],
      boons: [
        { ...seedData.boons[0]!, id: "subject-match", debtor: "A historical label", debtorSubjectId: "current-character", creditorSubjectId: "other-subject", status: "Owed" },
        { ...seedData.boons[1]!, id: "label-only-impostor", debtor: "Dóra Kiss", debtorSubjectId: "someone-else", creditorSubjectId: "other-subject", status: "Owed" },
      ],
    };

    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<Dashboard state={state} currentPlayerName="Dóra Kiss" currentSubjectId="current-character" />} />
          <Route path="/chronicle/sessions/private-session" element={<p>Opened private session</p>} />
          <Route path="/chronicle/sessions/session-18" element={<p>Opened shared session</p>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.queryByText("Private active quest")).not.toBeInTheDocument();
    expect(screen.queryByText("Private wish")).not.toBeInTheDocument();
    expect(screen.getAllByText("The Gellért Cipher").length).toBeGreaterThan(0);
    expect(screen.getByText("Access to the Elysium archives")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /1\s*Owed by me/ })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /View latest session/i }));
    expect(screen.getByText("Opened shared session")).toBeInTheDocument();
    expect(screen.queryByText("Opened private session")).not.toBeInTheDocument();
  });
});
