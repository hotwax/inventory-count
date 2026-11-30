import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The worker is real; only Comlink and the HTTP transport are doubles.
const state = vi.hoisted(() => ({ api: null as any, request: vi.fn(), posted: [] as any[] }));
vi.mock("comlink", () => ({ expose: (api: any) => { state.api = api; } }));
vi.mock("@common/core/workerRemoteApi", () => ({ default: (...args: any[]) => state.request(...args) }));
vi.mock("@common/core/logger", () => ({ default: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

const lock = { inventoryCountImportId: "S1", fromDate: 1000, userId: "u", deviceId: "d" };
const payload = () => ({ inventoryCountImportId: "S1", lock: { ...lock, thruDate: Date.now() + 300000 }, leaseSeconds: 300,
  gracePeriod: 0, maargUrl: "https://maarg.test/rest/s1/", token: "t", userId: "u", deviceId: "d" });
const types = () => state.posted.map(message => message.type);
const isLockCheck = (request: any) => request.url === "oms/dataDocumentView";

describe("lockHeartbeatWorker", () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    state.posted = [];
    state.request.mockReset();
    (globalThis as any).self = { postMessage: (message: any) => state.posted.push(message) };
    await import("./lockHeartbeatWorker");
  });
  afterEach(() => {
    state.api?.stopHeartbeat();
    vi.useRealTimers();
  });

  it("extends the lease when the lock is still active", async () => {
    state.request.mockImplementation((request: any) => Promise.resolve(isLockCheck(request) ? { entityValueList: [lock] } : {}));
    await state.api.startHeartbeat(payload());

    expect(types()).toEqual(["heartbeatSuccess"]);
    expect(state.request.mock.calls.some(([request]) => request.method === "PUT")).toBe(true);
  });

  it("keeps the lease on a failed lock check instead of reporting it force-released", async () => {
    state.request.mockImplementation((request: any) => isLockCheck(request)
      ? Promise.reject(Object.assign(new Error("Network Error"), { code: "ERR_NETWORK" }))
      : Promise.resolve({}));
    await state.api.startHeartbeat(payload());

    expect(types()).toEqual(["heartbeatError"]);
    // The next beat still runs, and succeeds once the connection is back.
    state.request.mockImplementation((request: any) => Promise.resolve(isLockCheck(request) ? { entityValueList: [lock] } : {}));
    await vi.advanceTimersByTimeAsync(30000);
    expect(types()).toEqual(["heartbeatError", "heartbeatSuccess"]);
  });

  it("reports a force release only when the server answers with no active lock", async () => {
    state.request.mockResolvedValue({ entityValueList: [] });
    await state.api.startHeartbeat(payload());

    expect(types()).toEqual(["lockForceReleased"]);
  });

  it("neither extends nor reports a lock once the heartbeat was stopped mid-beat", async () => {
    let answerCheck: (value: any) => void = () => undefined;
    state.request.mockImplementation((request: any) => isLockCheck(request)
      ? new Promise(resolve => { answerCheck = resolve; })
      : Promise.resolve({}));
    const started = state.api.startHeartbeat(payload());
    state.api.stopHeartbeat();
    answerCheck({ entityValueList: [lock] });
    await started;

    expect(types()).toEqual([]);
    expect(state.request.mock.calls.some(([request]) => request.method === "PUT")).toBe(false);
  });
});
