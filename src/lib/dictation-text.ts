/** Spoken punctuation. Solo utterances only for short words — "un punct" must stay text. */
const SOLO: Record<string, string> = {
  punct: ".",
  punctul: ".",
  virgulă: ",",
  virgula: ",",
  "semnul întrebării": "?",
  "semnul intrebarii": "?",
  "semnul exclamării": "!",
  "semnul exclamarii": "!",
  "două puncte": ":",
  "doua puncte": ":",
  "punct și virgulă": ";",
  "punct si virgula": ";",
  "linie nouă": "\n",
  "linie noua": "\n",
  "rând nou": "\n",
  "rand nou": "\n",
  "paragraf nou": "\n\n",
};

/** Unambiguous multi-word commands may also close a longer phrase. */
const TRAILING: Array<[string, string]> = [
  ["semnul întrebării", "?"],
  ["semnul intrebarii", "?"],
  ["semnul exclamării", "!"],
  ["semnul exclamarii", "!"],
  ["punct și virgulă", ";"],
  ["punct si virgula", ";"],
  ["două puncte", ":"],
  ["doua puncte", ":"],
  ["linie nouă", "\n"],
  ["linie noua", "\n"],
  ["rând nou", "\n"],
  ["rand nou", "\n"],
  ["paragraf nou", "\n\n"],
];

function commandKey(raw: string): string {
  return raw
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!?…]+$/g, "")
    .trim()
    .toLocaleLowerCase("ro-RO");
}

function applyMark(previous: string, mark: string): string {
  const base = previous.replace(/[ \t]+$/g, "");
  if (mark === "\n" || mark === "\n\n") {
    return base.replace(/\n+$/, "") + mark;
  }
  const stripped = /[.!?,;:]$/.test(base) ? base.slice(0, -1) : base;
  return `${stripped}${mark} `;
}

function appendPhrase(previous: string, phrase: string): string {
  const needsCap =
    previous.trim().length === 0 || /[.!?…]\s*$/.test(previous) || /\n\s*$/.test(previous);
  let chunk = phrase;
  if (needsCap) {
    const match = chunk.match(/\p{L}/u);
    if (match && match.index !== undefined) {
      const i = match.index;
      chunk =
        chunk.slice(0, i) +
        chunk[i].toLocaleUpperCase("ro-RO") +
        chunk.slice(i + 1);
    }
  }
  let next = previous;
  if (next.length === 0) next = chunk;
  else if (/\s$/.test(next)) next += chunk;
  else next += ` ${chunk}`;
  if (!/\s$/.test(next)) next += " ";
  return next;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function mergeDictation(previous: string, raw: string): string {
  const trimmed = raw.replace(/\s+/g, " ").trim();
  if (!trimmed) return previous;

  const key = commandKey(trimmed);
  const solo = SOLO[key];
  if (solo) return applyMark(previous, solo);

  for (const [suffix, mark] of TRAILING) {
    if (key.endsWith(suffix) && key.length > suffix.length) {
      const phrase = trimmed
        .replace(new RegExp(`\\s+${escapeRegExp(suffix)}\\s*[.!?…]*$`, "i"), "")
        .trim();
      const withPhrase = phrase ? appendPhrase(previous, phrase) : previous;
      return applyMark(withPhrase, mark);
    }
  }

  return appendPhrase(previous, trimmed);
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function titleFrom(text: string): string {
  const line = text
    .trim()
    .split("\n")
    .map((part) => part.trim())
    .find(Boolean);
  if (!line) return "Caiet gol";
  return line.length > 52 ? `${line.slice(0, 52)}…` : line;
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
