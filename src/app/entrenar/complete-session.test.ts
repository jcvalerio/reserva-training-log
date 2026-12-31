import { beforeEach, describe, expect, it, vi } from "vitest";

import { completeSessionAction } from "./actions";

const { findSession, finish, revalidate } = vi.hoisted(() => ({
  findSession: vi.fn(),
  finish: vi.fn(),
  revalidate: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: revalidate }));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw new Error(`redirect ${path}`); } }));
vi.mock("@/lib/auth-server", () => ({ requireCurrentUser: async () => ({ id: "user" }) }));
vi.mock("@/profile/profile-repository", () => ({ getAthleteProfileForUser: async () => ({ id: "profile" }) }));
vi.mock("@/plans/plan-repository", () => ({}));
vi.mock("@/training/gym-repository", () => ({}));
vi.mock("@/workouts/workout-repository", () => ({
  getWorkoutSessionForProfile: findSession,
  completeWorkoutSession: finish,
}));

function submit() {
  const form = new FormData();
  form.set("workoutSessionId", "workout");
  form.set("notes", " Buen ritmo ");
  form.set("sessionRpe", "8");
  return completeSessionAction(form);
}

describe("completeSessionAction", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("saves feedback and opens the completed workout directly", async () => {
    findSession.mockResolvedValue({ id: "workout", status: "active" });
    await expect(submit()).rejects.toThrow(/^redirect \/entrenar\/workout$/);
    expect(findSession).toHaveBeenCalledWith("workout", "profile");
    expect(finish).toHaveBeenCalledWith("workout", { notes: "Buen ritmo", sessionRpe: 8 });
    expect(revalidate).toHaveBeenCalledWith("/entrenar/workout");
  });

  it("opens a replayed confirmation without changing its original completion date", async () => {
    findSession.mockResolvedValue({ id: "workout", status: "completed" });
    await expect(submit()).rejects.toThrow(/^redirect \/entrenar\/workout$/);
    expect(finish).not.toHaveBeenCalled();
  });

  it("returns to the picker for an inaccessible workout", async () => {
    findSession.mockResolvedValue(null);
    await expect(submit()).rejects.toThrow(/^redirect \/entrenar$/);
    expect(finish).not.toHaveBeenCalled();
  });
});
