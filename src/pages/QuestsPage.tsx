import { CalendarClock, ChevronRight, CircleCheckBig, Filter, MapPin, Plus, Search } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import type { ChronicleState, QuestStatus } from "../types";
import { PageHeading, PriorityMark } from "../components/ui";

const columns: { status: QuestStatus; title: string; description: string }[] = [
  { status: "upcoming", title: "Upcoming", description: "On the horizon" },
  { status: "ongoing", title: "Ongoing", description: "Demands attention" },
  { status: "completed", title: "Completed", description: "Preserved for the record" },
];

export function QuestsPage({ state }: { state: ChronicleState }) {
  const [query, setQuery] = useState("");
  const [owner, setOwner] = useState("All owners");
  const deferredQuery = useDeferredValue(query.toLocaleLowerCase());
  const filtered = useMemo(() => state.quests.filter((quest) => {
    const matchesQuery = `${quest.title} ${quest.description} ${quest.location}`.toLocaleLowerCase().includes(deferredQuery);
    const matchesOwner = owner === "All owners" || quest.owner === owner;
    return matchesQuery && matchesOwner;
  }), [deferredQuery, owner, state.quests]);

  return (
    <div className="page page--quests">
      <PageHeading title="Quests" intro="Promises, leads, and unfinished business across the city." actions={<button className="button button--primary"><Plus />Add quest</button>} />
      <div className="board-toolbar">
        <label className="inline-search"><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search quests" aria-label="Search quests" /></label>
        <label className="select-field"><Filter /><select value={owner} onChange={(event) => setOwner(event.target.value)} aria-label="Filter by owner"><option>All owners</option><option>Coterie</option><option>Réka</option><option>Márton</option><option>Ilona</option></select></label>
      </div>
      <div className="quest-board">
        {columns.map((column) => {
          const quests = filtered.filter((quest) => quest.status === column.status);
          return (
            <section className="quest-column" key={column.status}>
              <header><div><h2>{column.title}</h2><p>{column.description}</p></div><span>{quests.length}</span></header>
              <div className="quest-column__body">
                {quests.map((quest) => (
                  <article className="quest-card" key={quest.id}>
                    <div className="quest-card__top"><PriorityMark priority={quest.priority} /><span>{quest.owner}</span></div>
                    <h3>{quest.title}</h3>
                    <p>{quest.description}</p>
                    <div className="quest-card__meta"><span><MapPin />{quest.location}</span>{quest.due ? <span><CalendarClock />{quest.due}</span> : null}</div>
                    {quest.outcome ? <div className="quest-outcome"><CircleCheckBig />{quest.outcome}</div> : null}
                    <button className="quest-card__open">Open details <ChevronRight /></button>
                  </article>
                ))}
                {!quests.length ? <div className="quest-column__empty">Nothing here matches this view.</div> : null}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
