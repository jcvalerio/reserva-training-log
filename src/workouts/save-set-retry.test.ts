import { beforeEach, describe, expect, it, vi } from "vitest";

import { saveSetForSession, type SaveSetInput } from "./workout-repository";

const { where, values, returning, onConflictDoNothing } = vi.hoisted(() => ({
  where: vi.fn(),
  values: vi.fn(),
  returning: vi.fn(),
  onConflictDoNothing: vi.fn(),
}));

vi.mock("@/db", () => ({
  db: {
    select: () => ({ from: () => ({ where }) }),
    insert: () => ({ values }),
  },
}));

const input: SaveSetInput = {
  requestId: "7d359278-9bb0-4468-954c-edbe35a5229b",
  workoutSessionId: "session",
  exercisePrescriptionId: "exercise",
  prescriptionType: "strength",
  actualWeightKg: "85.00",
  actualReps: 10,
  rir: 0,
  side: "bilateral",
  painScore: null,
  painLocation: null,
  notes: "Pausa",
};

describe("saving a set after an interrupted response", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    where.mockResolvedValueOnce([{ id: "exercise-log" }]).mockResolvedValueOnce([{ setNumber: 1 }]);
    values.mockReturnValue({ onConflictDoNothing });
    onConflictDoNothing.mockReturnValue({ returning });
  });

  it("uses the draft request ID as the existing primary key", async () => {
    returning.mockResolvedValueOnce([{ setNumber: 2 }]);
    expect(await saveSetForSession(input)).toEqual({ setNumber: 2, setId: input.requestId });
    expect(values).toHaveBeenCalledWith(expect.objectContaining({ id: input.requestId, exerciseLogId: "exercise-log" }));
    expect(onConflictDoNothing).toHaveBeenCalledOnce();
  });

  it("returns the original set number when a retry collides", async () => {
    returning.mockResolvedValueOnce([]);
    where.mockResolvedValueOnce([{ setNumber: 1 }]);
    expect(await saveSetForSession(input)).toEqual({ setNumber: 1, setId: input.requestId });
    expect(values).toHaveBeenCalledOnce();
  });

  it("cannot confirm another exercise's set", async () => {
    returning.mockResolvedValueOnce([]);
    where.mockResolvedValueOnce([]);
    await expect(saveSetForSession(input)).rejects.toThrow("does not belong");
  });
});
