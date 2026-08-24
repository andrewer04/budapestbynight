import { useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { SearchPanel } from "./components/SearchPanel";
import { useChronicle } from "./hooks/useChronicle";
import { ChroniclePage } from "./pages/ChroniclePage";
import { CoteriePage } from "./pages/CoteriePage";
import { Dashboard } from "./pages/Dashboard";
import { MySpacePage } from "./pages/MySpacePage";
import { QuestsPage } from "./pages/QuestsPage";
import { WorldPage } from "./pages/WorldPage";

export function App() {
  const { state, saveNote, toggleNotePin, archiveNote, addBoon, fulfillBoon, addInventoryItem } = useChronicle();
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLocaleLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  return (
    <Layout onOpenSearch={() => setSearchOpen(true)}>
      <Routes>
        <Route path="/" element={<Dashboard state={state} />} />
        <Route path="/chronicle" element={<ChroniclePage state={state} />} />
        <Route path="/chronicle/sessions/:sessionId" element={<ChroniclePage state={state} />} />
        <Route path="/quests" element={<QuestsPage state={state} />} />
        <Route path="/coterie" element={<CoteriePage state={state} addBoon={addBoon} fulfillBoon={fulfillBoon} addInventoryItem={addInventoryItem} />} />
        <Route path="/my-space" element={<MySpacePage state={state} saveNote={saveNote} toggleNotePin={toggleNotePin} archiveNote={archiveNote} />} />
        <Route path="/world" element={<WorldPage state={state} />} />
        <Route path="/world/npcs/:npcId" element={<WorldPage state={state} />} />
        <Route path="/world/locations/:locationId" element={<WorldPage state={state} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {searchOpen ? <SearchPanel state={state} onClose={() => setSearchOpen(false)} /> : null}
    </Layout>
  );
}
