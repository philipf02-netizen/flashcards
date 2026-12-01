"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { parseCards, type Delimiter } from "@/lib/parse";
import { createSet, updateSet } from "@/lib/api";
import { uid } from "@/lib/prefs";
import type { Card, CardSet } from "@/lib/types";

const blankCard = (): Card => ({ id: uid(), term: "", definition: "", category: "" });

export default function SetEditor({ initial, studentId }: { initial?: CardSet; studentId?: string }) {
  const router = useRouter();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [cards, setCards] = useState<Card[]>(initial?.cards.length ? initial.cards : [blankCard(), blankCard(), blankCard()]);
  const [showImport, setShowImport] = useState(!initial);
  const [text, setText] = useState("");
  const [delim, setDelim] = useState<Delimiter>("auto");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const preview = text.trim() ? parseCards(text, delim) : [];

  function addImported() {
    const imported = preview.map((r) => ({ id: uid(), term: r.term, definition: r.definition, category: r.category ?? "" }));
    setCards((cs) => [...cs.filter((c) => c.term.trim() || c.definition.trim()), ...imported]);
    setText("");
    setShowImport(false);
  }

  async function onFile(f: File) {
    const content = await f.text();
    if (f.name.toLowerCase().endsWith(".json")) {
      try {
        const data = JSON.parse(content);
        const list: Partial<Card>[] = Array.isArray(data) ? data : data.cards;
        if (!title && data.title) setTitle(data.title);
        setText(list.map((c) => [c.term ?? "", c.definition ?? "", c.category ?? ""].join("\t")).join("\n"));
        setDelim("tab");
      } catch {
        setError("That JSON file isn’t in a format I recognize.");
      }
      return;
    }
    setText(content);
    if (!title) setTitle(f.name.replace(/\.[^.]+$/, ""));
  }

  function update(i: number, patch: Partial<Card>) {
    setCards((cs) => cs.map((c, k) => (k === i ? { ...c, ...patch } : c)));
  }

  async function save() {
    const clean = cards
      .map((c) => ({ ...c, term: c.term.trim(), definition: c.definition.trim(), category: c.category?.trim() || undefined }))
      .filter((c) => c.term || c.definition);
    if (!title.trim()) return setError("Give your set a title.");
    if (clean.length < 1) return setError("Add at least one card.");
    const incomplete = clean.findIndex((c) => !c.term || !c.definition);
    if (incomplete >= 0) return setError(`Card ${incomplete + 1} is missing a term or definition.`);
    setBusy(true);
    setError("");
    try {
      const body = { title: title.trim(), description: description.trim() || undefined, cards: clean };
      if (initial) {
        await updateSet(initial.id, body);
        router.push(`/sets/${initial.id}`);
      } else {
        const set = await createSet({ ...body, studentId });
        router.push(`/sets/${set.id}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <div className="panel stack">
        <label className="field">
          <span>Title</span>
          <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Chapter 4 Vocabulary" />
        </label>
        <label className="field">
          <span>Description (optional)</span>
          <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
      </div>

      <div className="panel stack">
        <div className="row between">
          <h3>Import cards</h3>
          <button className="btn sm" onClick={() => setShowImport((v) => !v)}>{showImport ? "Hide" : "Show"}</button>
        </div>
        {showImport && (
          <>
            <p className="small muted" style={{ margin: 0 }}>
              One card per line: <b>term</b>, then a separator, then <b>definition</b>. Add an optional third column
              for a <b>topic</b> (like “Fractions” or “Chapter 2”) — topics help spot weak areas. Works with Quizlet’s
              export (tab-separated), Excel/Google Sheets (copy & paste or CSV), or text like <code>dog - perro</code>.
              Separate several accepted answers with <code> / </code>.
            </p>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={"photosynthesis\tHow plants turn light into food\tPlants\nmitochondria\tThe powerhouse of the cell\tCells"}
            />
            <div className="row">
              <label className="row small">
                Separator:
                <select value={delim} onChange={(e) => setDelim(e.target.value as Delimiter)} style={{ width: "auto" }}>
                  <option value="auto">Auto-detect</option>
                  <option value="tab">Tab</option>
                  <option value="comma">Comma (CSV)</option>
                  <option value="dash">Dash ( - )</option>
                  <option value="colon">Colon (:)</option>
                  <option value="equals">Equals (=)</option>
                </select>
              </label>
              <label className="btn sm">
                Upload file (.csv, .txt, .tsv, .json)
                <input type="file" accept=".csv,.txt,.tsv,.json,text/plain,text/csv" hidden onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
              </label>
            </div>
            {preview.length > 0 && (
              <div className="stack">
                <div className="small"><b>{preview.length}</b> cards found. Preview:</div>
                <table className="cards small">
                  <thead><tr><th>Term</th><th>Definition</th><th>Topic</th></tr></thead>
                  <tbody>
                    {preview.slice(0, 5).map((r, i) => (
                      <tr key={i}>
                        <td>{r.term || <span style={{ color: "var(--bad)" }}>missing</span>}</td>
                        <td>{r.definition || <span style={{ color: "var(--bad)" }}>missing</span>}</td>
                        <td>{r.category}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {preview.length > 5 && <div className="small muted">…and {preview.length - 5} more</div>}
                <button className="btn primary" onClick={addImported}>Add {preview.length} cards</button>
              </div>
            )}
          </>
        )}
      </div>

      <div className="panel stack">
        <h3>Cards ({cards.filter((c) => c.term || c.definition).length})</h3>
        <table className="cards">
          <thead>
            <tr><th>#</th><th>Term</th><th>Definition</th><th className="hide-sm">Topic</th><th /></tr>
          </thead>
          <tbody>
            {cards.map((c, i) => (
              <tr key={c.id}>
                <td className="muted small">{i + 1}</td>
                <td><input type="text" value={c.term} onChange={(e) => update(i, { term: e.target.value })} aria-label={`Term ${i + 1}`} /></td>
                <td><input type="text" value={c.definition} onChange={(e) => update(i, { definition: e.target.value })} aria-label={`Definition ${i + 1}`} /></td>
                <td className="hide-sm"><input type="text" value={c.category ?? ""} onChange={(e) => update(i, { category: e.target.value })} aria-label={`Topic ${i + 1}`} /></td>
                <td><button className="btn sm danger" onClick={() => setCards((cs) => cs.filter((_, k) => k !== i))} aria-label="Delete card">✕</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <button className="btn" onClick={() => setCards((cs) => [...cs, blankCard()])}>+ Add card</button>
      </div>

      {error && <div className="notice">{error}</div>}
      <div className="row">
        <button className="btn primary big" onClick={save} disabled={busy}>{initial ? "Save changes" : "Create set"}</button>
        <button className="btn big" onClick={() => router.back()}>Cancel</button>
      </div>
    </div>
  );
}
