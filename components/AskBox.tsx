"use client";

import { useRef, useState } from "react";
import { MAX_QUESTION, MESSAGES, eventQuestions, suggestedQuestions, type AskResponse } from "@/lib/ask";
import Sheet from "./Sheet";

const CLIENT_TIMEOUT_MS = 12_000; // a little over the server's 10 s

type State = { kind: "idle" } | { kind: "loading"; question: string } | { kind: "done"; question: string; res: AskResponse };

// F7 Ask box in its own sheet: questions about India's Games as a whole.
export default function AskBox({ t, onClose }: { t: number; onClose: () => void }) {
  return (
    <Sheet title="Ask about India's Games" onClose={onClose}>
      <AskPanel t={t} />
    </Sheet>
  );
}

// The Ask form, answer and suggested questions: a live question answered by the server, grounded
// in the data as of replay time t. With an eventId (an event's details sheet) the suggestions are
// about that event, and the server reads "who won?" as a question about it.
export function AskPanel({ t, eventId, autoFocus = true }: { t: number; eventId?: string; autoFocus?: boolean }) {
  const [question, setQuestion] = useState("");
  const [state, setState] = useState<State>({ kind: "idle" });
  const inFlight = useRef<AbortController | null>(null);

  const questionsFor = (at: number) => (eventId ? eventQuestions(eventId, at) : suggestedQuestions(at));

  async function ask(q: string) {
    const text = q.trim();
    if (!text || state.kind === "loading") return;
    setQuestion(text);
    setState({ kind: "loading", question: text });
    const ctrl = new AbortController();
    inFlight.current = ctrl;
    const timer = setTimeout(() => ctrl.abort(), CLIENT_TIMEOUT_MS);
    let res: AskResponse;
    try {
      const r = await fetch("/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: text, t, ...(eventId && { eventId }) }),
        signal: ctrl.signal,
      });
      res = (await r.json()) as AskResponse;
      if (typeof res?.ok !== "boolean") throw new Error("bad response");
    } catch {
      res = { ok: false, message: MESSAGES.failed, suggestions: questionsFor(t) };
    } finally {
      clearTimeout(timer);
    }
    if (inFlight.current === ctrl) setState({ kind: "done", question: text, res });
  }

  const suggestions = state.kind === "done" && !state.res.ok ? state.res.suggestions : questionsFor(t);

  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(question);
        }}
        className="flex gap-2"
      >
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={MAX_QUESTION}
          placeholder={eventId ? "Ask anything about this event" : "e.g. What does India need to finish 4th?"}
          className="min-w-0 flex-1 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm placeholder:text-white/40"
          aria-label="Your question"
          autoFocus={autoFocus}
        />
        <button
          type="submit"
          disabled={!question.trim() || state.kind === "loading"}
          className="rounded-lg bg-[#FF9933] px-3 py-2 text-sm font-semibold text-black disabled:opacity-40"
        >
          Ask
        </button>
      </form>
      <p className="mt-1 text-right text-[10px] text-white/40">
        {question.length}/{MAX_QUESTION}
      </p>

      <div className="mt-2 min-h-16" aria-live="polite">
        {state.kind === "loading" && (
          <div className="space-y-2" aria-busy="true" aria-label="Getting an answer">
            <div className="h-3 w-11/12 animate-pulse rounded bg-white/10" />
            <div className="h-3 w-8/12 animate-pulse rounded bg-white/10" />
          </div>
        )}
        {state.kind === "done" && state.res.ok && (
          <div className="rounded-lg border border-white/10 bg-white/[0.04] p-3 text-sm">
            <p className="text-white/90">{state.res.answer}</p>
            <p className="mt-2 text-[11px] text-white/40">AI answer from the app&apos;s data as of {state.res.asOf} IST.</p>
          </div>
        )}
        {state.kind === "done" && !state.res.ok && <p className="text-sm text-white/80">{state.res.message}</p>}
      </div>

      <div className="mt-3 flex flex-col items-start gap-2" aria-label="Suggested questions">
        {suggestions.map((s) => (
          <button
            key={s}
            onClick={() => void ask(s)}
            disabled={state.kind === "loading"}
            className="rounded-full border border-white/15 px-3 py-1 text-left text-xs text-white/75 hover:border-[#FF9933]/60 disabled:opacity-40"
          >
            {s}
          </button>
        ))}
      </div>
    </>
  );
}
