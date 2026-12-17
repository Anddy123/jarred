import { expect, test } from "vitest";
import { stripeApiOverride } from "./stripe-config";

test("without an override the SDK talks to Stripe", () => {
  expect(stripeApiOverride(undefined, "sk_live_x")).toEqual({});
  expect(stripeApiOverride("", "sk_live_x")).toEqual({});
});

test("a test key may use a local stub", () => {
  expect(stripeApiOverride("http://127.0.0.1:4103", "sk_test_x")).toEqual({
    protocol: "http",
    host: "127.0.0.1",
    port: "4103",
  });
});

test("live keys and remote hosts are refused", () => {
  expect(() => stripeApiOverride("http://127.0.0.1:4103", "sk_live_x")).toThrow(
    /test key/,
  );
  expect(() => stripeApiOverride("http://127.0.0.1:4103", "rk_live_x")).toThrow(
    /test key/,
  );
  expect(() =>
    stripeApiOverride("https://stripe.example.com", "sk_test_x"),
  ).toThrow(/loopback/);
});
