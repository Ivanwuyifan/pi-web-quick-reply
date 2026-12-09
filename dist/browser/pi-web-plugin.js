// src/model.ts
var REPLY_OFFER_TYPE = "quick-reply-offer";
var REPLY_OFFER_MAX_REPLIES = 4;
var REPLY_OFFER_MAX_REPLY_LENGTH = 500;
function normalizeReply(text) {
  return text.replace(/\s+/g, " ").trim();
}
function normalizeReplies(raw) {
  const seen = /* @__PURE__ */ new Set();
  const replies = [];
  for (const entry of raw) {
    if (typeof entry !== "string") continue;
    const reply = normalizeReply(entry);
    if (reply === "" || reply.length > REPLY_OFFER_MAX_REPLY_LENGTH || seen.has(reply)) continue;
    seen.add(reply);
    replies.push(reply);
  }
  return replies.slice(0, REPLY_OFFER_MAX_REPLIES);
}
function readReplyOffer(payload) {
  if (payload === null || typeof payload !== "object") return void 0;
  const record = payload;
  const rawReplies = record["replies"];
  if (!Array.isArray(rawReplies)) return void 0;
  const replies = normalizeReplies(rawReplies);
  if (replies.length === 0) return void 0;
  const rawPrompt = record["prompt"];
  const prompt = typeof rawPrompt === "string" && rawPrompt.trim() !== "" ? rawPrompt.trim() : void 0;
  return { prompt, replies };
}
function replyOfferState(offer, followingUserTexts, pending) {
  const [first] = followingUserTexts;
  if (first !== void 0) {
    const said = normalizeReply(first);
    const reply = offer.replies.find((candidate) => candidate === said);
    return reply === void 0 ? { kind: "superseded" } : { kind: "sent", reply };
  }
  if (pending !== void 0) return { kind: "sending", reply: pending };
  return { kind: "open" };
}

// src/pi-web-plugin.ts
function replyActionOf(view) {
  if (view.sendMessage !== void 0) return { verb: "send", run: view.sendMessage };
  if (view.insertIntoComposer !== void 0) return { verb: "insert", run: view.insertIntoComposer };
  return void 0;
}
function offerKey(view, offer) {
  return JSON.stringify([view.sessionId, offer.prompt ?? null, offer.replies]);
}
function createReplyOfferRenderer(context) {
  const { html, ui } = context;
  const pending = /* @__PURE__ */ new Map();
  function button(label, primary, disabled, run) {
    if (ui?.renderButton !== void 0) return ui.renderButton({ label, primary, disabled, run });
    return html`<button type="button" ?disabled=${disabled} @click=${run}>${label}</button>`;
  }
  function press(key, reply, action) {
    if (action.verb === "insert") {
      void action.run(reply);
      return;
    }
    if (pending.has(key)) return;
    pending.set(key, reply);
    Promise.resolve().then(() => action.run(reply)).catch(() => pending.delete(key));
  }
  function buttons(offer, key, action, state) {
    if (action === void 0) {
      return html`<p class="reply-offer-note">Reply with: ${offer.replies.map((reply) => html`<code>${reply}</code> `)}</p>`;
    }
    const busy = state.kind === "sending";
    return html`<div class="reply-offer-buttons" style="display:flex;flex-wrap:wrap;gap:8px">
         ${offer.replies.map((reply, index) => button(reply, index === 0, busy, () => press(key, reply, action)))}
      </div>`;
  }
  const settledWords = {
    open: () => void 0,
    sending: (state) => state.kind === "sending" ? `Sending "${state.reply}"\u2026` : void 0,
    sent: (state) => state.kind === "sent" ? `Sent "${state.reply}"` : void 0,
    superseded: () => "Answered with another message"
  };
  return (view) => {
    const offer = readReplyOffer(view.payload);
    if (offer === void 0) return html`<p>This reply offer could not be read.</p>`;
    const key = offerKey(view, offer);
    const state = replyOfferState(offer, view.followingUserTexts ?? [], pending.get(key));
    if (state.kind === "sent" || state.kind === "superseded") pending.delete(key);
    const settled = state.kind === "sent" || state.kind === "superseded";
    const words = settledWords[state.kind](state);
    return html`<div class="reply-offer" style="display:flex;flex-direction:column;gap:8px">
         ${offer.prompt === void 0 ? null : html`<p class="reply-offer-prompt" style="margin:0">${offer.prompt}</p>`}
         ${settled ? null : buttons(offer, key, replyActionOf(view), state)}
         ${words === void 0 ? null : html`<small class="reply-offer-status">${words}</small>`}
      </div>`;
  };
}
var plugin = {
  apiVersion: 2,
  name: "Quick Reply",
  activate: (context) => ({
    contributions: {
      messageRenderers: [{ id: "reply-offer", tag: REPLY_OFFER_TYPE, render: createReplyOfferRenderer(context) }]
    }
  })
};
var pi_web_plugin_default = plugin;
export {
  createReplyOfferRenderer,
  pi_web_plugin_default as default
};
