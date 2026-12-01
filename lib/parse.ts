export type Delimiter = "auto" | "tab" | "comma" | "dash" | "colon" | "equals";

export type ParsedRow = { term: string; definition: string; category?: string };

const DELIMS: Record<Exclude<Delimiter, "auto">, string> = {
  tab: "\t",
  comma: ",",
  dash: " - ",
  colon: ":",
  equals: "=",
};

export function detectDelimiter(text: string): Exclude<Delimiter, "auto"> {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const share = (d: string) => lines.filter((l) => l.includes(d)).length / Math.max(1, lines.length);
  if (share("\t") >= 0.6) return "tab";
  if (share(" - ") >= 0.6) return "dash";
  if (share(",") >= 0.6) return "comma";
  if (share("=") >= 0.6) return "equals";
  if (share(":") >= 0.6) return "colon";
  return "tab";
}

/** Splits a CSV line honoring quotes. */
function splitCsv(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out;
}

function splitLine(line: string, d: Exclude<Delimiter, "auto">): string[] {
  if (d === "comma") {
    const parts = splitCsv(line);
    // "term, definition, with, commas" without quotes: keep everything after first comma
    // as the definition unless there are exactly 3 columns (term, definition, category).
    if (parts.length > 3) return [parts[0], parts.slice(1).join(",")];
    return parts;
  }
  const sep = DELIMS[d];
  const parts = line.split(sep);
  if (parts.length <= 3) return parts;
  return [parts[0], parts.slice(1, -1).join(sep), parts[parts.length - 1]];
}

const HEADER = /^(term|question|front|word)$/i;

/**
 * Parses pasted / uploaded text. Each line is one card:
 *   term <delimiter> definition [<delimiter> category]
 * Works with Quizlet's export (tab between term & definition, new line between cards).
 */
export function parseCards(text: string, delimiter: Delimiter = "auto"): ParsedRow[] {
  const d = delimiter === "auto" ? detectDelimiter(text) : delimiter;
  const rows: ParsedRow[] = [];
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  lines.forEach((line, i) => {
    if (!line.trim()) return;
    const [term = "", definition = "", category = ""] = splitLine(line, d).map((p) => p.trim());
    if (i === 0 && HEADER.test(term)) return; // header row
    if (!term && !definition) return;
    rows.push({ term, definition, category: category || undefined });
  });
  return rows;
}
