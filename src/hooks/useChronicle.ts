import { useCallback, useState } from "react";
import { seedData } from "../data";
import type { Boon, ChronicleState, InventoryItem, Note } from "../types";

const STORAGE_KEY = "budapest-by-night.prototype.v1";

function readState(): ChronicleState {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? (JSON.parse(saved) as ChronicleState) : seedData;
  } catch {
    return seedData;
  }
}

export function useChronicle() {
  const [state, setState] = useState<ChronicleState>(readState);

  const commit = useCallback((update: (current: ChronicleState) => ChronicleState) => {
    setState((current) => {
      const next = update(current);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const saveNote = useCallback((note: Note) => {
    commit((current) => {
      const exists = current.notes.some((item) => item.id === note.id);
      return {
        ...current,
        notes: exists
          ? current.notes.map((item) => (item.id === note.id ? note : item))
          : [note, ...current.notes],
      };
    });
  }, [commit]);

  const toggleNotePin = useCallback((noteId: string) => {
    commit((current) => ({
      ...current,
      notes: current.notes.map((note) => note.id === noteId ? { ...note, pinned: !note.pinned } : note),
    }));
  }, [commit]);

  const archiveNote = useCallback((noteId: string) => {
    commit((current) => ({
      ...current,
      notes: current.notes.map((note) => note.id === noteId ? { ...note, archived: true } : note),
    }));
  }, [commit]);

  const addBoon = useCallback((boon: Boon) => {
    commit((current) => ({ ...current, boons: [boon, ...current.boons] }));
  }, [commit]);

  const fulfillBoon = useCallback((boonId: string) => {
    commit((current) => ({
      ...current,
      boons: current.boons.map((boon) => boon.id === boonId ? { ...boon, status: "Fulfilled" } : boon),
    }));
  }, [commit]);

  const addInventoryItem = useCallback((item: InventoryItem) => {
    commit((current) => ({ ...current, inventory: [item, ...current.inventory] }));
  }, [commit]);

  const reset = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setState(seedData);
  }, []);

  return { state, saveNote, toggleNotePin, archiveNote, addBoon, fulfillBoon, addInventoryItem, reset };
}
