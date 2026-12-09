import { describe, expect, it } from "vitest";
import { readReplyOffer, REPLY_OFFER_TYPE, replyOfferState } from "../src/model.js";
import quickReply, { replyOfferFromParams, replyOfferLines, replyOfferResultText } from "../src/extension.js";
import { createReplyOfferRenderer } from "../src/pi-web-plugin.js";

const AUTHORIZE = "approve deploy a1b2c3";

describe("reply offer model", () => {
   it("keeps each reply verbatim apart from whitespace, drops blanks and duplicates, caps at four", () => {
      const offer = replyOfferFromParams({ prompt: "  Approve the write?  ", replies: [`  ${AUTHORIZE} `, "", AUTHORIZE, "a", "b", "c", "d"] });
      expect(offer).toEqual({ prompt: "Approve the write?", replies: [AUTHORIZE, "a", "b", "c"] });
   });

   it("refuses an offer with nothing to send", () => {
      expect(() => replyOfferFromParams({ replies: ["  "] })).toThrow("offer_reply needs");
   });

   it("reads stored payloads defensively", () => {
      expect(readReplyOffer(undefined)).toBeUndefined();
      expect(readReplyOffer({ replies: "x" })).toBeUndefined();
      expect(readReplyOffer({ replies: [1, " "] })).toBeUndefined();
      expect(readReplyOffer({ prompt: 3, replies: [AUTHORIZE] })).toEqual({ prompt: undefined, replies: [AUTHORIZE] });
   });

   it("is settled by the first later user message, whatever this page has in flight", () => {
      const offer = { prompt: undefined, replies: [AUTHORIZE, "cancel"] };
      expect(replyOfferState(offer, [], undefined)).toEqual({ kind: "open" });
      expect(replyOfferState(offer, [], AUTHORIZE)).toEqual({ kind: "sending", reply: AUTHORIZE });
      expect(replyOfferState(offer, [`${AUTHORIZE}\n`], undefined)).toEqual({ kind: "sent", reply: AUTHORIZE });
      expect(replyOfferState(offer, ["wait", AUTHORIZE], AUTHORIZE)).toEqual({ kind: "superseded" });
   });

   it("tells the agent nothing is approved yet and shows a terminal what to type", () => {
      const offer = { prompt: "Deploy to staging", replies: [AUTHORIZE] };
      expect(replyOfferResultText(offer)).toContain("Nothing has been sent or approved yet");
      expect(replyOfferLines(offer)).toEqual(["Deploy to staging", `Reply with: ${AUTHORIZE}`]);
   });
});

interface Template {
   strings: readonly string[];
   values: unknown[];
}

interface ButtonSpec {
   label: string;
   primary?: boolean;
   disabled?: boolean;
   run: () => void;
}

function harness() {
   const buttons: ButtonSpec[] = [];
   const html = (strings: TemplateStringsArray, ...values: unknown[]): Template => ({ strings: [...strings], values });
   const ui = { renderButton: (button: ButtonSpec) => { buttons.push(button); return { button }; } };
   const render = createReplyOfferRenderer({ html, ui } as never);
   return { buttons, render };
}

function textOf(node: unknown): string {
   if (node === null || node === undefined) return "";
   if (Array.isArray(node)) return node.map(textOf).join("");
   if (typeof node === "object" && "strings" in node) {
      const template = node as Template;
      return template.strings.map((part, index) => part.replace(/<[^>]*>/g, "") + textOf(template.values[index])).join("");
   }
   if (typeof node === "object") return "";
   return String(node);
}

function view(patch: Record<string, unknown>) {
   return {
      sessionId: "s1",
      messageId: "",
      tag: "quick-reply-offer",
      payload: { prompt: "Approve?", replies: [AUTHORIZE, "cancel"] },
      streaming: false,
      createdAt: undefined,
      followingUserTexts: [],
      ...patch,
   } as never;
}

describe("PI WEB reply offer card", () => {
   it("sends the pressed reply as the reader's message, once", async () => {
      const { buttons, render } = harness();
      const sent: string[] = [];
      render(view({ sendMessage: (text: string) => { sent.push(text); } }));
      expect(buttons.map((button) => [button.label, button.primary])).toEqual([[AUTHORIZE, true], ["cancel", false]]);
      buttons[0]!.run();
      buttons[0]!.run();
      await Promise.resolve();
      await Promise.resolve();
      expect(sent).toEqual([AUTHORIZE]);
   });

   it("allows another press after a send that failed", async () => {
      const { buttons, render } = harness();
      let calls = 0;
      const sendMessage = () => { calls += 1; return Promise.reject(new Error("offline")); };
      render(view({ sendMessage }));
      buttons[0]!.run();
      await new Promise((resolve) => setTimeout(resolve, 0));
      buttons[0]!.run();
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(calls).toBe(2);
   });

   it("hides the buttons and says what was sent once the transcript has the reply", () => {
      const { buttons, render } = harness();
      const drawn = render(view({ sendMessage: () => undefined, followingUserTexts: [AUTHORIZE] }));
      expect(buttons).toEqual([]);
      expect(textOf(drawn)).toContain(`Sent "${AUTHORIZE}"`);
   });

   it("says the offer was answered otherwise when the next message is something else", () => {
      const { buttons, render } = harness();
      const drawn = render(view({ sendMessage: () => undefined, followingUserTexts: ["something else"] }));
      expect(buttons).toEqual([]);
      expect(textOf(drawn)).toContain("Answered with another message");
   });

   it("falls back to the composer on a host that cannot send for a card", () => {
      const { buttons, render } = harness();
      const inserted: string[] = [];
      render(view({ insertIntoComposer: (text: string) => { inserted.push(text); } }));
      buttons[1]!.run();
      expect(inserted).toEqual(["cancel"]);
   });

   it("shows the phrase to type when the host offers neither", () => {
      const { buttons, render } = harness();
      expect(textOf(render(view({})))).toContain(AUTHORIZE);
      expect(buttons).toEqual([]);
   });
});

describe("offer_reply in pi", () => {
   it("records the offer as an entry, returns at once and draws it in the terminal", async () => {
      const entries: [string, unknown][] = [];
      const tools: { name: string; execute: (...args: unknown[]) => Promise<{ content: { text: string }[]; details: unknown }> }[] = [];
      const renderers = new Map<string, (entry: { data?: unknown }, options: unknown, theme: { fg: (color: string, text: string) => string }) => unknown>();
      quickReply({
         registerTool: (tool: never) => tools.push(tool),
         appendEntry: (type: string, data: unknown) => entries.push([type, data]),
         registerEntryRenderer: (type: string, renderer: never) => renderers.set(type, renderer),
      } as never);
      const [tool] = tools;
      expect(tool?.name).toBe("offer_reply");
      const result = await tool!.execute("call-1", { prompt: "Deploy?", replies: [AUTHORIZE] });
      expect(entries).toEqual([[REPLY_OFFER_TYPE, { prompt: "Deploy?", replies: [AUTHORIZE] }]]);
      expect(result.content[0]?.text).toContain("End your turn now");
      expect(renderers.get(REPLY_OFFER_TYPE)?.({ data: entries[0]?.[1] }, {}, { fg: (_color, text) => text })).toBeDefined();
   });

   it("still registers the tool on a host without entry renderers", () => {
      const tools: unknown[] = [];
      quickReply({ registerTool: (tool: never) => tools.push(tool), appendEntry: () => undefined } as never);
      expect(tools).toHaveLength(1);
   });
});
