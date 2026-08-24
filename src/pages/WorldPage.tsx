import { ArrowLeft, BookOpenText, Building2, CalendarDays, ChevronRight, Compass, MapPin, ScrollText, Search, Shield, UserRound } from "lucide-react";
import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import type { ChronicleState } from "../types";
import { PageHeading, Section, Status } from "../components/ui";

export function WorldPage({ state }: { state: ChronicleState }) {
  const { npcId, locationId } = useParams();
  if (npcId) return <NpcDetail state={state} npcId={npcId} />;
  if (locationId) return <LocationDetail state={state} locationId={locationId} />;
  return <WorldDirectory state={state} />;
}

function WorldDirectory({ state }: { state: ChronicleState }) {
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const tab = params.get("tab") ?? "npcs";
  const setTab = (next: string) => setParams(next === "npcs" ? {} : { tab: next });
  const normalized = query.toLocaleLowerCase();
  return (
    <div className="page">
      <PageHeading title="World" intro="People, places, and rules that shape the city after dark." />
      <div className="subnav" role="tablist" aria-label="World sections"><button className={`subnav__item${tab === "npcs" ? " subnav__item--active" : ""}`} onClick={() => setTab("npcs")}>NPC diary</button><button className={`subnav__item${tab === "locations" ? " subnav__item--active" : ""}`} onClick={() => setTab("locations")}>Locations</button><button className={`subnav__item${tab === "rules" ? " subnav__item--active" : ""}`} onClick={() => setTab("rules")}>Homebrew rules</button></div>
      <label className="directory-search"><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Search ${tab === "npcs" ? "people" : tab === "locations" ? "places" : "rules"}`} /></label>
      {tab === "npcs" ? <div className="npc-grid">{state.npcs.filter((npc) => `${npc.name} ${npc.alias} ${npc.faction}`.toLocaleLowerCase().includes(normalized)).map((npc) => <Link className="npc-card" to={`/world/npcs/${npc.id}`} key={npc.id}>{npc.image ? <img src={npc.image} alt={`Portrait of ${npc.name}`} /> : <div className="npc-card__placeholder"><UserRound /></div>}<div className="npc-card__content"><div><Status tone={npc.status === "Missing" ? "amber" : "green"}>{npc.status}</Status><span>{npc.faction}</span></div><h2>{npc.name}</h2><p>{npc.alias}</p><small>{npc.relationship}</small><span className="npc-card__link">Open dossier <ChevronRight /></span></div></Link>)}</div> : null}
      {tab === "locations" ? <div className="location-list">{state.locations.filter((location) => `${location.name} ${location.district} ${location.description}`.toLocaleLowerCase().includes(normalized)).map((location) => <Link key={location.id} to={`/world/locations/${location.id}`}><span className="location-list__mark"><Building2 /></span><span><small>{location.district}</small><strong>{location.name}</strong><p>{location.description}</p></span><Status tone={location.status === "Compromised" ? "red" : "gold"}>{location.status}</Status><ChevronRight /></Link>)}</div> : null}
      {tab === "rules" ? <RulesView query={normalized} /> : null}
    </div>
  );
}

function NpcDetail({ state, npcId }: { state: ChronicleState; npcId: string }) {
  const npc = state.npcs.find((item) => item.id === npcId) ?? state.npcs[0];
  const locations = state.locations.filter((item) => npc.locationIds.includes(item.id));
  const sessions = state.sessions.filter((item) => npc.sessionIds.includes(item.id));
  const quests = state.quests.filter((item) => npc.questIds.includes(item.id));
  const boons = state.boons.filter((item) => item.creditor === npc.name || item.debtor === npc.name);
  return (
    <div className="page page--detail">
      <Link className="back-link" to="/world"><ArrowLeft />Back to NPC diary</Link>
      <div className="npc-detail">
        <div className="npc-detail__portrait">{npc.image ? <img src={npc.image} alt={`Portrait of ${npc.name}`} /> : <UserRound />}</div>
        <div className="npc-detail__main">
          <header><div><span>{npc.alias}</span><h1>{npc.name}</h1><p>{npc.relationship}</p></div><Status tone={npc.status === "Missing" ? "amber" : "green"}>{npc.status}</Status></header>
          <div className="npc-facts"><div><small>Faction</small><strong>{npc.faction}</strong></div><div><small>First appearance</small><strong>{npc.firstAppearance}</strong></div></div>
          <section className="prose-section"><h2>What we know</h2><p>{npc.description}</p><blockquote>“Every archive is a portrait of whoever decided what to omit.”</blockquote></section>
          <section className="connections"><h2>Known connections</h2><div>{locations.map((location) => <Link to={`/world/locations/${location.id}`} key={location.id}><MapPin /><span><small>{location.district}</small><strong>{location.name}</strong></span><ChevronRight /></Link>)}</div></section>
        </div>
        <aside className="npc-detail__aside">
          <Section title="Connected records" icon={<Shield />}>
            <div className="record-counts"><Link to="/chronicle"><strong>{sessions.length}</strong><span>Sessions</span></Link><Link to="/quests"><strong>{quests.length}</strong><span>Quests</span></Link><Link to="/coterie?tab=boons"><strong>{boons.length}</strong><span>Boons</span></Link></div>
          </Section>
          <Section title="Recent appearances" icon={<BookOpenText />}>
            <div className="reference-list">{sessions.map((session) => <Link key={session.id} to={`/chronicle/sessions/${session.id}`}><span><strong>Session {session.number}</strong><small>{session.title}</small></span><ChevronRight /></Link>)}</div>
          </Section>
        </aside>
      </div>
    </div>
  );
}

function LocationDetail({ state, locationId }: { state: ChronicleState; locationId: string }) {
  const location = state.locations.find((item) => item.id === locationId) ?? state.locations[0];
  const npcs = state.npcs.filter((item) => location.npcIds.includes(item.id));
  const sessions = state.sessions.filter((item) => location.sessionIds.includes(item.id));
  const quests = state.quests.filter((item) => location.questIds.includes(item.id));
  return (
    <div className="page page--detail">
      <Link className="back-link" to="/world?tab=locations"><ArrowLeft />Back to locations</Link>
      <header className="location-hero"><div className="location-hero__map" aria-hidden="true" /><div><span><MapPin />{location.district}</span><h1>{location.name}</h1><p>{location.importance}</p><Status tone={location.status === "Compromised" ? "red" : "gold"}>{location.status}</Status></div></header>
      <div className="detail-layout"><article className="detail-article"><h2>About this place</h2><p className="lead">{location.description}</p><h2>Known details</h2><div className="location-facts"><div><small>Access</small><strong>After closing, eastern service gate</strong></div><div><small>Last verified</small><strong>Session 18 · 15 August</strong></div><div><small>Risk</small><strong>Moderate · watcher reported nearby</strong></div></div></article><aside className="detail-aside"><Section title="People" icon={<UserRound />}><div className="reference-list">{npcs.map((npc) => <Link key={npc.id} to={`/world/npcs/${npc.id}`}><span><strong>{npc.name}</strong><small>{npc.relationship}</small></span><ChevronRight /></Link>)}</div></Section><Section title="Connected records" icon={<Compass />}><div className="reference-list">{quests.map((quest) => <Link key={quest.id} to="/quests"><span><strong>{quest.title}</strong><small>{quest.status}</small></span><ChevronRight /></Link>)}{sessions.map((session) => <Link key={session.id} to={`/chronicle/sessions/${session.id}`}><span><strong>Session {session.number}</strong><small>{session.title}</small></span><ChevronRight /></Link>)}</div></Section></aside></div>
    </div>
  );
}

function RulesView({ query }: { query: string }) {
  const rules = [
    { title: "Hunger at session start", category: "Hunger", text: "Begin each session at Hunger 1 unless the previous session ended during the same night.", updated: "12 August 2026" },
    { title: "Flashback preparation", category: "Chronicle", text: "Once per session, spend 1 Willpower to establish a reasonable preparation made before the current scene.", updated: "2 July 2026" },
    { title: "Boon disputes", category: "Social", text: "A disputed boon remains active until witnessed arbitration or a court ruling resolves it.", updated: "18 June 2026" },
  ].filter((rule) => `${rule.title} ${rule.category} ${rule.text}`.toLocaleLowerCase().includes(query));
  return <div className="rules-list">{rules.map((rule) => <article key={rule.title}><div><ScrollText /><span><small>{rule.category}</small><h2>{rule.title}</h2></span></div><p>{rule.text}</p><span><CalendarDays />Last updated {rule.updated}</span></article>)}</div>;
}
