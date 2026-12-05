import { i as __toESM } from "../_runtime.mjs";
import { K as require_react, b as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { a as Mic, c as Check, i as Plus, n as Trash2, o as Download, r as Square, s as Copy } from "../_libs/lucide-react.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/routes-D5t_MJce.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
/** Spoken punctuation. Solo utterances only for short words — "un punct" must stay text. */
var SOLO = {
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
	"paragraf nou": "\n\n"
};
/** Unambiguous multi-word commands may also close a longer phrase. */
var TRAILING = [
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
	["paragraf nou", "\n\n"]
];
function commandKey(raw) {
	return raw.replace(/\s+/g, " ").trim().replace(/[.!?…]+$/g, "").trim().toLocaleLowerCase("ro-RO");
}
function applyMark(previous, mark) {
	const base = previous.replace(/[ \t]+$/g, "");
	if (mark === "\n" || mark === "\n\n") return base.replace(/\n+$/, "") + mark;
	return `${/[.!?,;:]$/.test(base) ? base.slice(0, -1) : base}${mark} `;
}
function appendPhrase(previous, phrase) {
	const needsCap = previous.trim().length === 0 || /[.!?…]\s*$/.test(previous) || /\n\s*$/.test(previous);
	let chunk = phrase;
	if (needsCap) {
		const match = chunk.match(/\p{L}/u);
		if (match && match.index !== void 0) {
			const i = match.index;
			chunk = chunk.slice(0, i) + chunk[i].toLocaleUpperCase("ro-RO") + chunk.slice(i + 1);
		}
	}
	let next = previous;
	if (next.length === 0) next = chunk;
	else if (/\s$/.test(next)) next += chunk;
	else next += ` ${chunk}`;
	if (!/\s$/.test(next)) next += " ";
	return next;
}
function escapeRegExp(value) {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function mergeDictation(previous, raw) {
	const trimmed = raw.replace(/\s+/g, " ").trim();
	if (!trimmed) return previous;
	const key = commandKey(trimmed);
	const solo = SOLO[key];
	if (solo) return applyMark(previous, solo);
	for (const [suffix, mark] of TRAILING) if (key.endsWith(suffix) && key.length > suffix.length) {
		const phrase = trimmed.replace(new RegExp(`\\s+${escapeRegExp(suffix)}\\s*[.!?…]*$`, "i"), "").trim();
		return applyMark(phrase ? appendPhrase(previous, phrase) : previous, mark);
	}
	return appendPhrase(previous, trimmed);
}
function countWords(text) {
	const trimmed = text.trim();
	if (!trimmed) return 0;
	return trimmed.split(/\s+/).length;
}
function titleFrom(text) {
	const line = text.trim().split("\n").map((part) => part.trim()).find(Boolean);
	if (!line) return "Caiet gol";
	return line.length > 52 ? `${line.slice(0, 52)}…` : line;
}
function formatClock(ms) {
	const total = Math.max(0, Math.floor(ms / 1e3));
	const minutes = Math.floor(total / 60);
	const seconds = total % 60;
	return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
function getCtor() {
	if (typeof window === "undefined") return null;
	const w = window;
	return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}
var FATAL = /* @__PURE__ */ new Set([
	"not-allowed",
	"service-not-allowed",
	"audio-capture",
	"language-not-supported"
]);
/**
* Keeps Romanian speech recognition alive across long silences.
* Chrome ends a session on quiet or around a minute; we resume it ourselves
* so the user never has to press start again until they choose to stop.
*/
function useRomanianDictation(onFinal) {
	const onFinalRef = (0, import_react.useRef)(onFinal);
	onFinalRef.current = onFinal;
	const [phase, setPhase] = (0, import_react.useState)("idle");
	const [interim, setInterim] = (0, import_react.useState)("");
	const [notice, setNotice] = (0, import_react.useState)(null);
	const [startedAt, setStartedAt] = (0, import_react.useState)(null);
	const [lastVoiceAt, setLastVoiceAt] = (0, import_react.useState)(null);
	const [restarts, setRestarts] = (0, import_react.useState)(0);
	const listeningRef = (0, import_react.useRef)(false);
	const hearingRef = (0, import_react.useRef)(false);
	const recognitionRef = (0, import_react.useRef)(null);
	const restartTimer = (0, import_react.useRef)(null);
	const recycleTimer = (0, import_react.useRef)(null);
	const sessionStartRef = (0, import_react.useRef)(0);
	const lastFinalRef = (0, import_react.useRef)({
		text: "",
		at: 0
	});
	const restartStamps = (0, import_react.useRef)([]);
	const clearTimers = (0, import_react.useCallback)(() => {
		if (restartTimer.current !== null) {
			window.clearTimeout(restartTimer.current);
			restartTimer.current = null;
		}
		if (recycleTimer.current !== null) {
			window.clearTimeout(recycleTimer.current);
			recycleTimer.current = null;
		}
	}, []);
	const scheduleRecycle = (0, import_react.useCallback)(() => {
		if (recycleTimer.current !== null) window.clearTimeout(recycleTimer.current);
		const delay = hearingRef.current ? 4e3 : 45e3;
		recycleTimer.current = window.setTimeout(() => {
			if (!listeningRef.current) return;
			const age = Date.now() - sessionStartRef.current;
			if (hearingRef.current && age < 55e3) {
				scheduleRecycle();
				return;
			}
			try {
				recognitionRef.current?.stop();
			} catch {}
		}, delay);
	}, []);
	const safeStart = (0, import_react.useCallback)((rec) => {
		if (!listeningRef.current) return;
		try {
			rec.start();
		} catch (error) {
			if ((error instanceof DOMException ? error.name : "") === "InvalidStateError") return;
			window.setTimeout(() => {
				if (!listeningRef.current) return;
				try {
					rec.start();
				} catch {}
			}, 450);
		}
	}, []);
	const ensureRecognition = (0, import_react.useCallback)(() => {
		if (recognitionRef.current) return recognitionRef.current;
		const Ctor = getCtor();
		if (!Ctor) return null;
		const rec = new Ctor();
		rec.lang = "ro-RO";
		rec.continuous = true;
		rec.interimResults = true;
		rec.maxAlternatives = 1;
		rec.onstart = () => {
			sessionStartRef.current = Date.now();
			setNotice(null);
			if (!hearingRef.current) setPhase("listening");
			scheduleRecycle();
		};
		rec.onresult = (event) => {
			let interimText = "";
			let finalChunk = "";
			for (let i = event.resultIndex; i < event.results.length; i += 1) {
				const result = event.results[i];
				const transcript = result?.[0]?.transcript ?? "";
				if (result?.isFinal) finalChunk += transcript;
				else interimText += transcript;
			}
			if (Boolean(finalChunk.trim() || interimText.trim())) setLastVoiceAt(Date.now());
			if (finalChunk.trim()) {
				const norm = finalChunk.trim();
				const now = Date.now();
				if (!(norm === lastFinalRef.current.text && now - lastFinalRef.current.at < 1600)) {
					lastFinalRef.current = {
						text: norm,
						at: now
					};
					onFinalRef.current(norm);
				}
				setInterim("");
				hearingRef.current = false;
				setPhase("listening");
			} else if (interimText.trim()) {
				setInterim(interimText.trim());
				hearingRef.current = true;
				setPhase("hearing");
			}
			scheduleRecycle();
		};
		rec.onerror = (event) => {
			const code = event.error ?? "";
			if (code === "not-allowed" || code === "service-not-allowed") {
				listeningRef.current = false;
				clearTimers();
				setPhase("denied");
				setInterim("");
				setNotice("Microfonul este blocat. Permite accesul în browser, apoi apasă din nou.");
				return;
			}
			if (code === "audio-capture") {
				listeningRef.current = false;
				clearTimers();
				setPhase("error");
				setInterim("");
				setNotice("Nu găsesc un microfon conectat.");
				return;
			}
			if (code === "language-not-supported") {
				listeningRef.current = false;
				clearTimers();
				setPhase("error");
				setInterim("");
				setNotice("Acest browser nu recunoaște limba română. Încearcă Chrome sau Edge.");
				return;
			}
			if (code === "network") setNotice("Legătura s-a întrerupt o clipă. Reiau ascultarea automat.");
			if (listeningRef.current && (code === "no-speech" || code === "network" || code === "aborted")) window.setTimeout(() => {
				if (!listeningRef.current || !recognitionRef.current) return;
				safeStart(recognitionRef.current);
			}, 700);
		};
		rec.onend = () => {
			if (recycleTimer.current !== null) {
				window.clearTimeout(recycleTimer.current);
				recycleTimer.current = null;
			}
			hearingRef.current = false;
			if (!listeningRef.current) {
				setInterim("");
				setPhase((current) => current === "denied" || current === "error" || current === "unsupported" ? current : "idle");
				return;
			}
			const now = Date.now();
			restartStamps.current = restartStamps.current.filter((stamp) => now - stamp < 12e3);
			restartStamps.current.push(now);
			const delay = restartStamps.current.length > 6 ? 1400 : 280;
			if (restartTimer.current !== null) window.clearTimeout(restartTimer.current);
			restartTimer.current = window.setTimeout(() => {
				restartTimer.current = null;
				if (!listeningRef.current) return;
				setRestarts((count) => count + 1);
				setInterim("");
				setPhase("listening");
				safeStart(rec);
			}, delay);
		};
		recognitionRef.current = rec;
		return rec;
	}, [
		clearTimers,
		safeStart,
		scheduleRecycle
	]);
	const start = (0, import_react.useCallback)(() => {
		const rec = ensureRecognition();
		if (!rec) {
			setPhase("unsupported");
			setNotice("Browserul acesta nu are dictare vocală. Deschide aplicația în Chrome sau Edge. Caietul rămâne editabil.");
			return;
		}
		setNotice(null);
		setRestarts(0);
		const now = Date.now();
		setStartedAt(now);
		setLastVoiceAt(now);
		listeningRef.current = true;
		setPhase("listening");
		safeStart(rec);
	}, [ensureRecognition, safeStart]);
	const stop = (0, import_react.useCallback)(() => {
		listeningRef.current = false;
		hearingRef.current = false;
		clearTimers();
		setInterim("");
		setPhase((current) => FATAL.has(current) || current === "unsupported" || current === "denied" || current === "error" ? current : "idle");
		try {
			recognitionRef.current?.stop();
		} catch {}
	}, [clearTimers]);
	(0, import_react.useEffect)(() => {
		if (getCtor() === null) setPhase("unsupported");
		return () => {
			listeningRef.current = false;
			clearTimers();
			try {
				recognitionRef.current?.abort();
			} catch {}
		};
	}, [clearTimers]);
	return {
		phase,
		interim,
		notice,
		startedAt,
		lastVoiceAt,
		restarts,
		listening: phase === "listening" || phase === "hearing",
		start,
		stop
	};
}
var STORAGE_KEY = "rostire.notebooks.v1";
function loadNotebooks() {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return [];
		const parsed = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];
		return parsed.filter((item) => !!item && typeof item === "object" && typeof item.id === "string" && typeof item.body === "string");
	} catch {
		return [];
	}
}
function persist(list) {
	localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 24)));
}
var dateFormat = new Intl.DateTimeFormat("ro-RO", {
	day: "numeric",
	month: "short",
	hour: "2-digit",
	minute: "2-digit"
});
var MARKS = [
	{
		spoken: "punct",
		label: ".",
		name: "Punct"
	},
	{
		spoken: "virgulă",
		label: ",",
		name: "Virgulă"
	},
	{
		spoken: "semnul întrebării",
		label: "?",
		name: "Semnul întrebării"
	},
	{
		spoken: "semnul exclamării",
		label: "!",
		name: "Semnul exclamării"
	},
	{
		spoken: "linie nouă",
		label: "↵",
		name: "Linie nouă"
	},
	{
		spoken: "paragraf nou",
		label: "¶",
		name: "Paragraf nou"
	}
];
function DictationApp() {
	const areaRef = (0, import_react.useRef)(null);
	const textRef = (0, import_react.useRef)("");
	const [text, setText] = (0, import_react.useState)("");
	const [notebooks, setNotebooks] = (0, import_react.useState)([]);
	const [currentId, setCurrentId] = (0, import_react.useState)(null);
	const [ready, setReady] = (0, import_react.useState)(false);
	const [copied, setCopied] = (0, import_react.useState)(false);
	const [armedClear, setArmedClear] = (0, import_react.useState)(false);
	const [now, setNow] = (0, import_react.useState)(() => Date.now());
	const applyText = (next) => {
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
	(0, import_react.useEffect)(() => {
		const list = loadNotebooks();
		setNotebooks(list);
		if (list[0]) {
			setCurrentId(list[0].id);
			textRef.current = list[0].body;
			setText(list[0].body);
		}
		setReady(true);
	}, []);
	(0, import_react.useEffect)(() => {
		if (!ready) return;
		const handle = window.setTimeout(() => {
			const id = currentId ?? (text.trim() ? crypto.randomUUID() : null);
			if (!id) return;
			if (!currentId) setCurrentId(id);
			setNotebooks((prev) => {
				const next = [{
					id,
					title: titleFrom(text),
					body: text,
					updatedAt: Date.now()
				}, ...prev.filter((item) => item.id !== id)].slice(0, 24);
				persist(next);
				return next;
			});
		}, 400);
		return () => window.clearTimeout(handle);
	}, [
		text,
		currentId,
		ready
	]);
	(0, import_react.useEffect)(() => {
		if (!dictation.listening) return;
		const id = window.setInterval(() => setNow(Date.now()), 250);
		return () => window.clearInterval(id);
	}, [dictation.listening]);
	(0, import_react.useEffect)(() => {
		if (!copied) return;
		const id = window.setTimeout(() => setCopied(false), 1600);
		return () => window.clearTimeout(id);
	}, [copied]);
	(0, import_react.useEffect)(() => {
		if (!armedClear) return;
		const id = window.setTimeout(() => setArmedClear(false), 2400);
		return () => window.clearTimeout(id);
	}, [armedClear]);
	const sessionMs = dictation.startedAt && dictation.listening ? now - dictation.startedAt : 0;
	const pauseMs = dictation.listening && dictation.lastVoiceAt ? now - dictation.lastVoiceAt : 0;
	const showPause = dictation.phase === "listening" && pauseMs > 1200;
	const words = countWords(text);
	const statusLine = (() => {
		if (dictation.phase === "unsupported") return "Browserul acesta nu poate dicta. Deschide Rostire în Chrome sau Edge — caietul se poate scrie și de mână.";
		if (dictation.phase === "denied" || dictation.phase === "error") return dictation.notice ?? "Dictarea s-a oprit.";
		if (dictation.phase === "hearing") return "Te aud. Poți continua în ritmul tău.";
		if (showPause) return `Pauză de ${formatClock(pauseMs)}. Rămân pornită — vorbește când vrei.`;
		if (dictation.listening) return "Ascult în română. Tăcerea nu oprește sesiunea.";
		return "Apasă microfonul și dictează. Pauzele lungi dintre cuvinte nu cer repornire.";
	})();
	function openNotebook(notebook) {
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
	function removeNotebook(id) {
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
		link.download = `rostire-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.txt`;
		link.click();
		URL.revokeObjectURL(url);
	}
	const live = dictation.listening;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
		className: "mx-auto flex min-h-dvh w-full max-w-5xl flex-col gap-8 px-4 py-6 pb-24 sm:px-6 sm:py-10",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
				className: "flex flex-wrap items-end justify-between gap-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "max-w-xl",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs font-medium tracking-widest text-muted uppercase",
							children: "Dictare continuă · română"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
							className: "mt-2 font-serif text-5xl leading-none font-medium text-ink",
							children: "Rostire"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-3 max-w-md text-base leading-relaxed text-muted",
							children: "Caiet de dictare care rămâne deschis când taci. Cuvintele în limba română se așază singure, cu diacritice."
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: `inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium ${live ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-muted"}`,
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: `size-2 rounded-full ${live ? "bg-accent live-dot" : "bg-line"}`,
						"aria-hidden": true
					}), live ? "Microfon deschis" : "Microfon oprit"]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid items-start gap-6 lg:grid-cols-12",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
					className: "flex flex-col gap-5 rounded-card border border-line bg-surface p-5 lg:col-span-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-col items-center gap-3 pt-2 text-center",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: live ? dictation.stop : dictation.start,
								"aria-pressed": live,
								className: `relative grid size-24 place-items-center rounded-full transition-transform active:scale-95 ${live ? "bg-accent text-on-accent" : "bg-ink text-on-accent"}`,
								children: [
									live ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "pulse-ring absolute inset-0 rounded-full bg-accent",
										"aria-hidden": true
									}) : null,
									live ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Square, { className: "relative size-7 fill-current" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Mic, { className: "relative size-8" }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "sr-only",
										children: live ? "Oprește dictarea" : "Începe dictarea"
									})
								]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-sm font-medium text-ink",
								children: live ? "Oprește" : "Începe dictarea"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "min-h-16 text-sm leading-relaxed text-ink",
							"aria-live": "polite",
							children: statusLine
						}),
						dictation.notice && dictation.phase !== "denied" && dictation.phase !== "error" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-sm text-accent",
							children: dictation.notice
						}) : null,
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Activity, { phase: dictation.phase }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dl", {
							className: "grid grid-cols-2 gap-3 text-sm",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-2xl bg-bg px-3 py-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", {
									className: "text-muted",
									children: "Sesiune"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", {
									className: "mt-1 font-medium text-ink tabular-nums",
									children: live ? formatClock(sessionMs) : "—"
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "rounded-2xl bg-bg px-3 py-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", {
									className: "text-muted",
									children: "Pauză"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", {
									className: "mt-1 font-medium text-ink tabular-nums",
									children: showPause ? formatClock(pauseMs) : live ? "00:00" : "—"
								})]
							})]
						}),
						dictation.restarts > 0 && live ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs leading-relaxed text-muted",
							children: dictation.restarts === 1 ? "Am reluat ascultarea automat o dată, ca pauza să nu închidă sesiunea." : `Am reluat ascultarea automat de ${dictation.restarts} ori, fără să apeși din nou.`
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs leading-relaxed text-muted",
							children: "Poți tăcea secunde sau minute. Rostire ține microfonul deschis și reia singură legătura."
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
					className: "flex flex-col gap-3 lg:col-span-8",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap items-center gap-2",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									className: "tool-btn",
									onClick: copyText,
									disabled: !text.trim(),
									children: [copied ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: "size-4" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, { className: "size-4" }), copied ? "Copiat" : "Copiază"]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									className: "tool-btn",
									onClick: downloadText,
									disabled: !text.trim(),
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "size-4" }), "Descarcă"]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									className: "tool-btn",
									onClick: newNotebook,
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Plus, { className: "size-4" }), "Caiet nou"]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									className: "tool-btn",
									onClick: clearText,
									disabled: !text,
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "size-4" }), armedClear ? "Sigur ștergi textul?" : "Șterge textul"]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "ml-auto text-sm text-muted tabular-nums",
									children: [
										words,
										" ",
										words === 1 ? "cuvânt" : "cuvinte"
									]
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "notebook-sheet overflow-hidden rounded-card border border-line",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
									className: "sr-only",
									htmlFor: "caiet",
									children: "Text dictat"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
									id: "caiet",
									ref: areaRef,
									value: text,
									lang: "ro",
									spellCheck: true,
									rows: 12,
									placeholder: "Aici apare dictarea. Poți corecta oricând, cuvintele noi se adaugă la final.",
									className: "min-h-96 w-full resize-y bg-transparent py-5 pr-5 pl-12 font-serif text-lg leading-8 text-ink outline-none placeholder:text-muted",
									onChange: (event) => {
										textRef.current = event.target.value;
										setText(event.target.value);
										setArmedClear(false);
									}
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "flex min-h-12 items-start border-t border-line px-5 py-3",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "font-serif text-base leading-relaxed text-accent italic",
										"aria-live": "polite",
										children: dictation.interim || (live ? "Aștept următorul cuvânt…" : "Dictarea oprită")
									})
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex flex-wrap gap-2",
							children: [MARKS.map((mark) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "tool-btn min-w-11 px-3 font-serif text-base",
								"aria-label": mark.name,
								onClick: () => applyText(mergeDictation(textRef.current, mark.spoken)),
								children: mark.label
							}, mark.spoken)), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "self-center text-xs text-muted",
								children: "Sau spune separat, după o pauză: „punct”, „virgulă”, „linie nouă”, „paragraf nou”."
							})]
						})
					]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				className: "flex flex-col gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-baseline justify-between gap-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
						className: "font-serif text-2xl font-medium text-ink",
						children: "Caiete"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs text-muted",
						children: "Păstrate doar pe acest dispozitiv"
					})]
				}), notebooks.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "rounded-card border border-dashed border-line px-4 py-6 text-sm text-muted",
					children: "Încă nu ai caiete salvate. Primul text dictat rămâne aici după reîmprospătare."
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
					className: "grid gap-2 sm:grid-cols-2",
					children: notebooks.map((notebook) => {
						const active = notebook.id === currentId;
						return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", {
							className: "min-w-0",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: `flex min-h-11 items-stretch overflow-hidden rounded-2xl border ${active ? "border-accent bg-accent-soft" : "border-line bg-surface"}`,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: () => openNotebook(notebook),
									className: "flex min-w-0 flex-1 flex-col items-start gap-1 px-4 py-3 text-left",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "w-full truncate text-sm font-medium text-ink",
										children: notebook.title
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-xs text-muted",
										children: dateFormat.format(notebook.updatedAt)
									})]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									"aria-label": `Șterge ${notebook.title}`,
									onClick: () => removeNotebook(notebook.id),
									className: "grid w-12 place-items-center text-muted hover:text-danger",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "size-4" })
								})]
							})
						}, notebook.id);
					})
				})]
			})
		]
	});
}
function Activity({ phase }) {
	const bars = (0, import_react.useRef)([]);
	const phaseRef = (0, import_react.useRef)(phase);
	phaseRef.current = phase;
	(0, import_react.useEffect)(() => {
		const smooth = Array.from({ length: 16 }, () => .22);
		let frame = 0;
		const loop = () => {
			const current = phaseRef.current;
			const hearing = current === "hearing";
			const listening = current === "listening" || hearing;
			const t = Date.now() / 1e3;
			for (let i = 0; i < smooth.length; i += 1) {
				let goal = .22;
				if (hearing) goal = .35 + .65 * Math.abs(Math.sin(t * 7 + i * .55));
				else if (listening) goal = .2 + Math.exp(-((i - t * 3 % smooth.length) ** 2) / 1.4) * .55;
				smooth[i] += (goal - smooth[i]) * .22;
				const el = bars.current[i];
				if (el) el.style.transform = `scaleY(${Math.max(.12, smooth[i])})`;
			}
			frame = window.requestAnimationFrame(loop);
		};
		frame = window.requestAnimationFrame(loop);
		return () => window.cancelAnimationFrame(frame);
	}, []);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "flex h-12 items-center justify-center gap-1",
		"aria-hidden": true,
		children: Array.from({ length: 16 }, (_, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			ref: (node) => {
				bars.current[index] = node;
			},
			className: `h-10 w-1 origin-center rounded-full ${phase === "hearing" ? "bg-accent" : phase === "listening" ? "bg-ink" : "bg-muted"}`,
			style: { transform: "scaleY(0.22)" }
		}, index))
	});
}
var SplitComponent = DictationApp;
//#endregion
export { SplitComponent as component };
