import { describe, expect, it, vi } from "vitest";

import { getPriorStrengthInstancesForNames } from "./workout-repository";

const query = vi.hoisted(() =>
  vi.fn<(sql: string, params: unknown[]) => Promise<{ rows: unknown[][] }>>().mockResolvedValue({ rows: [] }),
);

vi.mock("@/db", async () => {
  const { drizzle } = await import("drizzle-orm/pg-proxy");
  return { db: drizzle(query) };
});

describe("recap history", () => {
  it("limits comparisons to earlier workouts by this athlete, most recent first", async () => {
    const end = new Date("2026-12-29T14:00:00Z");
    await getPriorStrengthInstancesForNames("athlete", ["Remo"], end);
    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain('"workout_session"."completed_at" <');
    expect(sql).toContain('order by "workout_session"."completed_at" desc');
    expect(params).toEqual(["athlete", "completed", "strength", "Remo", end.toISOString()]);
  });

  it("never uses unrestricted history for a session missing its completion time", async () => {
    query.mockClear();
    expect(await getPriorStrengthInstancesForNames("athlete", ["Remo"], null)).toEqual(new Map());
    expect(query).not.toHaveBeenCalled();
  });
});
