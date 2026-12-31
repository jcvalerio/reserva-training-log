import { beforeEach, expect, it, vi } from "vitest";
import { setExerciseLoadingModelAction } from "./actions";

const { find, save } = vi.hoisted(() => ({ find: vi.fn(), save: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/auth-server", () => ({ requireCurrentUser: async () => ({ id: "user" }) }));
vi.mock("@/profile/profile-repository", () => ({ getAthleteProfileForUser: async () => ({ id: "profile" }) }));
vi.mock("@/plans/plan-repository", () => ({}));
vi.mock("@/training/gym-repository", () => ({
  getOrCreateDefaultGym: async () => ({ id: "gym" }),
  saveExerciseSetup: save,
}));
vi.mock("@/workouts/workout-repository", () => ({ findSessionExerciseByName: find }));

function submit(model: string, step = "5") {
  const form = new FormData();
  form.set("workoutSessionId", "session");
  form.set("exerciseNameEs", "remo");
  form.set("loadingModel", model);
  form.set("incrementValue", step);
  form.set("incrementUnit", "kg");
  return setExerciseLoadingModelAction({ status: "idle" }, form);
}

beforeEach(() => {
  vi.clearAllMocks();
  find.mockResolvedValue({ exerciseNameEs: "Remo", exerciseId: "exercise" });
});

it("saves and clears the stack for the session exercise at the athlete's gym", async () => {
  expect(await submit("stack")).toEqual({ status: "saved" });
  expect(find).toHaveBeenCalledWith("profile", "session", "remo");
  expect(save).toHaveBeenCalledWith("profile", "gym", "Remo", "exercise", {
    stack: { increment: { value: 5, unit: "kg" }, addOn: null },
  });
  await submit("clear_stack", "");
  expect(save).toHaveBeenLastCalledWith("profile", "gym", "Remo", "exercise", { stack: null });
});

it("rejects invalid stacks and exercises outside the athlete's session", async () => {
  expect((await submit("stack", "0")).status).toBe("error");
  find.mockResolvedValueOnce(null);
  expect((await submit("stack")).status).toBe("error");
  expect(save).not.toHaveBeenCalled();
});

it.each(["other", "plate_loaded"])("changes only the active mode for %s", async loadingModel => {
  expect(await submit(loadingModel)).toEqual({ status: "saved" });
  expect(save).toHaveBeenCalledWith("profile", "gym", "Remo", "exercise", { loadingModel });
});
