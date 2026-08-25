import { render, screen } from "@testing-library/react";
import { Fragment, createElement } from "react";
import { describe, expect, it } from "vitest";
import { Localization, readLocale } from "./i18n";

function environment(locale?: string): ImportMetaEnv {
  return { VITE_DEFAULT_LOCALE: locale } as unknown as ImportMetaEnv;
}

describe("readLocale", () => {
  it("uses Hungarian when no deployment locale is configured", () => {
    expect(readLocale(environment())).toBe("hu");
  });

  it("accepts the supported English override for a deployment", () => {
    expect(readLocale(environment("en"))).toBe("en");
  });

  it("fails safely to Hungarian for an unsupported locale", () => {
    expect(readLocale(environment("de"))).toBe("hu");
  });

  it("localizes dialog copy, compound labels, and dynamic priority labels", () => {
    render(
      createElement(
        Fragment,
        null,
        createElement(Localization),
        createElement("p", null, "Shared quests are visible to every chronicle member. Private quests remain owner-scoped."),
        createElement("small", null, "Markdown is supported; raw HTML is ignored."),
        createElement("p", null, "Connections use real indexed relationships and the last saved version is checked before update."),
        createElement("span", null, "Storyteller only"),
        createElement("span", null, "Scheduled reveal"),
        createElement("a", null, "Back to sessions"),
        createElement("span", null, "Recap by "),
        createElement("span", null, "Chronicle record"),
        createElement("h2", null, "What happened"),
        createElement("h2", null, "Major events"),
        createElement("h2", null, "Places"),
        createElement("span", null, "ongoing"),
        createElement("span", null, "Attach an image or PDF"),
        createElement("label", null, createElement("span", null, "Role for "), createElement("span", null, "Réka Varga")),
        createElement("button", { "aria-label": "Close dialog" }, "close"),
        createElement("button", { "aria-label": "urgent priority" }, "urgent"),
      ),
    );

    expect(screen.getByText("A megosztott küldetéseket minden krónikatag láthatja. A privát küldetések csak a tulajdonoshoz tartoznak.")).toBeInTheDocument();
    expect(screen.getByText("A Markdown támogatott; a nyers HTML figyelmen kívül marad.")).toBeInTheDocument();
    expect(screen.getByText("A kapcsolatok valódi, indexelt hivatkozásokat használnak, és frissítés előtt a rendszer ellenőrzi az utoljára mentett verziót.")).toBeInTheDocument();
    expect(screen.getByText("Csak mesélőknek")).toBeInTheDocument();
    expect(screen.getByText("Időzített felfedés")).toBeInTheDocument();
    expect(screen.getByText("Vissza az alkalmakhoz")).toBeInTheDocument();
    expect(screen.getByText("Összefoglaló készítette:", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("Krónikarekord")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Mi történt" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Főbb események" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Helyszínek" })).toBeInTheDocument();
    expect(screen.getByText("folyamatban")).toBeInTheDocument();
    expect(screen.getByText("Kép vagy PDF csatolása")).toBeInTheDocument();
    expect(screen.getByText("Szerepkör:", { exact: false }).closest("label")).toHaveTextContent("Szerepkör: Réka Varga");
    expect(screen.getByRole("button", { name: "Párbeszédablak bezárása" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "sürgős prioritás" })).toBeInTheDocument();
  });
});
