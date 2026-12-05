import { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
  Mic,
  Plus,
  Square,
  Trash2,
} from "lucide-react";
import { countWords, formatClock, mergeDictation, titleFrom } from "@/lib/dictation-text";
import { useRomanianDictation } from "@/components/use-romanian-dictation";

type Notebook = {
  id: string;
  title: string;
  body: string;
  updatedAt: number;
};

const STORAGE_KEY = "rostire.notebooks.v1";

function loadNotebooks(): Notebook[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is Notebook =>
        !!item &&
        typeof item === "object" &&
        typeof (item as Notebook).id === "string" &&
        typeof (item as Notebook).body === "string",
    );
  } catch {
    return [];
  }
}

function persist(list: Notebook[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 24)));
}

const dateFormat = new Intl.DateTimeFormat("ro-RO", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const MARKS: Array<{ spoken: string; label: string; name: string }> = [
  { spoken: "punct", label: ".", name: "Punct" },
  { spoken: "virgulă", label: ",", name: "Virgulă" },
  { spoken: "semnul întrebării", label: "?", name: "Semnul întrebării" },
  { spoken: "semnul exclamării", label: "!", name: "Semnul exclamării" },
  { spoken: "linie nouă", label: "↵", name: "Linie nouă" },
  { spoken: "paragraf nou", label: "¶", name: "Paragraf nou" },
];

export function DictationApp() {
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const textRef = useRef("");
  const [text, setText] = useState("");
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [copied, setCopied] = useState(false);
  const [armedClear, setArmedClear] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const applyText = (next: string) => {
    const el = areaRef.current;
    const prev = textRef.current;
    const start = el?.selectionStart ?? prev.length;
    const end = el?.selectionEnd ?? prev.length;
    const atEnd = start === prev.length && end === prev.length;
    textRef.current = next;
    setText(next);
    window.requestAnimationFrame(() => {
      const node = areaRef.current;
      if (!node) return;
      if (atEnd) {
        node.selectionStart = next.length;
        node.selectionEnd = next.length;
        node.scrollTop = node.scrollHeight;
      } else if (next.startsWith(prev.slice(0, start))) {
        node.selectionStart = start;
        node.selectionEnd = end;
      }
    });
  };

  const dictation = useRomanianDictation((phrase) => {
    applyText(mergeDictation(textRef.current, phrase));
  });

  useEffect(() => {
    const list = loadNotebooks();
    setNotebooks(list);
    if (list[0]) {
      setCurrentId(list[0].id);
      textRef.current = list[0].body;
      setText(list[0].body);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const handle = window.setTimeout(() => {
      const id = currentId ?? (text.trim() ? crypto.randomUUID() : null);
      if (!id) return;
      if (!currentId) setCurrentId(id);
      setNotebooks((prev) => {
        const entry: Notebook = {
          id,
          title: titleFrom(text),
          body: text,
          updatedAt: Date.now(),
        };
        const next = [entry, ...prev.filter((item) => item.id !== id)].slice(0, 24);
        persist(next);
        return next;
      });
    }, 400);
    return () => window.clearTimeout(handle);
  }, [text, currentId, ready]);

  useEffect(() => {
    if (!dictation.listening) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [dictation.listening]);

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(id);
  }, [copied]);

  useEffect(() => {
    if (!armedClear) return;
    const id = window.setTimeout(() => setArmedClear(false), 2400);
    return () => window.clearTimeout(id);
  }, [armedClear]);

  const sessionMs = dictation.startedAt && dictation.listening ? now - dictation.startedAt : 0;
  const pauseMs =
    dictation.listening && dictation.lastVoiceAt ? now - dictation.lastVoiceAt : 0;
  const showPause = dictation.phase === "listening" && pauseMs > 1200;
  const words = countWords(text);

  const statusLine = (() => {
    if (dictation.phase === "unsupported") {
      return "Browserul acesta nu poate rula Whisper. Încearcă Chrome — caietul se poate scrie și de mână.";
    }
    if (dictation.phase === "loading") {
      return dictation.progress && dictation.progress < 100
        ? `Descarc modelul Whisper… ${dictation.progress}%. Doar prima dată, apoi merge offline.`
        : "Pregătesc Whisper pentru română. La prima folosire se descarcă modelul, apoi rămâne pe telefon.";
    }
    if (dictation.phase === "denied" || dictation.phase === "error") {
      return dictation.notice ?? "Dictarea s-a oprit.";
    }
    if (dictation.phase === "hearing") return "Transcriu aici, pe telefon, fără internet.";
    if (showPause) return `Pauză de ${formatClock(pauseMs)}. Rămân pornită — vorbește când vrei.`;
    if (dictation.phase === "listening") return "Ascult offline, în română. Tăcerea nu oprește sesiunea.";
    return "Apasă microfonul și dictează. Pauzele lungi dintre cuvinte nu cer repornire.";
  })();

  function openNotebook(notebook: Notebook) {
    setCurrentId(notebook.id);
    textRef.current = notebook.body;
    setText(notebook.body);
    setArmedClear(false);
  }

  function newNotebook() {
    setCurrentId(null);
    textRef.current = "";
    setText("");
    setArmedClear(false);
    areaRef.current?.focus();
  }

  function removeNotebook(id: string) {
    setNotebooks((prev) => {
      const next = prev.filter((item) => item.id !== id);
      persist(next);
      return next;
    });
    if (id === currentId) {
      setCurrentId(null);
      textRef.current = "";
      setText("");
    }
  }

  function clearText() {
    if (!armedClear) {
      setArmedClear(true);
      return;
    }
    applyText("");
    setArmedClear(false);
  }

  async function copyText() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      areaRef.current?.focus();
      areaRef.current?.select();
    }
  }

  function downloadText() {
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `rostire-${new Date().toISOString().slice(0, 10)}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const live = dictation.listening;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col gap-8 px-4 py-6 pb-24 sm:px-6 sm:py-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-xl">
          <p className="text-xs font-medium tracking-widest text-muted uppercase">Whisper offline · română</p>
          <h1 className="mt-2 font-serif text-5xl leading-none font-medium text-ink">Rostire</h1>
          <p className="mt-3 max-w-md text-base leading-relaxed text-muted">
            Caiet de dictare care rămâne deschis când taci. Whisper ascultă în română, pe telefon, fără server.
          </p>
        </div>
        <p
          className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium ${
            live
              ? "border-accent bg-accent-soft text-accent"
              : "border-line bg-surface text-muted"
          }`}
        >
          <span className={`size-2 rounded-full ${live ? "bg-accent live-dot" : "bg-line"}`} aria-hidden />
          {live ? "Microfon deschis" : "Microfon oprit"}
        </p>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <section className="flex flex-col gap-5 rounded-card border border-line bg-surface p-5 lg:col-span-4">
          <div className="flex flex-col items-center gap-3 pt-2 text-center">
            <button
              type="button"
              onClick={live ? dictation.stop : dictation.start}
              aria-pressed={live}
              className={`relative grid size-24 place-items-center rounded-full transition-transform active:scale-95 ${
                live ? "bg-accent text-on-accent" : "bg-ink text-on-accent"
              }`}
            >
              {live ? <span className="pulse-ring absolute inset-0 rounded-full bg-accent" aria-hidden /> : null}
              {live ? <Square className="relative size-7 fill-current" /> : <Mic className="relative size-8" />}
              <span className="sr-only">{live ? "Oprește dictarea" : "Începe dictarea"}</span>
            </button>
            <p className="text-sm font-medium text-ink">{live ? "Oprește" : "Începe dictarea"}</p>
          </div>

          <p className="min-h-16 text-sm leading-relaxed text-ink" aria-live="polite">
            {statusLine}
          </p>
          {dictation.notice && dictation.phase !== "denied" && dictation.phase !== "error" ? (
            <p className="text-sm text-accent">{dictation.notice}</p>
          ) : null}

          <Activity phase={dictation.phase} />

          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-2xl bg-bg px-3 py-3">
              <dt className="text-muted">Sesiune</dt>
              <dd className="mt-1 font-medium text-ink tabular-nums">{live ? formatClock(sessionMs) : "—"}</dd>
            </div>
            <div className="rounded-2xl bg-bg px-3 py-3">
              <dt className="text-muted">Pauză</dt>
              <dd className="mt-1 font-medium text-ink tabular-nums">
                {showPause ? formatClock(pauseMs) : live ? "00:00" : "—"}
              </dd>
            </div>
          </dl>

            <p className="text-xs leading-relaxed text-muted">
              Whisper rulează pe telefon. Poți tăcea oricât: microfonul rămâne deschis. Prima descărcare are nevoie de internet.
            </p>
        </section>

        <section className="flex flex-col gap-3 lg:col-span-8">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="tool-btn" onClick={copyText} disabled={!text.trim()}>
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copied ? "Copiat" : "Copiază"}
            </button>
            <button type="button" className="tool-btn" onClick={downloadText} disabled={!text.trim()}>
              <Download className="size-4" />
              Descarcă
            </button>
            <button type="button" className="tool-btn" onClick={newNotebook}>
              <Plus className="size-4" />
              Caiet nou
            </button>
            <button type="button" className="tool-btn" onClick={clearText} disabled={!text}>
              <Trash2 className="size-4" />
              {armedClear ? "Sigur ștergi textul?" : "Șterge textul"}
            </button>
            <p className="ml-auto text-sm text-muted tabular-nums">
              {words} {words === 1 ? "cuvânt" : "cuvinte"}
            </p>
          </div>

          <div className="notebook-sheet overflow-hidden rounded-card border border-line">
            <label className="sr-only" htmlFor="caiet">
              Text dictat
            </label>
            <textarea
              id="caiet"
              ref={areaRef}
              value={text}
              lang="ro"
              spellCheck
              rows={12}
              placeholder="Aici apare dictarea. Poți corecta oricând, cuvintele noi se adaugă la final."
              className="min-h-96 w-full resize-y bg-transparent py-5 pr-5 pl-12 font-serif text-lg leading-8 text-ink outline-none placeholder:text-muted"
              onChange={(event) => {
                textRef.current = event.target.value;
                setText(event.target.value);
                setArmedClear(false);
              }}
            />
            <div className="flex min-h-12 items-start border-t border-line px-5 py-3">
              <p className="font-serif text-base leading-relaxed text-accent italic" aria-live="polite">
                {dictation.interim || (live ? "Aștept următorul cuvânt…" : "Dictarea oprită")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {MARKS.map((mark) => (
              <button
                key={mark.spoken}
                type="button"
                className="tool-btn min-w-11 px-3 font-serif text-base"
                aria-label={mark.name}
                onClick={() => applyText(mergeDictation(textRef.current, mark.spoken))}
              >
                {mark.label}
              </button>
            ))}
            <p className="self-center text-xs text-muted">
              Sau spune separat, după o pauză: „punct”, „virgulă”, „linie nouă”, „paragraf nou”.
            </p>
          </div>
        </section>
      </div>

      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-serif text-2xl font-medium text-ink">Caiete</h2>
          <p className="text-xs text-muted">Păstrate doar pe acest dispozitiv</p>
        </div>
        {notebooks.length === 0 ? (
          <p className="rounded-card border border-dashed border-line px-4 py-6 text-sm text-muted">
            Încă nu ai caiete salvate. Primul text dictat rămâne aici după reîmprospătare.
          </p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {notebooks.map((notebook) => {
              const active = notebook.id === currentId;
              return (
                <li key={notebook.id} className="min-w-0">
                  <div
                    className={`flex min-h-11 items-stretch overflow-hidden rounded-2xl border ${
                      active ? "border-accent bg-accent-soft" : "border-line bg-surface"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openNotebook(notebook)}
                      className="flex min-w-0 flex-1 flex-col items-start gap-1 px-4 py-3 text-left"
                    >
                      <span className="w-full truncate text-sm font-medium text-ink">{notebook.title}</span>
                      <span className="text-xs text-muted">{dateFormat.format(notebook.updatedAt)}</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Șterge ${notebook.title}`}
                      onClick={() => removeNotebook(notebook.id)}
                      className="grid w-12 place-items-center text-muted hover:text-danger"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}

function Activity({ phase }: { phase: string }) {
  const bars = useRef<Array<HTMLSpanElement | null>>([]);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  useEffect(() => {
    const smooth = Array.from({ length: 16 }, () => 0.22);
    let frame = 0;
    const loop = () => {
      const current = phaseRef.current;
      const hearing = current === "hearing";
      const listening = current === "listening" || hearing;
      const t = Date.now() / 1000;
      for (let i = 0; i < smooth.length; i += 1) {
        let goal = 0.22;
        if (hearing) {
          goal = 0.35 + 0.65 * Math.abs(Math.sin(t * 7 + i * 0.55));
        } else if (listening) {
          const blip = Math.exp(-((i - ((t * 3) % smooth.length)) ** 2) / 1.4);
          goal = 0.2 + blip * 0.55;
        }
        smooth[i] += (goal - smooth[i]) * 0.22;
        const el = bars.current[i];
        if (el) el.style.transform = `scaleY(${Math.max(0.12, smooth[i])})`;
      }
      frame = window.requestAnimationFrame(loop);
    };
    frame = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="flex h-12 items-center justify-center gap-1" aria-hidden>
      {Array.from({ length: 16 }, (_, index) => (
        <span
          key={index}
          ref={(node) => {
            bars.current[index] = node;
          }}
          className={`h-10 w-1 origin-center rounded-full ${
            phase === "hearing" ? "bg-accent" : phase === "listening" ? "bg-ink" : "bg-muted"
          }`}
          style={{ transform: "scaleY(0.22)" }}
        />
      ))}
    </div>
  );
}
