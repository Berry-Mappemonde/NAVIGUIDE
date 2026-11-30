// #104 suite : 429 « occupé » traduit, et Retry repose la question sans la dupliquer.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chatErrorKey, isRetryableChatError, postLogbookChat } from "./logbookChatRequest.js";
import fr from "../i18n/fr.js";
import en from "../i18n/en.js";

const here = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(here, "..", p), "utf8");
const response = (status, payload) => ({ ok: status >= 200 && status < 300, status, json: async () => payload });

describe("logbook chat: busy (429) and Retry (#104)", () => {
  it("a 429 from the rate limiter is classified as busy, with FR and EN text", async () => {
    await assert.rejects(
      postLogbookChat({ url: "/chat", body: {}, fetchImpl: async () => response(429, { detail: "trop de requêtes — réessayez dans une minute" }) }),
      (err) => err.code === "busy" && err.status === 429,
    );
    assert.equal(chatErrorKey("busy"), "chatErrBusy");
    assert.ok(fr.chatErrBusy && en.chatErrBusy && fr.chatErrBusy !== en.chatErrBusy);
    assert.ok(fr.chatRetry && en.chatRetry && fr.chatRetry !== en.chatRetry);
  });

  it("only errors that can pass are retryable", () => {
    for (const code of ["timeout", "network", "busy", "server"]) assert.equal(isRetryableChatError(code), true, code);
    for (const code of ["empty", "tooLong", "aborted", undefined]) assert.equal(isRetryableChatError(code), false, String(code));
  });

  it("the hook keeps the failed question, and retry() drops it before asking again", () => {
    const hook = read("hooks/useLogbookChat.js");
    assert.match(hook, /if \(mounted\.current && isRetryableChatError\(err\?\.code\)\) setFailed\(\{ text: q, t: timestamp \}\)/);
    assert.match(hook, /const retry = useCallback\(\(\) => \{[\s\S]*?filter\([\s\S]*?return ask\(failed\.text\);/);
    assert.match(hook, /canRetry: Boolean\(failed\) && !pending/);
  });

  it("the Retry button sits next to the error and the sidebar wires it only when retry is possible", () => {
    const chat = read("components/LogbookChat.jsx");
    const sidebar = read("components/Sidebar.jsx");
    assert.match(chat, /data-testid="logbook-chat-error"[\s\S]{0,200}data-testid="logbook-chat-retry"/);
    assert.match(chat, /t\("chatRetry"\)/);
    assert.match(sidebar, /onRetry=\{chat\.canRetry \? chat\.retry : null\}/);
  });
});
