import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AuthPage } from "./AuthPage";

describe("AuthPage magic-link flow", () => {
  it("submits the invited address and shows the success state", async () => {
    const user = userEvent.setup();
    let finishRequest: (() => void) | undefined;
    const onRequestLink = vi.fn(
      () => new Promise<void>((resolve) => {
        finishRequest = resolve;
      }),
    );
    render(<AuthPage onRequestLink={onRequestLink} />);

    await user.type(screen.getByRole("textbox", { name: /email address/i }), "  player@example.com  ");
    await user.click(screen.getByRole("button", { name: /email me a sign-in link/i }));

    expect(onRequestLink).toHaveBeenCalledWith("player@example.com");
    expect(screen.getByRole("button", { name: /sending/i })).toBeDisabled();

    finishRequest?.();
    expect(await screen.findByRole("status")).toHaveTextContent("Check your inbox");
    expect(screen.getByRole("status")).toHaveTextContent("player@example.com");

    await user.click(screen.getByRole("button", { name: /use another email/i }));
    expect(screen.getByRole("textbox", { name: /email address/i })).toBeInTheDocument();
  });

  it("keeps the form available and announces a request failure", async () => {
    const user = userEvent.setup();
    const onRequestLink = vi.fn().mockRejectedValue(new Error("That invitation has expired."));
    render(<AuthPage onRequestLink={onRequestLink} />);

    await user.type(screen.getByRole("textbox", { name: /email address/i }), "former@example.com");
    await user.click(screen.getByRole("button", { name: /email me a sign-in link/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("That invitation has expired.");
    expect(screen.getByRole("textbox", { name: /email address/i })).toHaveValue("former@example.com");
    expect(screen.getByRole("button", { name: /email me a sign-in link/i })).toBeEnabled();
  });

  it("shows an authentication error supplied by the route", () => {
    render(<AuthPage onRequestLink={vi.fn()} error="The sign-in link is invalid or has already been used." />);

    expect(screen.getByRole("alert")).toHaveTextContent("The sign-in link is invalid or has already been used.");
  });
});
