import { beforeEach, describe, expect, it, vi } from "vitest";

const { api, logger } = vi.hoisted(() => ({
  api: vi.fn(),
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() }
}));
vi.mock("@common", () => ({
  api: (...args: any[]) => api(...args),
  commonUtil: { hasError: (resp: any) => !!resp?.data?._ERROR_MESSAGE_ },
  logger
}));
vi.mock("@/stores/productStore", () => ({ useProductStore: () => ({}) }));

import { useInventoryCountRun } from "./useInventoryCountRun";

const params = { pageIndex: 0, pageSize: 250, facilityId: "182", statusId: "CYCLE_CNT_CREATED,CYCLE_CNT_IN_PRGS", statusId_op: "in" };

describe("getCreatedAndAssignedWorkEfforts", () => {
  beforeEach(() => {
    api.mockReset();
    Object.values(logger).forEach(fn => fn.mockReset());
  });

  it("returns the store's open counts", async () => {
    api.mockResolvedValue({ status: 200, data: { cycleCounts: [{ workEffortId: "W1" }], cycleCountsCount: 3 } });
    const result = await useInventoryCountRun().getCreatedAndAssignedWorkEfforts(params);

    expect(result.workEfforts).toEqual([{ workEffortId: "W1", sessions: [] }]);
    expect(result.isScrollable).toBe(true);
  });

  it("treats no open counts as an answer, not an error", async () => {
    api.mockResolvedValue({ status: 200, data: { cycleCounts: [], cycleCountsCount: 0 } });
    const result = await useInventoryCountRun().getCreatedAndAssignedWorkEfforts(params);

    expect(result).toEqual({ workEfforts: [], total: 0, isScrollable: false });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it("throws a failed request so the page does not show 'All caught up!'", async () => {
    const networkError = Object.assign(new Error("Network Error"), { code: "ERR_NETWORK" });
    api.mockRejectedValue(networkError);

    await expect(useInventoryCountRun().getCreatedAndAssignedWorkEfforts(params)).rejects.toBe(networkError);
  });

  it("throws a server error answer", async () => {
    api.mockResolvedValue({ status: 200, data: { _ERROR_MESSAGE_: "Unauthorized" } });

    await expect(useInventoryCountRun().getCreatedAndAssignedWorkEfforts(params)).rejects.toBeTruthy();
  });
});
