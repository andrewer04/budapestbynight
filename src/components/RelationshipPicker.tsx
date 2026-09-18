import { useMemo, useState } from "react";
import { useChronicleContext } from "../context/ChronicleContext";
import { useAsyncResource } from "../hooks/useAsyncResource";
import { t } from "../lib/i18n";
import { questService } from "../services/questService";
import { worldService } from "../services/worldService";
import { Button, InlineNotice } from "./ui";

type Choice = { id: string; label: string };
type Kind = "npcIds" | "locationIds" | "questIds";

export function RelationshipPicker({ title, name, options, selected }: { title: string; name: Kind; options: Choice[]; selected: string[] }) {
  const { activeChronicle } = useChronicleContext();
  const [selection, setSelection] = useState(selected);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const chronicleId = activeChronicle?.id;
  const choices = useAsyncResource(async (signal) => {
    if (!chronicleId) return { items: [], hasMore: false };
    const filters = { limit: 25, offset: page * 25, query: search, signal };
    if (name === "questIds") {
      const result = await questService.listPage(chronicleId, filters);
      return { ...result, items: result.items.map((item) => ({ id: item.id, label: item.title })) };
    }
    const collection = name === "npcIds" ? "npcs" : "locations";
    const result = await worldService.list(chronicleId, { ...filters, collections: [collection] });
    return { items: result[collection].map((item) => ({ id: item.id, label: item.name })), hasMore: Boolean(result.hasMore) };
  }, { items: [] as Choice[], hasMore: false }, [chronicleId, name, search, page], undefined,
  { enabled: Boolean(chronicleId), resourceKey: "editor-references", parameters: { name, search, page } });
  const selectedChoices = useAsyncResource(async (signal) => {
    if (!chronicleId) return [];
    if (name === "questIds") return (await questService.getMany(chronicleId, selected, signal)).map((item) => ({ id: item.id, label: item.title }));
    const records = name === "npcIds" ? await worldService.getNpcsByIds(chronicleId, selected, signal) : await worldService.getLocationsByIds(chronicleId, selected, signal);
    return records.map((item) => ({ id: item.id, label: item.name }));
  }, [] as Choice[], [chronicleId, name, selected], undefined,
  { enabled: Boolean(chronicleId && selected.length), resourceKey: "editor-selected-references", parameters: { name, selected } });
  const labels = useMemo(() => new Map([...options, ...selectedChoices.data, ...choices.data.items].map((item) => [item.id, item.label])), [options, selectedChoices.data, choices.data.items]);
  const [chosenLabels, setChosenLabels] = useState<Record<string, string>>({});
  const toggle = (choice: Choice) => {
    setChosenLabels((current) => ({ ...current, [choice.id]: choice.label }));
    setSelection((current) => current.includes(choice.id) ? current.filter((id) => id !== choice.id) : [...current, choice.id]);
  };
  return <fieldset className="relationship-picker"><legend>{title}</legend>
    {[...selection].sort().map((id) => <input key={id} type="hidden" name={name} value={id} />)}
    <label>{t("Search")}<input data-draft-ignore value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} /></label>
    <div>{selection.map((id) => <label key={id}><input data-draft-ignore type="checkbox" checked onChange={() => toggle({ id, label: labels.get(id) ?? chosenLabels[id] ?? id })} />{labels.get(id) ?? chosenLabels[id] ?? id}</label>)}</div>
    {choices.loading ? <p role="status">{t("Loading chronicle records…")}</p> : null}
    {choices.error || selectedChoices.error ? <InlineNotice tone="danger">{choices.error?.message ?? selectedChoices.error?.message}<Button type="button" onClick={() => { void choices.retry(); void selectedChoices.retry(); }}>{t("Retry")}</Button></InlineNotice> : null}
    <div>{choices.data.items.filter((item) => !selection.includes(item.id)).map((choice) => <label key={choice.id}><input data-draft-ignore type="checkbox" checked={false} onChange={() => toggle(choice)} />{choice.label}</label>)}</div>
    <Button type="button" variant="ghost" disabled={page === 0 || choices.refreshing} onClick={() => setPage((value) => value - 1)}>{t("Previous")}</Button>
    <Button type="button" variant="ghost" disabled={!choices.data.hasMore || choices.refreshing} onClick={() => setPage((value) => value + 1)}>{t("Next")}</Button>
  </fieldset>;
}
