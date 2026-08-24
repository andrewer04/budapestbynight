import { ArrowLeft, BookMarked, CalendarDays, ChevronRight, Clock3, Compass, MapPin, UserRound } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import type { ChronicleState } from "../types";
import { PageHeading, Section, Status } from "../components/ui";

export function ChroniclePage({ state }: { state: ChronicleState }) {
  const { sessionId } = useParams();
  if (sessionId) return <SessionDetail state={state} sessionId={sessionId} />;

  return (
    <div className="page">
      <PageHeading title="Chronicle" intro="The record we agree happened—and the questions that still keep us awake." />
      <div className="subnav" role="tablist" aria-label="Chronicle sections">
        <button className="subnav__item subnav__item--active">Sessions</button>
        <button className="subnav__item">Story so far</button>
      </div>
      <div className="content-split">
        <div className="content-main">
          <Section title="Session archive" icon={<BookMarked />}>
            <div className="session-list">
              {state.sessions.map((session) => (
                <Link className="session-row" to={`/chronicle/sessions/${session.id}`} key={session.id}>
                  <span className="session-number">{String(session.number).padStart(2, "0")}</span>
                  <span className="session-row__copy">
                    <small><CalendarDays />{session.date}</small>
                    <strong>{session.title}</strong>
                    <span>{session.summary}</span>
                    <span className="tag-row">{session.npcIds.map((id) => <em key={id}>{state.npcs.find((npc) => npc.id === id)?.name}</em>)}</span>
                  </span>
                  <ChevronRight />
                </Link>
              ))}
            </div>
          </Section>
        </div>
        <aside className="content-aside">
          <Section title="Story so far">
            <div className="story-summary">
              <h3>A city holding its breath</h3>
              <p>The coterie has uncovered a network of erased debts connecting the Prince's court to a drowned chantry beneath the Danube.</p>
              <h4>Unresolved threads</h4>
              <ul><li>Who altered the Scarlet Ledger?</li><li>Where is Miklós Varjú?</li><li>What did the bound wight demand?</li></ul>
              <small>Last updated 16 August 2026</small>
            </div>
          </Section>
        </aside>
      </div>
    </div>
  );
}

function SessionDetail({ state, sessionId }: { state: ChronicleState; sessionId: string }) {
  const session = state.sessions.find((item) => item.id === sessionId) ?? state.sessions[0];
  const linkedNpcs = state.npcs.filter((npc) => session.npcIds.includes(npc.id));
  const linkedLocations = state.locations.filter((location) => session.locationIds.includes(location.id));
  const linkedQuests = state.quests.filter((quest) => session.questIds.includes(quest.id));

  return (
    <div className="page page--detail">
      <Link className="back-link" to="/chronicle"><ArrowLeft />Back to sessions</Link>
      <header className="detail-hero detail-hero--session">
        <div>
          <span className="detail-index">Session {session.number}</span>
          <h1>{session.title}</h1>
          <div className="detail-meta"><span><CalendarDays />{session.date}</span><span><UserRound />Recap by {session.author}</span><span><Clock3 />Updated {session.updated}</span></div>
        </div>
        <Status tone="gold">Chronicle record</Status>
      </header>
      <div className="detail-layout">
        <article className="detail-article">
          <h2>What happened</h2>
          <p className="lead">{session.summary}</p>
          <h2>Major events</h2>
          <ol className="event-list">
            {session.majorEvents.map((event, index) => <li key={event}><span>{String(index + 1).padStart(2, "0")}</span><p>{event}</p></li>)}
          </ol>
          <div className="handout-block"><BookMarked /><div><strong>Water-damaged ledger</strong><span>Handout placeholder · Added by Dániel</span></div><button>Preview</button></div>
        </article>
        <aside className="detail-aside">
          <Section title="People" icon={<UserRound />}>
            <div className="reference-list">{linkedNpcs.map((npc) => <Link key={npc.id} to={`/world/npcs/${npc.id}`}><span><strong>{npc.name}</strong><small>{npc.alias}</small></span><ChevronRight /></Link>)}</div>
          </Section>
          <Section title="Places" icon={<MapPin />}>
            <div className="reference-list">{linkedLocations.map((location) => <Link key={location.id} to={`/world/locations/${location.id}`}><span><strong>{location.name}</strong><small>{location.district}</small></span><ChevronRight /></Link>)}</div>
          </Section>
          <Section title="Quests" icon={<Compass />}>
            <div className="reference-list">{linkedQuests.map((quest) => <Link key={quest.id} to="/quests"><span><strong>{quest.title}</strong><small>{quest.status}</small></span><ChevronRight /></Link>)}</div>
          </Section>
        </aside>
      </div>
    </div>
  );
}
