import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { BookOpenText, Compass, MapPin, Search, UserRound } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { ChronicleState } from "../types";
import { Dialog } from "./ui";

type SearchResult = { id: string; type: "Session" | "Quest" | "NPC" | "Location"; title: string; detail: string; path: string };

const resultIcons = { Session: BookOpenText, Quest: Compass, NPC: UserRound, Location: MapPin };

export function SearchPanel({ state, onClose }: { state: ChronicleState; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query.trim().toLocaleLowerCase());
  const navigate = useNavigate();

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const results = useMemo(() => {
    const all: SearchResult[] = [
      ...state.sessions.map((item) => ({ id: item.id, type: "Session" as const, title: `Session ${item.number} — ${item.title}`, detail: item.summary, path: `/chronicle/sessions/${item.id}` })),
      ...state.quests.map((item) => ({ id: item.id, type: "Quest" as const, title: item.title, detail: `${item.description} ${item.location}`, path: "/quests" })),
      ...state.npcs.map((item) => ({ id: item.id, type: "NPC" as const, title: item.name, detail: `${item.alias} · ${item.faction} · ${item.description}`, path: `/world/npcs/${item.id}` })),
      ...state.locations.map((item) => ({ id: item.id, type: "Location" as const, title: item.name, detail: `${item.district} · ${item.description}`, path: `/world/locations/${item.id}` })),
    ];
    if (!deferredQuery) return all.slice(0, 6);
    return all.filter((item) => `${item.title} ${item.detail}`.toLocaleLowerCase().includes(deferredQuery)).slice(0, 10);
  }, [deferredQuery, state]);

  const openResult = (result: SearchResult) => {
    navigate(result.path);
    onClose();
  };

  return (
    <Dialog title="Search the chronicle" description="Shared sessions, quests, NPCs, and locations. Private notes stay in My Space." onClose={onClose} wide>
      <div className="search-box">
        <Search aria-hidden="true" />
        <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Try ‘river’, ‘Ágnes’, or ‘cipher’" aria-label="Search query" />
        <kbd>Esc</kbd>
      </div>
      <div className="search-results" aria-live="polite">
        <p className="search-results__label">{deferredQuery ? `${results.length} shared results` : "Recently relevant"}</p>
        {results.length ? results.map((result) => {
          const Icon = resultIcons[result.type];
          return (
            <button key={`${result.type}-${result.id}`} className="search-result" onClick={() => openResult(result)}>
              <span className="search-result__icon"><Icon /></span>
              <span><strong>{result.title}</strong><small>{result.type} · {result.detail}</small></span>
            </button>
          );
        }) : <div className="empty-search"><strong>No shared records found</strong><span>Try a person, place, session, or quest name.</span></div>}
      </div>
    </Dialog>
  );
}
