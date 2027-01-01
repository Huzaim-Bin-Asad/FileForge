import assert from "node:assert/strict";
import { test } from "node:test";
import { checkRateLimit } from "./rateLimit.ts";

const from = (ip) => ({ headers: new Headers({ "x-forwarded-for": ip }) });
const rule = { limit: 2, windowSeconds: 60 };

test("blocks past the limit, then allows again after the window", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000 });
  assert.equal((await checkRateLimit(from("1.1.1.1"), "a", rule)).success, true);
  assert.equal((await checkRateLimit(from("1.1.1.1"), "a", rule)).success, true);
  assert.deepEqual(await checkRateLimit(from("1.1.1.1"), "a", rule), {
    success: false,
    retryAfterSeconds: 60,
  });
  t.mock.timers.tick(60_000);
  assert.equal((await checkRateLimit(from("1.1.1.1"), "a", rule)).success, true);
});

test("counts each address and each bucket separately", async () => {
  const once = { limit: 1, windowSeconds: 60 };
  assert.equal((await checkRateLimit(from("2.2.2.2"), "b", once)).success, true);
  assert.equal((await checkRateLimit(from("2.2.2.2"), "b", once)).success, false);
  assert.equal((await checkRateLimit(from("3.3.3.3"), "b", once)).success, true);
  assert.equal((await checkRateLimit(from("2.2.2.2"), "c", once)).success, true);
});
