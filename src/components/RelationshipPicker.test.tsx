import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { beforeEach, expect, it } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import { ChronicleProvider } from "../context/ChronicleContext";
import { queryClient } from "../lib/queryClient";
import { getDemoState, resetDemoState, updateDemoState } from "../services/demoStore";
import { RelationshipPicker } from "./RelationshipPicker";

beforeEach(() => { resetDemoState(); queryClient.clear(); });

it("submits existing and newly selected references across pages and searches", async () => {
  const base = getDemoState().npcs[0]!;
  updateDemoState("world", (state) => ({ ...state, npcs: Array.from({ length: 40 }, (_, index) => ({ ...base, id: `npc-${index}`, name: `Reference ${index}` })) }));
  const view = render(<AuthProvider><ChronicleProvider><form>
    <RelationshipPicker title="People" name="npcIds" options={[]} selected={["npc-39"]} />
  </form></ChronicleProvider></AuthProvider>);
  await screen.findByRole("checkbox", { name: "Reference 39" });
  await screen.findByRole("checkbox", { name: "Reference 0" });
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await screen.findByRole("checkbox", { name: "Reference 30" });
  fireEvent.click(screen.getByRole("checkbox", { name: "Reference 30" }));
  fireEvent.click(screen.getByRole("button", { name: "Previous" }));
  await screen.findByRole("checkbox", { name: "Reference 0" });
  fireEvent.change(screen.getByRole("textbox", { name: "Search" }), { target: { value: "Reference 1" } });
  await waitFor(() => expect(new FormData(view.container.querySelector("form")!).getAll("npcIds")).toEqual(["npc-30", "npc-39"]));
  expect(screen.getByRole("checkbox", { name: "Reference 39" })).toBeChecked();
  expect(screen.getByRole("checkbox", { name: "Reference 30" })).toBeChecked();
});
