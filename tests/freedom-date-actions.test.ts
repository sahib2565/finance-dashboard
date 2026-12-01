import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaultFreedomPlan } from "@/lib/freedom-date";

const mocks = vi.hoisted(() => ({
  verify: vi.fn(),
  cookies: vi.fn(),
  revalidate: vi.fn(),
  list: vi.fn(),
  save: vi.fn(),
  remove: vi.fn(),
}));
vi.mock("next/headers", () => ({ cookies: mocks.cookies }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("@/lib/auth", () => ({
  SESSION_COOKIE: "fd_session",
  verifySessionToken: mocks.verify,
}));
vi.mock("@/lib/server/freedom-date", () => ({
  listFreedomScenarios: mocks.list,
  saveFreedomScenario: mocks.save,
  deleteFreedomScenario: mocks.remove,
}));
import {
  listFreedomScenarios,
  saveFreedomScenario,
  deleteFreedomScenario,
} from "@/app/actions/freedom-date";

const input = {
  name: "Retire at 60",
  currency: "EUR",
  plan: defaultFreedomPlan(100_000, 10_000, 7),
};
beforeEach(() => {
  vi.resetAllMocks();
  mocks.cookies.mockResolvedValue({ get: () => ({ value: "signed-token" }) });
  mocks.verify.mockResolvedValue(true);
  mocks.save.mockResolvedValue({ id: "scenario-id" });
});

describe("Freedom plan action boundaries", () => {
  it("requires authentication before reading, saving, or deleting a plan", async () => {
    mocks.verify.mockResolvedValue(false);
    for (const action of [
      () => listFreedomScenarios(),
      () => saveFreedomScenario(input),
      () => deleteFreedomScenario("scenario-id"),
    ]) {
      await expect(action()).rejects.toThrow("Please sign in");
    }
    for (const operation of [
      mocks.list,
      mocks.save,
      mocks.remove,
      mocks.revalidate,
    ])
      expect(operation).not.toHaveBeenCalled();
  });
  it("persists the complete plan and refreshes Projections after mutations", async () => {
    expect(await saveFreedomScenario(input)).toEqual({ id: "scenario-id" });
    expect(mocks.save).toHaveBeenCalledWith(input);
    expect(mocks.revalidate).toHaveBeenCalledWith("/projections");
    mocks.revalidate.mockClear();
    await deleteFreedomScenario("scenario-id");
    expect(mocks.remove).toHaveBeenCalledWith("scenario-id");
    expect(mocks.revalidate).toHaveBeenCalledWith("/projections");
  });
  it("does not revalidate after a failed save", async () => {
    mocks.save.mockRejectedValue(new Error("Invalid plan"));
    await expect(saveFreedomScenario(input)).rejects.toThrow("Invalid plan");
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });
});
