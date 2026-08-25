import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { BookOpenText, Compass, MapPin, PackageOpen, RefreshCw, ScrollText, Search, UserRound } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { ChronicleState } from "../types";
import { Button, Dialog, InlineNotice } from "./ui";

export interface SharedSearchHit {
  entityType: "session" | "quest" | "npc" | "location" | "rule" | "inventory";
  entityId: string;
  title: string;
  excerpt: string;
  rank?: number;
  scope: "shared";
}

type SearchResult = SharedSearchHit & { path: string };
const resultIcons = { session: BookOpenText, quest: Compass, npc: UserRound, location: MapPin, rule: ScrollText, inventory: PackageOpen };
const resultLabels = { session: "Session", quest: "Quest", npc: "NPC", location: "Location", rule: "Rule", inventory: "Inventory" };
const pathFor = (hit: SharedSearchHit) => hit.entityType === "session" ? `/chronicle/sessions/${hit.entityId}` : hit.entityType === "quest" ? "/quests" : hit.entityType === "npc" ? `/world/npcs/${hit.entityId}` : hit.entityType === "location" ? `/world/locations/${hit.entityId}` : hit.entityType === "rule" ? "/world?tab=rules" : "/coterie?tab=inventory";

export function SearchPanel({ state, onClose, searchShared }: { state: ChronicleState; onClose: () => void; searchShared: (query: string) => Promise<SharedSearchHit[]> }) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchResult[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const deferredQuery = useDeferredValue(query.trim());
  const navigate = useNavigate();

  const recent = useMemo<SearchResult[]>(() => [
    ...state.sessions.filter((item) => !item.archivedAt && (item.visibility ?? "shared") === "shared").slice(0, 2).map((item) => ({ entityId: item.id, entityType: "session" as const, title: `Session ${item.number} — ${item.title}`, excerpt: item.summary, path: `/chronicle/sessions/${item.id}`, scope: "shared" as const })),
    ...state.quests.filter((item) => !item.archivedAt && (item.visibility ?? "shared") === "shared").slice(0, 2).map((item) => ({ entityId: item.id, entityType: "quest" as const, title: item.title, excerpt: item.description, path: "/quests", scope: "shared" as const })),
    ...state.npcs.filter((item) => !item.archivedAt && (item.visibility ?? "shared") === "shared").slice(0, 1).map((item) => ({ entityId: item.id, entityType: "npc" as const, title: item.name, excerpt: `${item.alias} · ${item.description}`, path: `/world/npcs/${item.id}`, scope: "shared" as const })),
    ...state.locations.filter((item) => !item.archivedAt && (item.visibility ?? "shared") === "shared").slice(0, 1).map((item) => ({ entityId: item.id, entityType: "location" as const, title: item.name, excerpt: item.description, path: `/world/locations/${item.id}`, scope: "shared" as const })),
  ], [state.locations, state.npcs, state.quests, state.sessions]);

  useEffect(() => {
    if (!deferredQuery) { setHits(null); setError(null); setLoading(false); return; }
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const results = await searchShared(deferredQuery);
        if (active) setHits(results.filter((hit) => hit.scope === "shared").map((hit) => ({ ...hit, path: pathFor(hit) })));
      } catch (searchError) {
        if (active) { setHits([]); setError(searchError instanceof Error ? searchError.message : "Shared search could not be completed."); }
      } finally {
        if (active) setLoading(false);
      }
    }, 220);
    return () => { active = false; window.clearTimeout(timer); };
  }, [deferredQuery, retryKey, searchShared]);

  const results = deferredQuery ? hits ?? [] : recent;
  const openResult = (result: SearchResult) => { navigate(result.path); onClose(); };

  return (
    <Dialog title="Search the chronicle" description="Shared sessions, quests, NPCs, locations, rules, and inventory. Private content uses a separate owner-scoped search." onClose={onClose} wide>
      <div className="search-box"><Search aria-hidden="true" /><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Try ‘river’, ‘Ágnes’, or ‘cipher’" aria-label="Search shared chronicle" /><kbd>Esc</kbd></div>
      {error ? <InlineNotice tone="danger">{error} <Button variant="ghost" onClick={() => setRetryKey((key) => key + 1)}><RefreshCw />Retry</Button></InlineNotice> : null}
      <div className="search-results" aria-live="polite" aria-busy={loading}>
        <p className="search-results__label">{loading ? "Searching shared records…" : deferredQuery ? `${results.length} shared results` : "Recently relevant"}</p>
        {results.length ? results.map((result) => { const Icon = resultIcons[result.entityType]; return <button key={`${result.entityType}-${result.entityId}`} className="search-result" onClick={() => openResult(result)}><span className="search-result__icon"><Icon /></span><span><strong>{result.title}</strong><small>{resultLabels[result.entityType]} · {result.excerpt}</small></span></button>; }) : !loading ? <div className="empty-search"><strong>No shared records found</strong><span>Try a person, place, session, quest, rule, or item name.</span></div> : null}
      </div>
    </Dialog>
  );
}
