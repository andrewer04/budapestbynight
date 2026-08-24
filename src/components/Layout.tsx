import { useState, type PropsWithChildren } from "react";
import { Bell, BookOpen, ChevronDown, CircleUserRound, Compass, Home, Menu, MoonStar, Search, ShieldCheck, UsersRound, X } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import { CURRENT_PLAYER } from "../data";

const nav = [
  { to: "/", label: "Home", icon: Home, end: true },
  { to: "/chronicle", label: "Chronicle", icon: BookOpen },
  { to: "/quests", label: "Quests", icon: Compass },
  { to: "/coterie", label: "Coterie", icon: UsersRound },
  { to: "/my-space", label: "My Space", icon: CircleUserRound },
  { to: "/world", label: "World", icon: ShieldCheck },
];

export function Layout({ children, onOpenSearch }: PropsWithChildren<{ onOpenSearch: () => void }>) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  const closeMobile = () => setMobileOpen(false);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="topbar">
        <NavLink to="/" className="brand" aria-label="Budapest by Night home" onClick={closeMobile}>
          <span className="brand__mark" aria-hidden="true"><MoonStar /></span>
          <span className="brand__wordmark">Budapest<br />by Night</span>
        </NavLink>
        <nav className={`primary-nav${mobileOpen ? " primary-nav--open" : ""}`} aria-label="Primary navigation">
          {nav.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-link${isActive ? " nav-link--active" : ""}`} onClick={closeMobile}>
              <Icon aria-hidden="true" /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="topbar__actions">
          <button className="search-trigger" onClick={onOpenSearch} aria-label="Search shared chronicle content">
            <Search /><span>Search</span><kbd>⌘ K</kbd>
          </button>
          <button className="icon-button notification-button" aria-label="Notifications, 3 unread"><Bell /><span>3</span></button>
          <button className="profile-button" aria-label={`Open profile for ${CURRENT_PLAYER.name}`}>
            <span className="profile-button__avatar">RV</span>
            <span className="profile-button__name">{CURRENT_PLAYER.name}</span>
            <ChevronDown />
          </button>
          <button className="icon-button mobile-menu" onClick={() => setMobileOpen((open) => !open)} aria-expanded={mobileOpen} aria-label="Toggle navigation">
            {mobileOpen ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <main id="main-content" key={location.pathname}>{children}</main>
      <footer className="app-footer"><span>Budapest by Night</span><span>Player portal prototype · Local data only</span></footer>
    </div>
  );
}
