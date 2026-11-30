import { afterEach, describe, expect, it, vi } from "vitest";
import { isConnectionError } from "./connectionError";
import { describeWorkerError, isWorkerLoadFailure, withTimeout } from "./workerStartup";

describe("worker startup", () => {
  afterEach(() => vi.useRealTimers());

  it("tells a script that never loaded from an error thrown inside the worker", () => {
    // Safari and Chrome fire a plain Event, with no message, when the worker script fails to download.
    expect(isWorkerLoadFailure(new Event("error"))).toBe(true);
    expect(describeWorkerError(new Event("error"))).toBe("the worker script did not load");
    const thrown = new ErrorEvent("error", { message: "boom", filename: "w.js", lineno: 3, colno: 7 });
    expect(isWorkerLoadFailure(thrown)).toBe(false);
    expect(describeWorkerError(thrown)).toBe("boom (w.js:3:7)");
  });

  it("rejects a call that does not answer in time and passes through one that does", async () => {
    vi.useFakeTimers();
    const silent = withTimeout(new Promise(() => undefined), 1000, "no answer");
    const assertion = expect(silent).rejects.toThrow("no answer");
    await vi.advanceTimersByTimeAsync(1000);
    await assertion;
    await expect(withTimeout(Promise.resolve(5), 1000, "no answer")).resolves.toBe(5);
  });
});

describe("isConnectionError", () => {
  it("is true only when the request never reached the server", () => {
    expect(isConnectionError(Object.assign(new Error("Network Error"), { code: "ERR_NETWORK" }))).toBe(true);
    expect(isConnectionError(Object.assign(new Error("timeout of 0ms exceeded"), { code: "ECONNABORTED" }))).toBe(true);
    expect(isConnectionError({ message: "Network Error", response: { status: 500 } })).toBe(false);
    expect(isConnectionError({ response: { status: 401 } })).toBe(false);
    expect(isConnectionError(undefined)).toBe(false);
  });
});
