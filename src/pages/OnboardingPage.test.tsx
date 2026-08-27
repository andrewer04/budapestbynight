import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { OnboardingPage } from "./OnboardingPage";

describe("OnboardingPage", () => {
  it("registers only the profile display name", async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn(async () => undefined);
    render(<OnboardingPage email="player@example.test" onComplete={onComplete} />);

    expect(screen.queryByRole("textbox", { name: "Character name" })).not.toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "Display name" }), "Dóra Kiss");
    await user.click(screen.getByRole("button", { name: /Enter the chronicle/i }));
    expect(onComplete).toHaveBeenCalledWith({ displayName: "Dóra Kiss", avatarFile: undefined });
  });
});
