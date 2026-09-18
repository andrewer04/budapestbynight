import { fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { readLocale, translate } from "./i18n";

function environment(configuredLocale?: string): ImportMetaEnv {
  return { VITE_DEFAULT_LOCALE: configuredLocale } as unknown as ImportMetaEnv;
}

describe("readLocale", () => {
  it("uses Hungarian when no deployment locale is configured", () => {
    expect(readLocale(environment())).toBe("hu");
  });

  it("accepts the supported English deployment override", () => {
    expect(readLocale(environment("en"))).toBe("en");
  });

  it("falls back to Hungarian for unsupported locales", () => {
    expect(readLocale(environment("de"))).toBe("hu");
  });
});

describe("render-time translations", () => {
  it("translates interface messages without mutating user content or option values", () => {
    render(createElement("form", { "aria-label": "test form" },
      createElement("label", { htmlFor: "status" }, translate("hu", "Status")),
      createElement("select", { id: "status", name: "status", defaultValue: "Active" },
        createElement("option", { value: "Active" }, translate("hu", "Active")),
        createElement("option", { value: "Missing" }, translate("hu", "Missing")),
      ),
      createElement("p", null, "Hunger"),
    ));

    expect(screen.getByLabelText("Állapot")).toHaveValue("Active");
    expect(screen.getByRole("option", { name: "Aktív" })).toHaveValue("Active");
    expect(screen.getByText("Hunger")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Állapot"), { target: { value: "Missing" } });
    expect(new FormData(screen.getByRole("form") as HTMLFormElement).get("status")).toBe("Missing");
  });
});
