import { describe, expect, it } from "vitest";
import { AskRequest, askContext, eventLabel, eventQuestions, suggestedQuestions } from "../lib/ask";
import { events } from "../lib/schema";
import { formatIST, toMs } from "../lib/replay";
import { medalTableAt } from "../lib/medals";
import { MID, WINDOW_END, WINDOW_START, ist, makeEvent } from "./helpers";

const STEP = 15 * 60 * 1000;

describe("AskRequest", () => {
  it("accepts a question of up to 200 characters inside the replay window", () => {
    expect(AskRequest.safeParse({ question: "  Who won hockey?  ", t: MID })).toEqual({ success: true, data: { question: "Who won hockey?", t: MID } });
    expect(AskRequest.safeParse({ question: "x".repeat(200), t: MID }).success).toBe(true);
  });

  it("rejects empty, too long, missing or out-of-window input", () => {
    for (const bad of [{ question: "   ", t: MID }, { question: "x".repeat(201), t: MID }, { question: "hi" }, { question: "hi", t: WINDOW_END + 1 }, { question: "hi", t: "12:00" }, null]) {
      expect(AskRequest.safeParse(bad).success).toBe(false);
    }
  });
});

describe("askContext: no future leakage", () => {
  it("an event ending after t has no result, outcome, end time or later updates in the context (every 15 min)", () => {
    for (let t = WINDOW_START; t <= WINDOW_END; t += STEP) {
      const ctx = askContext(t);
      const text = JSON.stringify(ctx);
      expect(ctx.events).toHaveLength(events.length);
      events.forEach((e, i) => {
        const entry = ctx.events[i]; // eventsAt keeps the data order
        expect(entry.event).toBe(e.name);
        if (toMs(e.endIST) > t) {
          expect(entry.status).not.toBe("done");
          expect(entry).not.toHaveProperty("result");
          expect(entry).not.toHaveProperty("indiaOutcome");
          expect(entry).not.toHaveProperty("endedIST");
          if (e.resultSummary) expect(text).not.toContain(e.resultSummary);
        } else {
          expect(entry.status).toBe("done");
          expect(entry).toHaveProperty("result");
        }
        for (const s of e.snapshots) if (toMs(s.atIST) > t) expect(text).not.toContain(s.summary);
      });
    }
  });

  it("a fixture event one minute from ending is absent from results; one minute later it is there", () => {
    const e = makeEvent({
      id: "x",
      name: "Fixture final",
      indiaAthletes: ["A"],
      indiaOutcome: "gold",
      resultSummary: "SECRET RESULT",
      venue: { name: "Test Arena", city: "Nagoya", source: "https://example.com/v" },
      playerOfMatch: { name: "SECRET STAR", reason: "Top score.", source: "https://example.com/p" },
    });
    const before = askContext(ist("10:59"), [e]);
    expect(JSON.stringify(before)).not.toContain("SECRET RESULT");
    expect(JSON.stringify(before)).not.toContain("SECRET STAR");
    expect(before.events[0]).toMatchObject({ venue: "Test Arena, Nagoya" });
    expect(before.events[0]).toMatchObject({ status: "live" });
    expect(before.medalTable.find((r) => r.code === "IND")!.gold).toBe(medalTableAt(ist("10:59"), undefined, [e]).find((r) => r.code === "IND")!.gold);
    const after = askContext(ist("11:00"), [e]);
    expect(after.events[0]).toMatchObject({ status: "done", indiaOutcome: "gold", resultSummary: "SECRET RESULT", endedIST: "11:00", playerOfMatch: "SECRET STAR" });
  });

  it("non-India events that haven't ended show no time (their start equals their medal time)", () => {
    const ctx = askContext(MID);
    const football = ctx.events.find((x) => x.sport === "Football")!;
    expect(football).toEqual({ sport: "Football", event: expect.any(String), status: "upcoming" });
  });

  it("the medal table in the context equals medalTableAt(t)", () => {
    for (const t of [WINDOW_START, MID, WINDOW_END]) {
      const ctx = askContext(t);
      expect(ctx.medalTable.map((r) => [r.code, r.gold, r.silver, r.bronze, r.rank])).toEqual(medalTableAt(t).map((r) => [r.code, r.gold, r.silver, r.bronze, r.rank]));
      expect(ctx.now.startsWith(formatIST(t))).toBe(true);
    }
  });

  it("names countries in results", () => {
    const done = askContext(WINDOW_END).events.find((x) => x.event.startsWith("Men's hockey"))!;
    expect(done).toMatchObject({ result: { gold: "India (IND)" }, indiaOutcome: "gold" });
  });
});

describe("suggestedQuestions", () => {
  it("returns 3 questions that fit the moment", () => {
    expect(suggestedQuestions(WINDOW_START)).toHaveLength(3);
    expect(suggestedQuestions(WINDOW_START)[0]).toMatch(/tally/);
    expect(suggestedQuestions(MID)[1]).toMatch(/How is India doing in the/);
    expect(suggestedQuestions(WINDOW_END)[1]).toBe("Which India events won gold today?");
  });

  it("never names an event that hasn't started", () => {
    for (let t = WINDOW_START; t <= WINDOW_END; t += STEP) {
      for (const q of suggestedQuestions(t)) {
        for (const e of events) if (toMs(e.startIST) > t) expect(q).not.toContain(e.name);
      }
    }
  });
});

describe("asking about one event", () => {
  it("AskRequest accepts an India event id and rejects anything else", () => {
    expect(AskRequest.safeParse({ question: "Who won?", t: MID, eventId: "glf-m-ind" }).success).toBe(true);
    expect(AskRequest.safeParse({ question: "Who won?", t: MID, eventId: "fbl-m" }).success).toBe(false); // not an India event
    expect(AskRequest.safeParse({ question: "Who won?", t: MID, eventId: "nope" }).success).toBe(false);
  });

  it("labels events naturally, adding the sport only when the name lacks it", () => {
    const byId = (id: string) => events.find((e) => e.id === id)!;
    expect(eventLabel(byId("glf-m-ind"))).toBe("the golf men's individual stroke play");
    expect(eventLabel(byId("glf-w-ind"))).toBe("the golf women's individual stroke play");
    expect(eventLabel(byId("ckt-m"))).toBe("the men's cricket final: India vs Pakistan");
  });

  it("suggests questions that fit the event's status at t", () => {
    expect(eventQuestions("hoc-m", MID)[0]).toBe("When does the men's hockey final: India vs Malaysia start?");
    expect(eventQuestions("hoc-m", ist("16:00"))[0]).toBe("How is India doing in the men's hockey final: India vs Malaysia?");
    expect(eventQuestions("ckt-m", ist("14:00"))[2]).toBe("Who was Player of the Match in the men's cricket final: India vs Pakistan?");
    expect(eventQuestions("glf-m-ind", WINDOW_END)[1]).toBe("Who won the medals in the golf men's individual stroke play?");
  });

  it("for a live event with no updates, only suggests questions the data can answer", () => {
    const q = eventQuestions("glf-w-ind", WINDOW_START); // live from 03:13, no in-round updates
    expect(q.join(" ")).not.toMatch(/How is India doing|What does India need/);
    expect(q[0]).toBe("Who is competing for India in the golf women's individual stroke play?");
    expect(eventQuestions("glf-w-ind", WINDOW_END)[0]).toBe("How did India do in the golf women's individual stroke play?");
  });

  it("never asks about Player of the Match before the event has ended", () => {
    expect(eventQuestions("ckt-m", ist("13:31")).join(" ")).not.toContain("Player of the Match");
  });

  it("falls back to the general questions for an unknown id", () => {
    expect(eventQuestions("nope", MID)).toEqual(suggestedQuestions(MID));
  });
});
