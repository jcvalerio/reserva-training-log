import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PlanSessionTemplate } from "@/plans/plan-repository";
import { toDisplayRir } from "@/training/rir";
import type { SessionRecap } from "@/workouts/session-recap";
import { buildLoadAssist } from "@/workouts/load-assistant";
import type { ExerciseWithLoggedSets, SetLog, WorkoutSession } from "@/workouts/workout-repository";

import type {
  EditSetActionState,
  ReassignExerciseActionState,
  RecordExercisePainActionState,
  ReopenSessionActionState,
  SaveSetActionState,
  SubstituteExerciseActionState,
  UpdateTargetSetsActionState,
  SetLoadingModelActionState,
  SetPlateBuildActionState,
} from "../actions";
import { ClearCompletedSession } from "./use-set-drafts";
import { SessionRunner } from "./session-runner";

const noopSaveSetAction = vi.fn(async (): Promise<SaveSetActionState> => ({ status: "idle" }));
const noopReopenSessionAction = vi.fn(async (): Promise<ReopenSessionActionState> => ({ status: "idle" }));
const noopReassignExerciseAction = vi.fn(async (): Promise<ReassignExerciseActionState> => ({ status: "idle" }));
const noopAddSetToCompletedSessionAction = vi.fn(async (): Promise<SaveSetActionState> => ({ status: "idle" }));
const noopRecordExercisePainAction = vi.fn(
  async (): Promise<RecordExercisePainActionState> => ({ status: "idle" }),
);
const noopUpdateTargetSetsAction = vi.fn(async (): Promise<UpdateTargetSetsActionState> => ({ status: "idle" }));
const noopUpdateSetAction = vi.fn(async (): Promise<EditSetActionState> => ({ status: "idle" }));
const noopDeleteSetAction = vi.fn(async (): Promise<EditSetActionState> => ({ status: "idle" }));
const noopSubstituteExerciseAction = vi.fn(
  async (): Promise<SubstituteExerciseActionState> => ({ status: "idle" }),
);

const template: PlanSessionTemplate = {
  id: "template-1",
  workoutPlanId: "plan-1",
  weekNumber: 1,
  dayIndex: 1,
  nameEs: "Pierna — cuádriceps",
  nameEn: null,
  focus: "Cuádriceps y pantorrilla",
  estimatedDurationMinutes: 60,
  mobilityNotesEs: "Movilidad.",
};

// LoggedSetRow wraps the RIR digit in its own <span> (so a harder-than-target
// set can be colored independently), which splits what used to be one text
// node across an element boundary — getByText's default matcher only looks
// at an element's own direct text, so a plain regex stops matching across
// that boundary. This matches on the full normalized textContent instead,
// same fix testing-library's own error message for "text broken up by
// multiple elements" recommends.
function byNormalizedText(expected: RegExp) {
  return (_content: string, element: Element | null) => {
    if (!element) {
      return false;
    }
    const normalized = element.textContent?.replace(/\s+/g, " ").trim() ?? "";
    if (!expected.test(normalized)) {
      return false;
    }
    return Array.from(element.children).every((child) => {
      const childText = child.textContent?.replace(/\s+/g, " ").trim() ?? "";
      return !expected.test(childText);
    });
  };
}

function buildSession(overrides: Partial<WorkoutSession> = {}): WorkoutSession {
  return {
    id: "session-1",
    athleteProfileId: "profile-1",
    workoutPlanId: "plan-1",
    planSessionTemplateId: "template-1",
    status: "active",
    startedAt: new Date("2026-07-20T12:00:00Z"),
    completedAt: null,
    notes: null,
    sessionRpe: null,
    createdAt: new Date("2026-07-20T12:00:00Z"),
    updatedAt: new Date("2026-07-20T12:00:00Z"),
    ...overrides,
  };
}

function buildSet(overrides: Partial<SetLog> = {}): SetLog {
  return {
    id: "set-1",
    exerciseLogId: "log-1",
    setNumber: 1,
    side: "bilateral",
    actualWeightKg: "80.00",
    actualReps: 10,
    rir: 2,
    actualDurationSeconds: null,
    // Not asked, which is what a freshly logged set now carries: pain is
    // recorded once per exercise, not once per set.
    painScore: null,
    painLocation: null,
    notes: null,
    completedAt: new Date("2026-07-20T12:00:00Z"),
    updatedAt: null,
    ...overrides,
  };
}

function buildRecap(overrides: Partial<SessionRecap> = {}): SessionRecap {
  return {
    durationMinutes: 20,
    completedSetCount: 3,
    totalVolumeLoadKg: 240,
    comparableCount: 0,
    improvedCount: 0,
    personalRecords: [],
    highlights: [],
    ...overrides,
  };
}

function buildExercise(overrides: Partial<ExerciseWithLoggedSets> = {}): ExerciseWithLoggedSets {
  return {
    // Plate assistance off by default: it needs an explicit plate_loaded
    // model and a gym with discs recorded, so every existing test keeps
    // rendering exactly what it did before.
    setupNotesEs: null,
    loadingModel: null,
    loadAssist: null,
    hasPlateInventory: false,
    id: "exercise-a",
    planSessionTemplateId: "template-1",
    orderIndex: 1,
    exerciseNameEs: "Prensa de piernas",
    exerciseNameEn: null,
    phase: "main",
    isUnilateral: false,
    prescriptionType: "strength",
    targetSets: 2,
    targetRepMin: 8,
    targetRepMax: 12,
    targetRir: 2,
    durationSeconds: null,
    restSeconds: 150,
    notesEs: "Ajusta la carga.",
    notesEn: null,
    painSensitive: false,
    substitutionOptionsEs: [],
    loadMechanism: "machine",
    isCompound: true,
    lineageKey: null,
    substitutedForPrescriptionId: null,
    substitutionReasonEs: null,
    exerciseId: null,
    loggedSets: [],
    previousPerformance: null,
    ...overrides,
  };
}

const noopSetLoadingModelAction = async () => ({ status: "idle" }) as const;
const noopSetPlateBuildAction = async () => ({ status: "idle" }) as const;

function runnerElement({
  exercises,
  session = buildSession(),
  recap = null,
  saveSetAction = noopSaveSetAction,
  reopenSessionAction = noopReopenSessionAction,
  updateTargetSetsAction = noopUpdateTargetSetsAction,
  setLoadingModelAction = noopSetLoadingModelAction,
  setPlateBuildAction = noopSetPlateBuildAction,
  updateSetAction = noopUpdateSetAction,
  deleteSetAction = noopDeleteSetAction,
  substituteExerciseAction = noopSubstituteExerciseAction,
  substitutesByExerciseId = {},
  planSubstituteChoices = [],
  smallerSideHint = null,
  initialExerciseId = null,
  reassignExerciseAction = noopReassignExerciseAction,
  addSetToCompletedSessionAction = noopAddSetToCompletedSessionAction,
  recordExercisePainAction = noopRecordExercisePainAction,
  loadFlaggedPrescriptionIds = [],
}: {
  exercises: ExerciseWithLoggedSets[];
  session?: WorkoutSession;
  recap?: SessionRecap | null;
  saveSetAction?: (prevState: SaveSetActionState, formData: FormData) => Promise<SaveSetActionState>;
  reopenSessionAction?: (
    prevState: ReopenSessionActionState,
    formData: FormData,
  ) => Promise<ReopenSessionActionState>;
  updateTargetSetsAction?: (
    prevState: UpdateTargetSetsActionState,
    formData: FormData,
  ) => Promise<UpdateTargetSetsActionState>;
  updateSetAction?: (prevState: EditSetActionState, formData: FormData) => Promise<EditSetActionState>;
  deleteSetAction?: (prevState: EditSetActionState, formData: FormData) => Promise<EditSetActionState>;
  substituteExerciseAction?: (
    prevState: SubstituteExerciseActionState,
    formData: FormData,
  ) => Promise<SubstituteExerciseActionState>;
  substitutesByExerciseId?: Record<string, { exerciseNameEs: string }[]>;
  planSubstituteChoices?: { exerciseNameEs: string }[];
  smallerSideHint?: "left" | "right" | null;
  initialExerciseId?: string | null;
  reassignExerciseAction?: (
    prevState: ReassignExerciseActionState,
    formData: FormData,
  ) => Promise<ReassignExerciseActionState>;
  addSetToCompletedSessionAction?: (
    prevState: SaveSetActionState,
    formData: FormData,
  ) => Promise<SaveSetActionState>;
  recordExercisePainAction?: (
    prevState: RecordExercisePainActionState,
    formData: FormData,
  ) => Promise<RecordExercisePainActionState>;
  setLoadingModelAction?: (
    prevState: SetLoadingModelActionState,
    formData: FormData,
  ) => Promise<SetLoadingModelActionState>;
  setPlateBuildAction?: (
    prevState: SetPlateBuildActionState,
    formData: FormData,
  ) => Promise<SetPlateBuildActionState>;
  loadFlaggedPrescriptionIds?: string[];
}) {
  return (
    <SessionRunner
      session={session}
      template={template}
      exercises={exercises}
      recap={recap}
      saveSetAction={saveSetAction}
      reopenSessionAction={reopenSessionAction}
      updateTargetSetsAction={updateTargetSetsAction}
      setLoadingModelAction={setLoadingModelAction}
      setPlateBuildAction={setPlateBuildAction}
      updateSetAction={updateSetAction}
      deleteSetAction={deleteSetAction}
      substituteExerciseAction={substituteExerciseAction}
      substitutesByExerciseId={substitutesByExerciseId}
      planSubstituteChoices={planSubstituteChoices}
      smallerSideHint={smallerSideHint}
      initialExerciseId={initialExerciseId}
      reassignExerciseAction={reassignExerciseAction}
      addSetToCompletedSessionAction={addSetToCompletedSessionAction}
      recordExercisePainAction={recordExercisePainAction}
      loadFlaggedPrescriptionIds={loadFlaggedPrescriptionIds}
    />
  );
}

/**
 * Split from the element factory above so a test can re-render the SAME tree
 * with new props — which is what `revalidatePath` does after a server action,
 * and the only way to catch state that was seeded from a prop and then never
 * read again.
 */
/**
 * Opens one of the support panels at the foot of the runner.
 *
 * They live below "Terminar entrenamiento" now, collapsed, so that the form is
 * the first thing under the exercise name and stops drifting down the screen
 * as sets are logged. jsdom honours <details>, so anything inside one is
 * genuinely not visible until opened — which is the behaviour worth asserting
 * rather than working around.
 */
function openPanel(label: string | RegExp) {
  fireEvent.click(screen.getByText(label));
}

function renderRunner(props: Parameters<typeof runnerElement>[0]) {
  return render(runnerElement(props));
}

beforeEach(() => sessionStorage.clear());

describe("set draft recovery", () => {
  it("restores a non-default exercise, side, weight, reps, zero RIR and notes without submitting", () => {
    const exercises = [buildExercise(), buildExercise({ id: "b", exerciseNameEs: "Remo", isUnilateral: true })];
    const save = vi.fn(async (): Promise<SaveSetActionState> => ({ status: "idle" }));
    const first = renderRunner({ exercises, saveSetAction: save });
    fireEvent.click(screen.getByRole("button", { name: "Siguiente ejercicio" }));
    fireEvent.click(screen.getByLabelText("Derecha"));
    fireEvent.change(screen.getByLabelText("Peso (kg)"), { target: { value: "85.25" } });
    fireEvent.change(screen.getByLabelText("Reps"), { target: { value: "10" } });
    fireEvent.click(screen.getByRole("radio", { name: "0" }));
    fireEvent.change(screen.getByLabelText("Notas (opcional)"), { target: { value: "Pausa" } });
    first.unmount();
    const second = renderRunner({ exercises, saveSetAction: save });
    expect(screen.getByRole("heading", { name: "Remo" })).toBeVisible();
    expect(screen.getByLabelText("Derecha")).toBeChecked();
    expect(screen.getByLabelText("Peso (kg)")).toHaveValue(85.25);
    expect(screen.getByLabelText("Reps")).toHaveValue(10);
    expect(screen.getByRole("radio", { name: "0" })).toBeChecked();
    expect(screen.getByLabelText("Notas (opcional)")).toHaveValue("Pausa");
    expect(save).not.toHaveBeenCalled();
    second.unmount();
    renderRunner({ exercises, initialExerciseId: exercises[0].id });
    expect(screen.getByLabelText("Notas (opcional)")).toHaveValue("");
    fireEvent.click(screen.getByRole("button", { name: "Siguiente ejercicio" }));
    expect(screen.getByLabelText("Notas (opcional)")).toHaveValue("Pausa");
  });

  it("discards only the current exercise draft and clears session data on completion", () => {
    const exercises = [buildExercise(), buildExercise({ id: "b" })];
    const first = renderRunner({ exercises });
    fireEvent.change(screen.getByLabelText("Notas (opcional)"), { target: { value: "A" } });
    fireEvent.click(screen.getByRole("button", { name: "Siguiente ejercicio" }));
    fireEvent.change(screen.getByLabelText("Notas (opcional)"), { target: { value: "B" } });
    fireEvent.click(screen.getByRole("button", { name: "Descartar borrador" }));
    expect(screen.getByLabelText("Notas (opcional)")).toHaveValue("");
    fireEvent.click(screen.getByRole("button", { name: "Anterior" }));
    expect(screen.getByLabelText("Notas (opcional)")).toHaveValue("A");
    first.unmount();
    sessionStorage.setItem("reserva:rest:session-1", "remaining");
    render(<ClearCompletedSession sessionId="session-1" />);
    expect(sessionStorage.getItem("reserva:drafts:session-1")).toBeNull();
    expect(sessionStorage.getItem("reserva:rest:session-1")).toBeNull();
  });

  it("drops stale drafts when a saved set arrives before a reload", () => {
    const first = renderRunner({ exercises: [buildExercise()] });
    fireEvent.change(screen.getByLabelText("Notas (opcional)"), { target: { value: "Anterior" } });
    first.unmount();
    renderRunner({ exercises: [buildExercise({ loggedSets: [buildSet()] })] });
    expect(screen.getByLabelText("Notas (opcional)")).toHaveValue("");
    expect(sessionStorage.getItem("reserva:drafts:session-1")).not.toContain("Anterior");
  });

  it("preserves duration and unit alongside a running rest", () => {
    const exercise = buildExercise({ prescriptionType: "duration", durationSeconds: 30, loggedSets: [buildSet()] });
    sessionStorage.setItem("reserva:rest:session-1", JSON.stringify({
      exerciseId: exercise.id, setId: "set-1", deadline: Date.now() + 60000,
    }));
    const first = renderRunner({ exercises: [exercise] });
    fireEvent.change(screen.getByLabelText("Unidad"), { target: { value: "minutes" } });
    fireEvent.change(screen.getByLabelText("Duración real"), { target: { value: "1.5" } });
    first.unmount();
    renderRunner({ exercises: [exercise] });
    expect(screen.getByLabelText("Unidad")).toHaveValue("minutes");
    expect(screen.getByLabelText("Duración real")).toHaveValue(1.5);
    expect(screen.getByRole("timer")).toBeVisible();
  });

  it("keeps a failed submission, reuses its request ID and clears only after confirmation", async () => {
    const exercises = [buildExercise()];
    const ids: FormDataEntryValue[] = [];
    const save = vi.fn(async (_: SaveSetActionState, data: FormData): Promise<SaveSetActionState> => {
      ids.push(data.get("requestId")!);
      return ids.length === 1 ? { status: "error", message: "Intenta de nuevo" }
        : { status: "saved", exercisePrescriptionId: exercises[0].id, setNumber: 1 };
    });
    const first = renderRunner({ exercises, saveSetAction: save });
    fireEvent.change(screen.getByLabelText("Notas (opcional)"), { target: { value: "Pausa" } });
    const form = screen.getByRole("button", { name: "Guardar set 1" }).closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(await screen.findByText("Intenta de nuevo")).toBeVisible();
    expect(save).toHaveBeenCalledTimes(1);
    first.unmount();
    renderRunner({ exercises, saveSetAction: save });
    expect(screen.getByLabelText("Notas (opcional)")).toHaveValue("Pausa");
    fireEvent.submit(screen.getByRole("button", { name: "Guardar set 1" }).closest("form")!);
    await screen.findByRole("timer");
    expect(ids[0]).toBeTruthy();
    expect(ids[1]).toBe(ids[0]);
    expect(screen.getByLabelText("Notas (opcional)")).toHaveValue("");
    expect(sessionStorage.getItem("reserva:drafts:session-1")).not.toContain("Pausa");
  });
});

describe("exercise navigation", () => {
  const exercises = [
    buildExercise({ id: "a", exerciseNameEs: "Remo" }),
    buildExercise({ id: "b", exerciseNameEs: "Press", targetSets: 1, loggedSets: [buildSet()] }),
    buildExercise({ id: "c", exerciseNameEs: "Zancada", isUnilateral: true, painSensitive: true,
      loggedSets: [buildSet({ side: "left" })] }),
  ];

  const { showModal, close } = HTMLDialogElement.prototype;
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
      this.dispatchEvent(new Event("close"));
    };
  });

  afterEach(() => {
    Object.assign(HTMLDialogElement.prototype, { showModal, close });
  });

  function openList() {
    fireEvent.click(screen.getByRole("button", { name: /Ver lista de ejercicios/ }));
    return within(screen.getByRole("dialog", { name: "Ejercicios de hoy" }));
  }

  it("filters without renumbering, shows warnings and returns to a draft without saving", () => {
    const save = vi.fn(async (): Promise<SaveSetActionState> => ({ status: "idle" }));
    renderRunner({ exercises, saveSetAction: save });
    fireEvent.change(screen.getByLabelText("Reps"), { target: { value: "7" } });
    const list = openList();
    expect(list.getByRole("button", { name: /Remo.*Borrador/ })).toHaveAttribute("aria-current", "step");
    expect(list.getByRole("button", { name: /Press.*Completo/ })).toBeVisible();
    fireEvent.click(list.getByRole("button", { name: "Pendientes (2)" }));
    expect(list.queryByText("Press")).toBeNull();
    fireEvent.click(list.getByRole("button", { name: /3 Zancada.*Izq. 1.2 · Der. 0.2.*Vigilar dolor/ }));
    expect(screen.getByRole("heading", { name: "Zancada" })).toHaveFocus();
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(openList().getByRole("button", { name: /Remo.*Borrador/ }));
    expect(screen.getByLabelText("Reps")).toHaveValue(7);
    expect(save).not.toHaveBeenCalled();
  });

  it("can inspect or dismiss the list without canceling rest", () => {
    sessionStorage.setItem("reserva:rest:session-1", JSON.stringify({
      exerciseId: "b", setId: "set-1", deadline: Date.now() + 90000,
    }));
    renderRunner({ exercises });
    const list = openList();
    expect(list.getByText(/Cambiar de ejercicio termina/)).toBeVisible();
    fireEvent.click(list.getByRole("button", { name: "Cerrar lista" }));
    expect(screen.getByRole("timer")).toBeVisible();
    fireEvent.click(openList().getByRole("button", { name: /Remo/ }));
    expect(screen.queryByRole("timer")).toBeNull();
  });

  it("returns to skipped work after the last exercise and updates an explicit exercise link", () => {
    window.history.replaceState(null, "", "?ejercicio=b");
    try {
      renderRunner({ exercises: exercises.slice(0, 2), initialExerciseId: "b" });
      fireEvent.click(screen.getByRole("button", { name: /Pendiente · 1 Remo/ }));
      expect(screen.getByRole("heading", { name: "Remo" })).toHaveFocus();
      expect(window.location.search).toBe("?ejercicio=a");
    } finally {
      window.history.replaceState(null, "", window.location.pathname);
    }
  });

  it("shows an empty pending list without submitting a completed workout", () => {
    renderRunner({ exercises: [exercises[1]] });
    const list = openList();
    fireEvent.click(list.getByRole("button", { name: "Pendientes (0)" }));
    expect(list.getByText("Completaste todos los ejercicios.")).toBeVisible();
    expect(screen.getByRole("link", { name: "Terminar entrenamiento" })).toBeInTheDocument();
  });
});

describe("SessionRunner", () => {
  it("opens on the first exercise with incomplete sets, not the first exercise overall", () => {
    const exerciseA = buildExercise({
      id: "exercise-a",
      exerciseNameEs: "Prensa de piernas",
      targetSets: 2,
      loggedSets: [buildSet({ setNumber: 1 }), buildSet({ id: "set-2", setNumber: 2 })],
    });
    const exerciseB = buildExercise({
      id: "exercise-b",
      exerciseNameEs: "Extensión de piernas",
      targetSets: 3,
      loggedSets: [],
    });

    renderRunner({ exercises: [exerciseA, exerciseB] });

    expect(screen.getByText("Ejercicio 2 de 2")).toBeVisible();
    expect(screen.getByRole("heading", { name: "Extensión de piernas" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Guardar set 1" })).toBeVisible();
  });

  it("keeps the coaching cue one tap away, not in the way of logging a set", () => {
    const exercise = buildExercise({ notesEs: "Ajusta la carga usando tus pesos base y conserva técnica estricta." });

    renderRunner({ exercises: [exercise] });

    // The session's own notes moved to the foot with everything else that is
    // not the set in front of you — present, one tap away, out of the path
    // between the exercise name and the weight box.
    expect(screen.getByText(template.mobilityNotesEs)).not.toBeVisible();
    openPanel(/^Día /);
    expect(screen.getByText(template.mobilityNotesEs)).toBeVisible();

    // The exercise's cue is reference material — present, and behind the one
    // disclosure, so it does not sit between the exercise name and the form.
    const cue = screen.getByText("Ajusta la carga usando tus pesos base y conserva técnica estricta.");
    expect(cue.closest("details")).not.toHaveAttribute("open");

    fireEvent.click(screen.getByText("Detalles del ejercicio"));

    expect(cue).toBeVisible();
  });

  /**
   * One disclosure holding five subjects was the previous pass's mistake: it
   * cut the number of summary rows and left the same pile underneath, so
   * opening it dumped a cue, a substitution list, a plate editor, every set
   * from last session and a static rules paragraph into one block. Two
   * disclosures with one subject each is the correction.
   */
  it("splits reference material into two single-subject disclosures", () => {
    const exercise = buildExercise({
      notesEs: "Escápulas estables.",
      painSensitive: true,
      substitutionOptionsEs: ["Máquina equivalente"],
      previousPerformance: {
        sessionId: "session-previous",
        prescriptionType: "strength",
        targetRepMax: 12,
        targetSets: 1,
        isUnilateral: false,
        sets: [buildSet({ id: "prev-1", setNumber: 1 })],
      },
    });

    renderRunner({ exercises: [exercise] });

    const details = screen.getByText("Detalles del ejercicio").closest("details")!;
    for (const text of ["Escápulas estables.", "Cambiar ejercicio"]) {
      expect(details).toContainElement(screen.getByText(text));
    }
    // Last session is its own panel now, not a third subject inside this one.
    const history = screen.getByText("La vez pasada").closest("details")!;
    expect(history).toContainElement(screen.getByText(byNormalizedText(/80kg × 10 · RIR 2/)));
    expect(history).not.toBe(details);

    // The pain rules are no longer ambient reference on every exercise; they
    // belong to the moment someone is actually recording pain.
    expect(screen.queryByText(/Dolor articular >2 bloquea/)).toBeNull();

    // The pain flag is the one thing that never collapses: hiding it behind a
    // tap is the failure this product exists to avoid. It rides on the
    // prescription line, outside every disclosure.
    const flag = screen.getByText("Vigilar dolor");
    expect(flag).toBeVisible();
    expect(flag.closest("details")).toBeNull();
  });

  it("advances and returns between exercises with Anterior/Siguiente ejercicio", () => {
    const exerciseA = buildExercise({ id: "exercise-a", exerciseNameEs: "Prensa de piernas", targetSets: 3 });
    const exerciseB = buildExercise({ id: "exercise-b", exerciseNameEs: "Extensión de piernas", targetSets: 3 });

    renderRunner({ exercises: [exerciseA, exerciseB] });

    expect(screen.getByRole("heading", { name: "Prensa de piernas" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Anterior" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Siguiente ejercicio" }));

    expect(screen.getByRole("heading", { name: "Extensión de piernas" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Siguiente ejercicio" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Anterior" }));

    expect(screen.getByRole("heading", { name: "Prensa de piernas" })).toBeVisible();
  });

  // Changing exercise swaps the card inside one long document — no route
  // change — so nothing moves the viewport on its own. Reported live: after
  // "Siguiente ejercicio" you were left at the bottom, looking at the nav row
  // of an exercise whose name, targets and pain warning were all off-screen.
  describe("landing on the exercise after a change", () => {
    it("scrolls the exercise card into view and focuses its heading, both ways", () => {
      const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});
      const exerciseA = buildExercise({ id: "exercise-a", exerciseNameEs: "Prensa de piernas", targetSets: 3 });
      const exerciseB = buildExercise({ id: "exercise-b", exerciseNameEs: "Extensión de piernas", targetSets: 3 });

      renderRunner({ exercises: [exerciseA, exerciseB] });

      fireEvent.click(screen.getByRole("button", { name: "Siguiente ejercicio" }));

      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      // Focus, not just scroll: the change has to be announced, not only implied.
      expect(screen.getByRole("heading", { name: "Extensión de piernas" })).toHaveFocus();

      fireEvent.click(screen.getByRole("button", { name: "Anterior" }));

      expect(scrollIntoView).toHaveBeenCalledTimes(2);
      expect(screen.getByRole("heading", { name: "Prensa de piernas" })).toHaveFocus();

      scrollIntoView.mockRestore();
    });

    it("does not scroll on mount — the opening exercise is derived from data, not navigated to", () => {
      const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});

      renderRunner({ exercises: [buildExercise({ loggedSets: [] })] });

      expect(scrollIntoView).not.toHaveBeenCalled();
      scrollIntoView.mockRestore();
    });

    it("does not scroll when something else re-renders the card at the same index", () => {
      const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});
      const exercise = buildExercise({ id: "exercise-a", targetSets: 3, loggedSets: [] });

      renderRunner({ exercises: [exercise] });
      // Opening the swap panel is a real state change that leaves
      // exerciseIndex alone — the same shape as a save landing or the rest
      // timer ticking. The dependency array is the whole guard, so this is
      // the regression a looser one would introduce.
      fireEvent.click(screen.getByRole("button", { name: "Cambiar ejercicio" }));

      expect(scrollIntoView).not.toHaveBeenCalled();
      scrollIntoView.mockRestore();
    });
  });

  it("shows completed sets and replaces the logging form with a '+ set extra' affordance once the target is reached", () => {
    const exercise = buildExercise({
      targetSets: 1,
      loggedSets: [
        buildSet({
          setNumber: 1,
          actualWeightKg: "82.50",
          actualReps: 9,
          rir: 1,
          painScore: 2,
          notes: "Hombro un poco inestable en la última rep.",
        }),
      ],
    });

    renderRunner({ exercises: [exercise] });

    // Today's sets live at the foot now, so the form does not drift down the
    // screen as they accumulate.
    openPanel(/^Series de hoy/);

    // rir: 1 against the exercise's default targetRir of 2 is harder than
    // prescribed, so the row now shows the target alongside the actual.
    expect(screen.getByText(byNormalizedText(/82\.5kg × 9 · RIR 1 \(obj\. 2\) · dolor 2/))).toBeVisible();
    expect(screen.getByText("Hombro un poco inestable en la última rep.")).toBeVisible();
    expect(screen.getByText("Series objetivo completadas para este ejercicio.")).toBeVisible();
    expect(screen.queryByRole("button", { name: /Guardar set/ })).toBeNull();
    expect(screen.getByRole("button", { name: "+ Agregar un set extra" })).toBeVisible();
  });

  it("shows a side selector only for unilateral exercises", () => {
    const bilateral = buildExercise({ isUnilateral: false });
    const { unmount } = renderRunner({ exercises: [bilateral] });
    expect(screen.queryByRole("radio", { name: "Izquierda" })).toBeNull();
    unmount();

    const unilateral = buildExercise({ isUnilateral: true });
    renderRunner({ exercises: [unilateral] });
    expect(screen.getByRole("radio", { name: "Izquierda" })).toBeVisible();
    expect(screen.getByRole("radio", { name: "Derecha" })).toBeVisible();
  });

  it("defaults to Izquierda when there's no measurement-derived side hint", () => {
    const unilateral = buildExercise({ isUnilateral: true, loggedSets: [] });

    renderRunner({ exercises: [unilateral] });

    expect(screen.getByRole("radio", { name: "Izquierda" })).toBeChecked();
    expect(screen.queryByText(/Según tus mediciones/)).toBeNull();
  });

  it("defaults to whichever side is smaller per measurements, with a visible note, when the sides are tied", () => {
    const unilateral = buildExercise({ isUnilateral: true, loggedSets: [] });

    renderRunner({ exercises: [unilateral], smallerSideHint: "right" });

    expect(screen.getByRole("radio", { name: "Derecha" })).toBeChecked();
    expect(screen.getByText(/Según tus mediciones, tu lado derecho es más delgado/)).toBeVisible();
  });

  it("still lets whoever has fewer logged sets go next even with a measurement hint set — the hint only breaks ties", () => {
    const unilateral = buildExercise({
      isUnilateral: true,
      targetSets: 3,
      loggedSets: [buildSet({ id: "s1", setNumber: 1, side: "right" })],
    });

    renderRunner({ exercises: [unilateral], smallerSideHint: "right" });

    // Right already has 1 set logged and left has 0, so left goes next
    // regardless of the hint favoring right.
    expect(screen.getByRole("radio", { name: "Izquierda" })).toBeChecked();
    expect(screen.queryByText(/Según tus mediciones/)).toBeNull();
  });

  it("requires targetSets per side for a unilateral exercise, not a shared total", () => {
    const exercise = buildExercise({
      isUnilateral: true,
      targetSets: 2,
      loggedSets: [
        buildSet({ id: "s1", setNumber: 1, side: "left" }),
        buildSet({ id: "s2", setNumber: 2, side: "right" }),
        buildSet({ id: "s3", setNumber: 3, side: "left" }),
      ],
    });

    renderRunner({ exercises: [exercise] });

    // 3 total sets logged (>= targetSets of 2), but only 1 on the right side
    // — the exercise must not be marked complete, and the left radio (already
    // at its per-side target) must be disabled so the user can't over-log it.
    expect(screen.queryByText("Series objetivo completadas para este ejercicio.")).toBeNull();
    expect(screen.getByRole("button", { name: "Guardar set 4" })).toBeVisible();
    expect(screen.getByRole("radio", { name: "Izquierda" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "Derecha" })).not.toBeDisabled();
    expect(screen.getByRole("radio", { name: "Derecha" })).toBeChecked();
  });

  it("marks a unilateral exercise complete only once both sides reach targetSets", () => {
    const exercise = buildExercise({
      isUnilateral: true,
      targetSets: 2,
      loggedSets: [
        buildSet({ id: "s1", setNumber: 1, side: "left" }),
        buildSet({ id: "s2", setNumber: 2, side: "left" }),
        buildSet({ id: "s3", setNumber: 3, side: "right" }),
        buildSet({ id: "s4", setNumber: 4, side: "right" }),
      ],
    });

    renderRunner({ exercises: [exercise] });

    expect(screen.getByText("Series objetivo completadas para este ejercicio.")).toBeVisible();
    expect(screen.queryByRole("button", { name: /Guardar set/ })).toBeNull();
  });

  it("renders a read-only summary instead of logging forms once the session is completed", () => {
    const exercise = buildExercise({
      loggedSets: [buildSet()],
    });

    renderRunner({ exercises: [exercise], session: buildSession({ status: "completed" }) });

    expect(screen.getByText("Sesión completada")).toBeVisible();
    expect(screen.queryByRole("button", { name: /Guardar set/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Completar entrenamiento" })).toBeNull();
  });

  it("shows the session's RPE label and notes on the completed summary", () => {
    const exercise = buildExercise({ loggedSets: [buildSet()] });

    renderRunner({
      exercises: [exercise],
      session: buildSession({ status: "completed", sessionRpe: 8, notes: "Semana pesada, dormí poco." }),
    });

    expect(screen.getByText(/8 — Muy duro/)).toBeVisible();
    expect(screen.getByText("Semana pesada, dormí poco.")).toBeVisible();
  });

  it("shows no recap card when the page didn't compute one", () => {
    const exercise = buildExercise({ loggedSets: [buildSet()] });

    renderRunner({ exercises: [exercise], session: buildSession({ status: "completed" }) });

    expect(screen.queryByRole("region", { name: "Resumen de la sesión" })).toBeNull();
  });

  it("shows the recap's duration/sets/volume tiles and the honest improvement line", () => {
    const exercise = buildExercise({ loggedSets: [buildSet()] });
    const recap = buildRecap({ durationMinutes: 54, completedSetCount: 18, totalVolumeLoadKg: 4120, comparableCount: 6, improvedCount: 3 });

    renderRunner({ exercises: [exercise], session: buildSession({ status: "completed" }), recap });

    const card = screen.getByRole("region", { name: "Resumen de la sesión" });
    expect(within(card).getByText("54 min")).toBeVisible();
    expect(within(card).getByText("18")).toBeVisible();
    expect(within(card).getByText("4120kg")).toBeVisible();
    expect(within(card).getByText("Mejoraste en 3 de 6 ejercicios")).toBeVisible();
  });

  it("uses the singular form for exactly one comparable exercise", () => {
    const exercise = buildExercise({ loggedSets: [buildSet()] });
    const recap = buildRecap({ comparableCount: 1, improvedCount: 1 });

    renderRunner({ exercises: [exercise], session: buildSession({ status: "completed" }), recap });

    expect(screen.getByText("Mejoraste en un ejercicio")).toBeVisible();
  });

  it("omits the improvement line when no exercise had a previous instance to compare against", () => {
    const exercise = buildExercise({ loggedSets: [buildSet()] });

    renderRunner({ exercises: [exercise], session: buildSession({ status: "completed" }), recap: buildRecap() });

    expect(screen.queryByText(/Frente a la última vez/)).toBeNull();
  });

  it("shows before and after values and a direct path to progress", () => {
    renderRunner({
      exercises: [buildExercise({ loggedSets: [buildSet()] })],
      session: buildSession({ status: "completed" }),
      recap: buildRecap({ comparableCount: 1, improvedCount: 1, highlights: [
        { exerciseNameEs: "Prensa de piernas", previous: 8, current: 10, signal: "reps_at_load" },
      ] }),
    });
    const card = screen.getByRole("region", { name: "Resumen de la sesión" });
    expect(within(card).getByText("Reps promedio con carga similar").closest("li")).toHaveTextContent(/8 reps.*10 reps/);
    expect(screen.getByRole("link", { name: "Ver mi progreso" })).toHaveAttribute("href", "/progreso");
  });

  it("shows a dash for duration when the recap couldn't compute it", () => {
    const exercise = buildExercise({ loggedSets: [buildSet()] });

    renderRunner({
      exercises: [exercise],
      session: buildSession({ status: "completed" }),
      recap: buildRecap({ durationMinutes: null }),
    });

    const card = screen.getByRole("region", { name: "Resumen de la sesión" });
    expect(within(card).getByText("—")).toBeVisible();
  });

  it("shows no personal-record banner when the recap has none", () => {
    const exercise = buildExercise({ loggedSets: [buildSet()] });

    renderRunner({ exercises: [exercise], session: buildSession({ status: "completed" }), recap: buildRecap() });

    expect(screen.queryByText("Nuevo récord personal")).toBeNull();
  });

  it("shows a personal-record banner listing every record this session set", () => {
    const exercise = buildExercise({ loggedSets: [buildSet()] });
    const recap = buildRecap({
      personalRecords: [
        { exerciseNameEs: "Prensa de piernas", kind: "volume_load", valueKg: 880 },
        { exerciseNameEs: "Sentadilla", kind: "estimated_1rm", valueKg: 112.5 },
      ],
    });

    renderRunner({ exercises: [exercise], session: buildSession({ status: "completed" }), recap });

    expect(screen.getByText("2 récords personales")).toBeVisible();
    expect(screen.getByText("Prensa de piernas · volumen").closest("li")).toHaveTextContent("880kg");
    expect(screen.getByText("Sentadilla · 1RM estimado").closest("li")).toHaveTextContent("112.5kg");
  });

  it("shows previous performance and a suggestion, prefilling weight/reps from it, before the first set is logged", () => {
    const exercise = buildExercise({
      targetSets: 3,
      loggedSets: [],
      previousPerformance: {
        sessionId: "session-previous",
        prescriptionType: "strength",
        targetRepMax: 12,
        targetSets: 2,
        isUnilateral: false,
        sets: [
          buildSet({ id: "prev-1", setNumber: 1, actualWeightKg: "80.00", actualReps: 12, rir: 2, painScore: 0 }),
          buildSet({ id: "prev-2", setNumber: 2, actualWeightKg: "80.00", actualReps: 12, rir: 2, painScore: 0 }),
        ],
      },
    });

    renderRunner({ exercises: [exercise] });

    expect(screen.getByText("Sugerencia")).toBeVisible();
    // Was toHaveLength(3), with a comment explaining why each copy earned its
    // place. None of them did: the athlete reconciled the same 80 kg written
    // three ways before finding the one line telling them what to do next.
    // Now the history is the only rendering of the fact — one row per set of
    // last session, behind "Detalles del ejercicio" — and the form prefill
    // plus the suggestion carry what to do about it.
    expect(screen.getAllByText(byNormalizedText(/80kg × 12 · RIR 2 · dolor 0/))).toHaveLength(2);
    expect(screen.getByText(/Sube carga/)).toBeVisible();
    expect(screen.getByText(/84kg/)).toBeVisible();

    expect(screen.getByLabelText("Peso (kg)")).toHaveValue(84);
    expect(screen.getByLabelText("Reps")).toHaveValue(12);

    expect(screen.getByRole("link", { name: "¿Por qué esta sugerencia?" })).toHaveAttribute(
      "href",
      "/guia?open=matematica",
    );
  });

  it("flags a logged set's RIR against target — amber only when it came in harder than prescribed", () => {
    const exercise = buildExercise({
      targetSets: 3,
      targetRir: 2,
      loggedSets: [
        buildSet({ id: "s1", setNumber: 1, actualReps: 6, rir: 1 }), // harder than target
        buildSet({ id: "s2", setNumber: 2, actualReps: 7, rir: 3 }), // easier than target
        buildSet({ id: "s3", setNumber: 3, actualReps: 8, rir: 2 }), // on target
      ],
    });

    renderRunner({ exercises: [exercise] });

    expect(screen.getByText("1 (obj. 2)")).toHaveClass("text-amber-200");
    expect(screen.getByText("3 (obj. 2)")).not.toHaveClass("text-amber-200");
    expect(screen.getByText("2")).not.toHaveClass("text-amber-200");
  });

  it("groups a unilateral exercise's logged sets by side with a running tally, numbered within each side", () => {
    const exercise = buildExercise({
      isUnilateral: true,
      targetSets: 3,
      loggedSets: [
        buildSet({ id: "s1", setNumber: 1, side: "left" }),
        buildSet({ id: "s2", setNumber: 2, side: "right" }),
        buildSet({ id: "s3", setNumber: 3, side: "left" }),
      ],
    });

    renderRunner({ exercises: [exercise] });

    // Today's sets live at the foot now, so the form does not drift down the
    // screen as they accumulate.
    openPanel(/^Series de hoy/);

    expect(screen.getByText("Izquierda · 2/3")).toBeVisible();
    expect(screen.getByText("Derecha · 1/3")).toBeVisible();

    // Numbered by position within its own side (1, 2), not the shared/global
    // setNumber (1, 3) — a flat "Set 1, Set 3" in one column would read as a
    // skipped set even though nothing is missing.
    expect(screen.getByText(/^Set 1 · Izq$/)).toBeVisible();
    expect(screen.getByText(/^Set 2 · Izq$/)).toBeVisible();
    expect(screen.getByText(/^Set 1 · Der$/)).toBeVisible();
    expect(screen.queryByText(/Set 3 · Izq/)).toBeNull();
  });

  it("keeps last session's history collapsed by default, present in the DOM either way", () => {
    const exercise = buildExercise({
      targetSets: 2,
      loggedSets: [],
      previousPerformance: {
        sessionId: "session-previous",
        prescriptionType: "strength",
        targetRepMax: 12,
        targetSets: 2,
        isUnilateral: false,
        sets: [
          buildSet({ id: "prev-1", setNumber: 1, actualWeightKg: "80.00", actualReps: 12, rir: 2 }),
          buildSet({ id: "prev-2", setNumber: 2, actualWeightKg: "82.50", actualReps: 10, rir: 1 }),
        ],
      },
    });

    renderRunner({ exercises: [exercise] });

    const summary = screen.getByText("La vez pasada");
    expect(summary).toBeVisible();
    expect(summary.closest("details")).not.toHaveAttribute("open");
    // Native <details> keeps its content in the DOM while closed — the second
    // prior set is findable without opening anything, proving nothing from the
    // fully-loaded history is being silently dropped.
    expect(screen.getByText(byNormalizedText(/82\.5kg × 10/))).toBeInTheDocument();

    fireEvent.click(summary);

    expect(summary.closest("details")).toHaveAttribute("open");
    expect(screen.getByText(byNormalizedText(/82\.5kg × 10/))).toBeVisible();
  });

  it("resets the reference disclosure to closed when moving to another exercise", () => {
    const previousPerformance = {
      sessionId: "session-previous",
      prescriptionType: "strength" as const,
      targetRepMax: 12,
      targetSets: 1,
      isUnilateral: false,
      sets: [buildSet({ id: "prev-1", setNumber: 1 })],
    };
    const exerciseA = buildExercise({
      id: "exercise-a",
      exerciseNameEs: "Prensa de piernas",
      targetSets: 1,
      loggedSets: [],
      previousPerformance,
    });
    const exerciseB = buildExercise({
      id: "exercise-b",
      exerciseNameEs: "Extensión de piernas",
      targetSets: 1,
      loggedSets: [],
      previousPerformance,
    });

    renderRunner({ exercises: [exerciseA, exerciseB] });

    const summaryOnA = screen.getByText("Detalles del ejercicio");
    fireEvent.click(summaryOnA);
    expect(summaryOnA.closest("details")).toHaveAttribute("open");

    fireEvent.click(screen.getByRole("button", { name: "Siguiente ejercicio" }));

    const summaryOnB = screen.getByText("Detalles del ejercicio");
    expect(summaryOnB.closest("details")).not.toHaveAttribute("open");
  });

  it("shows a risk-flag badge when the previous set's notes flag technique or discomfort", () => {
    const exercise = buildExercise({
      targetSets: 2,
      loggedSets: [],
      previousPerformance: {
        sessionId: "session-previous",
        prescriptionType: "strength",
        targetRepMax: 12,
        targetSets: 2,
        isUnilateral: false,
        sets: [
          buildSet({
            id: "prev-1",
            setNumber: 1,
            actualWeightKg: "80.00",
            actualReps: 12,
            rir: 2,
            painScore: 0,
    painLocation: null,
            notes: "Hombro inestable en la última rep.",
          }),
          buildSet({ id: "prev-2", setNumber: 2, actualWeightKg: "80.00", actualReps: 12, rir: 2, painScore: 0 }),
        ],
      },
    });

    renderRunner({ exercises: [exercise] });

    expect(screen.getByText(/Mantén la carga/)).toBeVisible();
    expect(screen.getByText("Técnica")).toBeVisible();
  });

  describe("the weekly load guardrail", () => {
    function exerciseThatEarnedAnIncrease() {
      return buildExercise({
        targetSets: 2,
        loggedSets: [],
        previousPerformance: {
          sessionId: "session-previous",
          prescriptionType: "strength",
          targetRepMax: 12,
          targetSets: 2,
          isUnilateral: false,
          sets: [
            buildSet({ id: "prev-1", setNumber: 1, actualWeightKg: "80.00", actualReps: 12, rir: 2 }),
            buildSet({ id: "prev-2", setNumber: 2, actualWeightKg: "80.00", actualReps: 12, rir: 3 }),
          ],
        },
      });
    }

    it("suggests an increase when the muscle group is not flagged", () => {
      renderRunner({ exercises: [exerciseThatEarnedAnIncrease()] });

      expect(screen.getByText(/Sube carga|Añade una repetición/)).toBeVisible();
      expect(screen.queryByText("Carga semanal")).not.toBeInTheDocument();
    });

    it("holds the load and says why when the muscle group is flagged", () => {
      const exercise = exerciseThatEarnedAnIncrease();

      renderRunner({
        exercises: [exercise],
        loadFlaggedPrescriptionIds: [exercise.id],
      });

      // The chip never collapses: it is a fatigue/pain/technique/load signal
      // and this card is the only place it appears. The REASON does collapse —
      // it argues the case for someone who wants to disagree with the app
      // later, which is not what anyone needs at the machine.
      expect(screen.getByText("Carga semanal")).toBeVisible();
      const reason = screen.getByText(/volumen semanal de ese grupo muscular/);
      expect(reason).not.toBeVisible();

      fireEvent.click(screen.getByText("Sugerencia"));
      expect(reason).toBeVisible();
    });

    it("only vetoes the flagged exercise, not every exercise in the session", () => {
      const flagged = exerciseThatEarnedAnIncrease();

      renderRunner({
        exercises: [flagged, buildExercise({ id: "exercise-b", orderIndex: 2, loggedSets: [] })],
        loadFlaggedPrescriptionIds: ["exercise-b"],
      });

      // Opens on the first exercise, which is NOT the flagged one.
      expect(screen.queryByText("Carga semanal")).not.toBeInTheDocument();
    });
  });

  it("suggests adding a rep instead of a weight jump for isolation exercises", () => {
    const exercise = buildExercise({
      targetSets: 3,
      loggedSets: [],
      loadMechanism: "machine",
      isCompound: false,
      previousPerformance: {
        sessionId: "session-previous",
        prescriptionType: "strength",
        targetRepMax: 15,
        targetSets: 1,
        isUnilateral: false,
        sets: [buildSet({ id: "prev-1", setNumber: 1, actualWeightKg: "20.00", actualReps: 15, rir: 2, painScore: 0 })],
      },
    });

    renderRunner({ exercises: [exercise] });

    expect(screen.getByText("Añade una repetición")).toBeVisible();
    expect(screen.queryByText(/→ 21kg/)).toBeNull();
    expect(screen.getByLabelText("Peso (kg)")).toHaveValue(20);
  });

  it("suggests a smaller +2.5% jump for barbell compound exercises", () => {
    const exercise = buildExercise({
      targetSets: 3,
      loggedSets: [],
      loadMechanism: "barbell",
      isCompound: true,
      previousPerformance: {
        sessionId: "session-previous",
        prescriptionType: "strength",
        targetRepMax: 10,
        targetSets: 1,
        isUnilateral: false,
        sets: [buildSet({ id: "prev-1", setNumber: 1, actualWeightKg: "80.00", actualReps: 10, rir: 2, painScore: 0 })],
      },
    });

    renderRunner({ exercises: [exercise] });

    expect(screen.getByText(/82kg/)).toBeVisible();
  });

  /**
   * The per-set "Última vez · Set 2" row is gone, and with it the machinery
   * that matched a previous set to the one you are about to log. It rendered
   * a number the form was already prefilled with and the history already
   * listed — the same fact three times, which is what made this card hard to
   * read. Every previous set is still one tap away, which is where you go to
   * see how it actually went rather than just what to lift.
   */
  it("keeps last session's sets reachable without repeating one of them on the card", () => {
    const exercise = buildExercise({
      targetSets: 3,
      loggedSets: [buildSet({ id: "today-1", setNumber: 1 })],
      previousPerformance: {
        sessionId: "session-previous",
        prescriptionType: "strength",
        targetRepMax: 12,
        targetSets: 2,
        isUnilateral: false,
        sets: [
          buildSet({ id: "prev-1", setNumber: 1, actualWeightKg: "80.00" }),
          buildSet({ id: "prev-2", setNumber: 2, actualWeightKg: "82.50" }),
        ],
      },
    });

    renderRunner({ exercises: [exercise] });

    expect(screen.queryByText(/Última vez/)).toBeNull();
    // The full logged-row shape, not a bare "82.5kg" — the suggestion says
    // "Mantén la carga → 82.5kg", which is the same number doing a genuinely
    // different job and must not be counted as a repetition of the history.
    expect(screen.getAllByText(byNormalizedText(/82\.5kg × 10 · RIR 2/))).toHaveLength(1);
    const previous = screen.getByText("La vez pasada").closest("details")!;
    expect(previous).toContainElement(screen.getByText(byNormalizedText(/82\.5kg × 10 · RIR 2/)));
    expect(previous).not.toHaveAttribute("open");
  });

  /**
   * The athlete asked to hide the card on "Mantén la carga". Narrowed to holds
   * carrying NO risk flag, because five of the six branches that produce a
   * hold carry one — pain over 2, a sharp rep drop, a flagged note, too few
   * sets, and the weekly-load guardrail holding back an increase that was
   * earned. Hiding those would leave the rule computing correctly with nobody
   * seeing it, which is the defect this repo shipped on 2026-08-31 and found
   * six days later.
   */
  it("hides a hold that has nothing to report, and keeps one that does", () => {
    // Reps short of the top of the range: a plain "keep training" hold.
    const quiet = buildExercise({
      targetSets: 2,
      targetRepMax: 12,
      loggedSets: [],
      previousPerformance: {
        sessionId: "session-previous",
        prescriptionType: "strength",
        targetRepMax: 12,
        targetSets: 2,
        isUnilateral: false,
        sets: [
          buildSet({ id: "p1", setNumber: 1, actualWeightKg: "80.00", actualReps: 8, rir: 2, painScore: 0 }),
          buildSet({ id: "p2", setNumber: 2, actualWeightKg: "80.00", actualReps: 8, rir: 2, painScore: 0 }),
        ],
      },
    });
    const { unmount } = renderRunner({ exercises: [quiet] });

    expect(screen.queryByText("Sugerencia")).toBeNull();
    // Nothing replaces it: the weight box already carries the same load, so a
    // sentence saying "keep the same weight" would restate a number that is
    // on screen twice already.
    expect(screen.getByLabelText("Peso (kg)")).toHaveValue(80);
    unmount();

    // Same hold, but joint pain was reported — the card must stay.
    const flagged = buildExercise({
      targetSets: 2,
      targetRepMax: 12,
      loggedSets: [],
      previousPerformance: {
        sessionId: "session-previous",
        prescriptionType: "strength",
        targetRepMax: 12,
        targetSets: 2,
        isUnilateral: false,
        sets: [
          buildSet({ id: "p1", setNumber: 1, actualWeightKg: "80.00", actualReps: 8, rir: 2, painScore: 0 }),
          buildSet({
            id: "p2",
            setNumber: 2,
            actualWeightKg: "80.00",
            actualReps: 8,
            rir: 2,
            painScore: 3,
            painLocation: "hombro",
          }),
        ],
      },
    });
    renderRunner({ exercises: [flagged] });

    expect(screen.getByText("Sugerencia")).toBeVisible();
    expect(screen.getByText("Dolor")).toBeVisible();
  });

  /**
   * Two answers to one question, on screen together since the feature
   * shipped: the badge shows suggestNextWeightKg (a flat percentage of the
   * last load, rounded to the nearest half kilo) while the line beneath shows
   * the nearest total the gym's discs can actually build. On the real hip
   * thrust that read "Sube carga → 66kg" above "Añade 1 × 5 lb por lado →
   * 67.5kg". The buildable number is the one you can act on.
   */
  it("shows one target weight, not two that disagree", () => {
    const GYM_INVENTORY = [
      { value: 45, unit: "lb" as const },
      { value: 5, unit: "lb" as const },
      { value: 2.5, unit: "lb" as const },
    ];
    const exercise = buildExercise({
      targetSets: 3,
      targetRepMax: 12,
      loadMechanism: "machine",
      isCompound: true,
      loggedSets: [],
      loadingModel: "plate_loaded",
      hasPlateInventory: true,
      loadAssist: buildLoadAssist({
        lastWeightKg: 122.47,
        loadMechanism: "machine",
        isCompound: true,
        loadingModel: "plate_loaded",
        inventory: GYM_INVENTORY,
      }),
      previousPerformance: {
        sessionId: "session-previous",
        prescriptionType: "strength",
        targetRepMax: 12,
        targetSets: 3,
        isUnilateral: false,
        sets: [
          buildSet({ id: "p1", setNumber: 1, actualWeightKg: "122.47", actualReps: 12, rir: 2, painScore: 0 }),
          buildSet({ id: "p2", setNumber: 2, actualWeightKg: "122.47", actualReps: 12, rir: 2, painScore: 0 }),
          buildSet({ id: "p3", setNumber: 3, actualWeightKg: "122.47", actualReps: 12, rir: 2, painScore: 0 }),
        ],
      },
    });

    renderRunner({ exercises: [exercise] });

    // The verdict keeps its words and drops its number; the instruction below
    // carries the only weight on the card.
    const badge = screen.getByText("Sube carga");
    expect(badge).toBeVisible();
    expect(badge).not.toHaveTextContent("→");
    expect(screen.getByText(/Añade/)).toBeVisible();

    // And the box agrees with it. Dropping the badge's arrow was only half the
    // fix: the prefill still fell through to suggestNextWeightKg, so the card
    // read "Añade ... → 129.27kg" above a box holding 128.5 — the same two
    // disagreeing answers, one field lower. No recorded build here, which is
    // the ordinary case rather than the edge one.
    expect(screen.getByLabelText("Peso (kg)")).toHaveValue(129.27);
  });

  /**
   * The reason the athletes gave, and it is better than the one the layout
   * had: they want to reach the form without scrolling. Today's sets used to
   * render ABOVE the inputs, so every set logged pushed the weight box further
   * down — the form drifted away from the thumb exactly as the session went on
   * and precision got harder.
   */
  it("keeps the form above every support panel, however many sets are logged", () => {
    const exercise = buildExercise({
      targetSets: 5,
      loggedSets: [
        buildSet({ id: "s1", setNumber: 1 }),
        buildSet({ id: "s2", setNumber: 2 }),
        buildSet({ id: "s3", setNumber: 3 }),
      ],
      previousPerformance: {
        sessionId: "session-previous",
        prescriptionType: "strength",
        targetRepMax: 12,
        targetSets: 3,
        isUnilateral: false,
        sets: [buildSet({ id: "p1", setNumber: 1 })],
      },
    });

    renderRunner({ exercises: [exercise] });

    const order = (node: Element) =>
      Array.prototype.indexOf.call(document.querySelectorAll("*"), node);

    const weightBox = screen.getByLabelText("Peso (kg)");
    const save = screen.getByRole("button", { name: /^Guardar set/ });
    const next = screen.getByRole("button", { name: "Siguiente ejercicio" });

    // Everything the athlete acts on comes before everything they might
    // consult — including the sets they have already logged.
    for (const panel of ["Series de hoy · 3 de 5", "La vez pasada", "Detalles del ejercicio"]) {
      expect(order(screen.getByText(panel))).toBeGreaterThan(order(next));
    }
    expect(order(weightBox)).toBeLessThan(order(save));
    expect(order(save)).toBeLessThan(order(next));

    // And they are genuinely out of the way until asked for.
    expect(screen.getByText("Series de hoy · 3 de 5").closest("details")).not.toHaveAttribute("open");
  });

  /**
   * The rest countdown used to render ABOVE the inputs, so saving a set pushed
   * the whole form and its button down ~92px at the exact moment the thumb was
   * still on the button. This screen has a documented history of controls
   * moving under a thumb and it was doing it to itself once per set.
   *
   * It now stands in the button's own slot, so the swap is a repaint rather
   * than a reflow. The cost, taken deliberately: there is no submit control
   * while resting, so the countdown IS the skip.
   */
  it("puts the rest countdown in the save button's slot, and lets a tap end it", () => {
    const exercise = buildExercise({ targetSets: 3, loggedSets: [] });
    renderRunner({
      exercises: [exercise],
      saveSetAction: async () => ({
        status: "saved" as const,
        exercisePrescriptionId: exercise.id,
        setNumber: 1,
      }),
    });

    const save = screen.getByRole("button", { name: "Guardar set 1" });
    const slot = save.parentElement!;
    // submit, not click: React 19 form actions do not run from a bare click on
    // the submit button in jsdom.
    fireEvent.submit(save.closest("form")!);

    return waitFor(() => {
      const rest = screen.getByRole("button", { name: /^Descanso, / });
      // Same parent, so nothing above it moved.
      expect(rest.parentElement?.parentElement).toBe(slot);
      expect(screen.queryByRole("button", { name: /^Guardar set/ })).toBeNull();

      // The countdown is the skip: one tap returns the primary action.
      fireEvent.click(rest);
      fireEvent(window, new Event("pageshow"));
      expect(screen.getByRole("button", { name: /^Guardar set/ })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^Descanso, / })).toBeNull();
    });
  });

  it("counts suspended time and save latency without waiting for timer callbacks", async () => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(1000);
    try {
      const exercise = buildExercise({ restSeconds: 90, loggedSets: [] });
      renderRunner({
        exercises: [exercise],
        saveSetAction: async () => {
          clock.mockReturnValue(6000);
          return { status: "saved", exercisePrescriptionId: exercise.id, setNumber: 1 };
        },
      });
      fireEvent.submit(screen.getByRole("button", { name: "Guardar set 1" }).closest("form")!);
      expect(await screen.findByText("Descanso 1:25 · Saltar")).toBeVisible();
      clock.mockReturnValue(71000);
      fireEvent(document, new Event("visibilitychange"));
      expect(screen.getByText("Descanso 0:20 · Saltar")).toBeVisible();
      clock.mockReturnValue(106000);
      fireEvent(window, new Event("pageshow"));
      fireEvent.focus(window);
      expect(screen.getByRole("button", { name: "Guardar set 1" })).toBeVisible();
    } finally {
      clock.mockRestore();
    }
  });

  it("restores adjusted rest for the same saved set and clears it on skip", async () => {
    const exercise = buildExercise({ restSeconds: 90, targetSets: 3, loggedSets: [buildSet()] });
    const first = renderRunner({
      exercises: [exercise],
      saveSetAction: async () => ({ status: "saved", exercisePrescriptionId: exercise.id, setNumber: 1, setId: "set-1" }),
    });
    fireEvent.submit(screen.getByRole("button", { name: "Guardar set 2" }).closest("form")!);
    fireEvent.click(await screen.findByRole("button", { name: "Añadir 15 segundos" }));
    first.unmount();
    const resumed = renderRunner({ exercises: [exercise] });
    expect(screen.getByText("Descanso 1:45 · Saltar")).toBeVisible();
    expect(screen.getByRole("timer")).toHaveTextContent("Descanso 1:45");
    fireEvent.click(screen.getByRole("button", { name: "Restar 15 segundos" }));
    expect(screen.getByRole("timer")).toHaveTextContent("Descanso 1:30");
    fireEvent.click(screen.getByText("Descanso 1:30 · Saltar"));
    expect(screen.queryByRole("timer")).toBeNull();
    resumed.unmount();
    renderRunner({ exercises: [exercise] });
    expect(screen.getByRole("button", { name: "Guardar set 2" })).toBeVisible();
  });

  it("returns to a finished exercise during rest and stops at zero without saving", () => {
    const exercise = buildExercise({ targetSets: 1, loggedSets: [buildSet()] });
    sessionStorage.setItem("reserva:rest:session-1", JSON.stringify({
      exerciseId: exercise.id, setId: "set-1", deadline: Date.now() + 10000,
    }));
    const save = vi.fn(async (): Promise<SaveSetActionState> => ({ status: "idle" }));
    renderRunner({
      exercises: [exercise, buildExercise({ id: "exercise-b", exerciseNameEs: "Remo" })],
      saveSetAction: save,
    });
    expect(screen.getByText("Series objetivo completadas para este ejercicio.")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Restar 15 segundos" }));
    expect(screen.queryByRole("button", { name: /^Descanso,/ })).toBeNull();
    expect(sessionStorage.getItem("reserva:rest:session-1")).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it("keeps logging available when session storage is blocked", () => {
    const read = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("Storage disabled");
    });
    try {
      renderRunner({ exercises: [buildExercise()] });
      expect(screen.getByRole("button", { name: "Guardar set 1" })).toBeVisible();
    } finally {
      read.mockRestore();
    }
  });

  it("discards a stored rest when a replacement set reuses its number", () => {
    const exercise = buildExercise({ loggedSets: [buildSet()] });
    sessionStorage.setItem("reserva:rest:session-1", JSON.stringify({
      exerciseId: exercise.id, setId: "deleted", deadline: Date.now() + 60000,
    }));
    renderRunner({ exercises: [exercise] });
    expect(sessionStorage.getItem("reserva:rest:session-1")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Descanso,/ })).toBeNull();
  });

  it("shows planned logs completed across exercises independently of the selected exercise", () => {
    renderRunner({
      exercises: [
        buildExercise({ targetSets: 2, loggedSets: [] }),
        buildExercise({ id: "b", targetSets: 1, isUnilateral: true, loggedSets: [buildSet({ side: "right" })] }),
      ],
      initialExerciseId: "b",
    });
    expect(screen.getByText("1/4 series del plan")).toBeVisible();
  });

  it("shows the saved side and next side on resume", () => {
    renderRunner({ exercises: [buildExercise({
      isUnilateral: true, targetSets: 3, loggedSets: [buildSet({ side: "left" })],
    })] });
    expect(screen.getByText(/Guardada izq/)).toHaveTextContent("Guardada izq. 1 · 80kg × 10 reps · RIR 2 → Der. 1/3");
  });

  it("does not show a suggestion card when there is no previous performance", () => {
    const exercise = buildExercise({ previousPerformance: null });

    renderRunner({ exercises: [exercise] });

    expect(screen.queryByText("Sugerencia")).toBeNull();
  });

  it("anchors the suggested next weight on the previous session's last *planned* set, not a bonus set logged after it", () => {
    const exercise = buildExercise({
      targetSets: 2,
      loggedSets: [],
      previousPerformance: {
        sessionId: "session-previous",
        prescriptionType: "strength",
        targetRepMax: 12,
        targetSets: 2,
        isUnilateral: false,
        sets: [
          buildSet({ id: "prev-1", setNumber: 1, actualWeightKg: "80.00", actualReps: 12, rir: 2, painScore: 0 }),
          buildSet({ id: "prev-2", setNumber: 2, actualWeightKg: "80.00", actualReps: 12, rir: 2, painScore: 0 }),
          // A much lighter bonus 3rd set — must not become the anchor for
          // this session's suggested weight.
          buildSet({ id: "prev-3", setNumber: 3, actualWeightKg: "40.00", actualReps: 12, rir: 4, painScore: 0 }),
        ],
      },
    });

    renderRunner({ exercises: [exercise] });

    expect(screen.getByLabelText("Peso (kg)")).toHaveValue(84);
  });

  it("logs a duration-type exercise in minutes and converts it to seconds for submission", () => {
    const exercise = buildExercise({
      prescriptionType: "duration",
      targetSets: 1,
      targetRepMin: null,
      targetRepMax: null,
      targetRir: null,
      durationSeconds: 300,
      loadMechanism: null,
      isCompound: null,
    });

    renderRunner({ exercises: [exercise] });

    expect(screen.queryByLabelText("Peso (kg)")).toBeNull();
    expect(screen.queryByText("Reps en reserva (RIR)")).toBeNull();

    // durationSeconds=300 reads as 5 minutes by default.
    expect(screen.getByLabelText("Unidad")).toHaveValue("minutes");
    expect(screen.getByLabelText("Duración real")).toHaveValue(5);

    fireEvent.change(screen.getByLabelText("Unidad"), { target: { value: "seconds" } });
    expect(screen.getByLabelText("Duración real")).toHaveValue(300);

    const hiddenInput = document.querySelector('input[name="actualDurationSeconds"]');
    expect(hiddenInput).toHaveValue("300");
  });

  describe("bonus sets past targetSets", () => {
    it("reopens the logging form for exactly one more set when '+ Agregar un set extra' is tapped, bilateral", () => {
      const exercise = buildExercise({ targetSets: 1, loggedSets: [buildSet({ setNumber: 1 })] });

      renderRunner({ exercises: [exercise] });

      expect(screen.getByText("Series objetivo completadas para este ejercicio.")).toBeVisible();

      fireEvent.click(screen.getByRole("button", { name: "+ Agregar un set extra" }));

      expect(screen.getByRole("button", { name: "Guardar set 2" })).toBeVisible();
      expect(screen.queryByText("Series objetivo completadas para este ejercicio.")).toBeNull();
    });

    it("doesn't disable either side's radio while logging a bonus set on a unilateral exercise", () => {
      const exercise = buildExercise({
        isUnilateral: true,
        targetSets: 1,
        loggedSets: [
          buildSet({ id: "l1", side: "left", setNumber: 1 }),
          buildSet({ id: "r1", side: "right", setNumber: 2 }),
        ],
      });

      renderRunner({ exercises: [exercise] });
      fireEvent.click(screen.getByRole("button", { name: "+ Agregar un set extra" }));

      expect(screen.getByRole("radio", { name: "Izquierda" })).not.toBeDisabled();
      expect(screen.getByRole("radio", { name: "Derecha" })).not.toBeDisabled();
    });

    it("cautions against a bonus set on the thinner side, per the measurement-derived hint, once bonus logging opens", () => {
      const exercise = buildExercise({
        isUnilateral: true,
        targetSets: 1,
        loggedSets: [
          buildSet({ id: "l1", side: "left", setNumber: 1 }),
          buildSet({ id: "r1", side: "right", setNumber: 2 }),
        ],
      });

      renderRunner({ exercises: [exercise], smallerSideHint: "right" });

      expect(screen.queryByText(/evita series extra ahí sin valoración profesional/)).toBeNull();

      fireEvent.click(screen.getByRole("button", { name: "+ Agregar un set extra" }));

      expect(screen.getByText(/Tu lado derecho es el más delgado según tus mediciones/)).toBeVisible();
      expect(screen.getByText(/evita series extra ahí sin valoración profesional/)).toBeVisible();
      // Defaults away from the thinner side once both sides are tied in
      // bonus territory, not toward it.
      expect(screen.getByRole("radio", { name: "Izquierda" })).toBeChecked();
    });

    it("shows no caution for a unilateral bonus set when there's no measurement hint", () => {
      const exercise = buildExercise({
        isUnilateral: true,
        targetSets: 1,
        loggedSets: [
          buildSet({ id: "l1", side: "left", setNumber: 1 }),
          buildSet({ id: "r1", side: "right", setNumber: 2 }),
        ],
      });

      renderRunner({ exercises: [exercise] });
      fireEvent.click(screen.getByRole("button", { name: "+ Agregar un set extra" }));

      expect(screen.queryByText(/evita series extra ahí sin valoración profesional/)).toBeNull();
    });
  });

  describe("changing the exercise", () => {
    function openPanel() {
      fireEvent.click(screen.getByRole("button", { name: "Cambiar ejercicio" }));
      const form = screen.getByRole("button", { name: "Cambiar" }).closest("form");
      if (!form) {
        throw new Error("Expected the substitution panel to be open.");
      }
      return form as HTMLFormElement;
    }

    /** The plan list sits in a collapsed <details>, so expand it first. */
    function expandPlanChoices(form: HTMLFormElement) {
      const details = form.querySelector("details");
      if (!details) {
        throw new Error("Expected a plan-choices accordion.");
      }
      details.open = true;
      return details;
    }

    it("submits the chosen replacement against the exercise being replaced", () => {
      const exercise = buildExercise({ id: "prensa", exerciseNameEs: "Prensa unilateral" });

      renderRunner({ exercises: [exercise] });
      const form = openPanel();
      fireEvent.change(within(form).getByPlaceholderText("Escribe la máquina o ejercicio"), {
        target: { value: "Hack squat" },
      });

      const data = new FormData(form);
      expect(data.get("originalPrescriptionId")).toBe("prensa");
      expect(data.get("exerciseNameEs")).toBe("Hack squat");
      // Defaults to the most common case rather than forcing a choice.
      expect(data.get("reason")).toBe("machine_busy");
    });

    it("records the reason, and flags the one that is a symptom rather than logistics", () => {
      renderRunner({ exercises: [buildExercise()] });
      const form = openPanel();

      expect(screen.queryByText(/no se sintió bien/)).toBeNull();

      fireEvent.click(within(form).getByRole("button", { name: "No me sentí bien" }));

      expect(new FormData(form).get("reason")).toBe("felt_wrong");
      // The original will end the session with no logged sets, so this is the
      // only record that anything was wrong.
      expect(screen.getByText(/no se sintió bien/)).toBeVisible();
      expect(screen.getByText(/el dolor manda antes que la carga/)).toBeVisible();
    });

    it("offers alternatives already used before, so a recurring bad machine is one tap", () => {
      const exercise = buildExercise({ id: "prensa", exerciseNameEs: "Prensa unilateral" });

      renderRunner({
        exercises: [exercise],
        substitutesByExerciseId: { prensa: [{ exerciseNameEs: "Hack squat" }] },
      });
      const form = openPanel();
      fireEvent.click(within(form).getByRole("button", { name: "Hack squat" }));

      expect(new FormData(form).get("exerciseNameEs")).toBe("Hack squat");
    });

    it("does not offer the exercise you're currently replacing as its own replacement", () => {
      const exercise = buildExercise({ exerciseNameEs: "Prensa unilateral" });

      renderRunner({
        exercises: [exercise],
        planSubstituteChoices: [{ exerciseNameEs: "Prensa unilateral" }, { exerciseNameEs: "Curl martillo" }],
      });
      const form = openPanel();
      expandPlanChoices(form);

      expect(within(form).getByRole("button", { name: "Curl martillo" })).toBeVisible();
      expect(within(form).queryByRole("button", { name: "Prensa unilateral" })).toBeNull();
    });

    it("marks the plan choice you picked as selected, and fills the name field with it", () => {
      renderRunner({
        exercises: [buildExercise({ exerciseNameEs: "Press inclinado en máquina" })],
        planSubstituteChoices: [{ exerciseNameEs: "Prensa bilateral" }, { exerciseNameEs: "Curl martillo" }],
      });
      const form = openPanel();
      expandPlanChoices(form);
      const choice = within(form).getByRole("button", { name: "Prensa bilateral" });

      fireEvent.click(choice);

      // The tap has to be visibly acknowledged: the old native <select> reset
      // itself to its placeholder on every pick, so it read as a no-op.
      expect(choice).toHaveAttribute("aria-pressed", "true");
      expect(within(form).getByLabelText("¿Qué vas a hacer en su lugar?")).toHaveValue("Prensa bilateral");
      expect(new FormData(form).get("exerciseNameEs")).toBe("Prensa bilateral");
    });

    it("deselects the plan choice once you type something that isn't in the plan", () => {
      renderRunner({
        exercises: [buildExercise()],
        planSubstituteChoices: [{ exerciseNameEs: "Prensa bilateral" }],
      });
      const form = openPanel();
      expandPlanChoices(form);
      const choice = within(form).getByRole("button", { name: "Prensa bilateral" });

      fireEvent.click(choice);
      fireEvent.change(within(form).getByLabelText("¿Qué vas a hacer en su lugar?"), {
        target: { value: "Hack squat" },
      });

      expect(choice).toHaveAttribute("aria-pressed", "false");
      expect(new FormData(form).get("exerciseNameEs")).toBe("Hack squat");
    });

    it("tells you the prescription carries over, so the swap doesn't change the day's work", () => {
      renderRunner({ exercises: [buildExercise({ exerciseNameEs: "Prensa unilateral" })] });
      openPanel();

      expect(screen.getByText(/Mantendrás las mismas series, reps, RIR y descanso de Prensa unilateral/)).toBeVisible();
    });

    it("is not offered once the exercise's target sets are already done", () => {
      const exercise = buildExercise({
        targetSets: 1,
        loggedSets: [buildSet()],
      });

      renderRunner({ exercises: [exercise] });

      expect(screen.queryByRole("button", { name: "Cambiar ejercicio" })).toBeNull();
    });
  });

  describe("correcting a logged set", () => {
    /** The open correction form — the one owning the "Guardar cambios" button. */
    function openEditor(): HTMLFormElement {
      const form = screen.getByRole("button", { name: "Guardar cambios" }).closest("form");
      if (!form) {
        throw new Error("Expected the set editor to be open.");
      }
      return form as HTMLFormElement;
    }

    it("opens an editor prefilled with what was actually logged, not the plan's targets", () => {
      const exercise = buildExercise({
        targetRir: 2,
        loggedSets: [buildSet({ actualWeightKg: "62.50", actualReps: 9, rir: 0, painScore: 4 })],
      });

      renderRunner({ exercises: [exercise] });
      fireEvent.click(screen.getByRole("button", { name: "Editar" }));

      // Scoped to the editor: the normal logging form is on screen too, with
      // its own identically-labelled fields defaulted from the prescription.
      const editor = within(openEditor());

      expect(editor.getByLabelText("Peso (kg)")).toHaveValue(62.5);
      expect(editor.getByLabelText("Reps")).toHaveValue(9);
      expect(editor.getByLabelText("Dolor (0-10, opcional)")).toHaveValue(4);
      // The set's real RIR of 0 must win over the prescription's target of 2 —
      // and 0 is falsy, so this also guards the `?? targetRir` choice.
      expect(editor.getByRole("radio", { name: toDisplayRir(0) })).toBeChecked();
      expect(editor.getByRole("radio", { name: toDisplayRir(2) })).not.toBeChecked();
    });

    it("submits the correction with the set's id, so the server updates in place", () => {
      const exercise = buildExercise({ loggedSets: [buildSet({ id: "set-to-fix" })] });

      renderRunner({ exercises: [exercise] });
      fireEvent.click(screen.getByRole("button", { name: "Editar" }));

      const form = screen.getByRole("button", { name: "Guardar cambios" }).closest("form");
      expect(form).not.toBeNull();
      expect(new FormData(form!).get("setLogId")).toBe("set-to-fix");
    });

    it("requires a confirmation step before deleting, and points at the wrong-exercise fix", () => {
      const exercise = buildExercise({ loggedSets: [buildSet()] });

      renderRunner({ exercises: [exercise] });

    // Today's sets live at the foot now, so the form does not drift down the
    // screen as they accumulate.
    openPanel(/^Series de hoy/);
      fireEvent.click(screen.getByRole("button", { name: "Editar" }));

      expect(screen.queryByRole("button", { name: "Sí, borrar" })).toBeNull();

      fireEvent.click(screen.getByRole("button", { name: "Borrar este set" }));

      expect(screen.getByRole("button", { name: "Sí, borrar" })).toBeVisible();
      expect(screen.getByText(/vuelve a registrarlo en el correcto/)).toBeVisible();
    });

    it("marks a corrected set as edited, and leaves an untouched one unmarked", () => {
      const exercise = buildExercise({
        loggedSets: [
          buildSet({ id: "untouched", setNumber: 1 }),
          buildSet({ id: "corrected", setNumber: 2, updatedAt: new Date("2026-08-09T10:00:00Z") }),
        ],
      });

      renderRunner({ exercises: [exercise] });

      expect(screen.getAllByText(/editado/)).toHaveLength(1);
    });

    it("lets a set be corrected from the completed-session summary too", () => {
      const exercise = buildExercise({ loggedSets: [buildSet()] });

      renderRunner({ exercises: [exercise], session: buildSession({ status: "completed" }) });
      fireEvent.click(screen.getByRole("button", { name: "Editar" }));

      expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeVisible();
    });

    it("does not offer to edit the previous session's reference set", () => {
      const exercise = buildExercise({
        loggedSets: [],
        previousPerformance: {
          sessionId: "previous-session",
          prescriptionType: "strength",
          targetRepMax: 12,
          targetSets: 3,
          isUnilateral: false,
          sets: [buildSet({ id: "previous-set" })],
        },
      });

      renderRunner({ exercises: [exercise] });

      expect(screen.queryByRole("button", { name: "Editar" })).toBeNull();
    });
  });
});

describe("SessionRunner — returning from /finalizar", () => {
  // The 2026-08-18 log flagged this as the trap if the finish screen were ever
  // built: "Cancelar" navigates away and back, which REMOUNTS SessionRunner and
  // reseeds exerciseIndex to first-incomplete — silently dropping you on
  // exercise 2 after you deliberately left from exercise 5. `?ejercicio=`
  // carries the id; these pin that it is honoured.
  function twoExercises() {
    return [
      buildExercise({
        id: "exercise-a",
        exerciseNameEs: "Prensa de piernas",
        targetSets: 2,
        loggedSets: [],
      }),
      buildExercise({
        id: "exercise-b",
        exerciseNameEs: "Extensión de cuádriceps",
        targetSets: 2,
        loggedSets: [],
      }),
    ];
  }

  it("opens on the exercise named by initialExerciseId, overriding first-incomplete", () => {
    renderRunner({ exercises: twoExercises(), initialExerciseId: "exercise-b" });

    // Both are incomplete, so the heuristic alone would have opened on A.
    expect(screen.getByRole("heading", { name: "Extensión de cuádriceps" })).toBeVisible();
  });

  it("falls back to first-incomplete when the id is unknown", () => {
    // The value arrives from a URL and can outlive a plan edit, so a stale id
    // must degrade rather than error or render an empty screen.
    renderRunner({ exercises: twoExercises(), initialExerciseId: "exercise-deleted" });

    expect(screen.getByRole("heading", { name: "Prensa de piernas" })).toBeVisible();
  });

  it("still uses first-incomplete when no id is given", () => {
    renderRunner({ exercises: twoExercises(), initialExerciseId: null });

    expect(screen.getByRole("heading", { name: "Prensa de piernas" })).toBeVisible();
  });

  it("carries the exercise you are on to /finalizar, so cancelling returns you to it", () => {
    renderRunner({ exercises: twoExercises(), initialExerciseId: "exercise-b" });

    expect(screen.getByRole("link", { name: "Terminar entrenamiento" })).toHaveAttribute(
      "href",
      "/entrenar/session-1/finalizar?volver=exercise-b",
    );
  });

  it("offers finishing as a link, never a submit — a mis-tap can only navigate", () => {
    // The whole safety argument for this screen. Three separate unmounts used
    // to slide an irreversible submit under a habituated thumb; a link makes
    // that harmless, so this must not quietly become a button again.
    renderRunner({ exercises: twoExercises() });

    const finish = screen.getByRole("link", { name: "Terminar entrenamiento" });
    expect(finish.tagName).toBe("A");
    expect(screen.queryByRole("button", { name: "Terminar entrenamiento" })).toBeNull();
  });
});

describe("SessionRunner — reassigning a logged exercise (completed session)", () => {
  function completedWithTwo() {
    return {
      session: buildSession({ status: "completed" as const }),
      exercises: [
        buildExercise({
          id: "presc-a",
          exerciseNameEs: "Curl martillo",
          targetSets: 3,
          loggedSets: [buildSet({ id: "set-1", setNumber: 1 })],
        }),
        buildExercise({
          id: "presc-b",
          exerciseNameEs: "Fondos en máquina",
          targetSets: 3,
          loggedSets: [],
        }),
      ],
    };
  }

  it("offers the correction only on exercises that actually have sets", () => {
    const { session, exercises } = completedWithTwo();
    renderRunner({ session, exercises });

    // One trigger, for Curl martillo. Fondos has nothing to move.
    expect(screen.getAllByRole("button", { name: "¿Registraste esto en el ejercicio equivocado?" })).toHaveLength(1);
  });

  it("stays collapsed until asked — reading a finished session is the common case", () => {
    const { session, exercises } = completedWithTwo();
    renderRunner({ session, exercises });

    expect(screen.queryByRole("button", { name: "Mover series" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "¿Registraste esto en el ejercicio equivocado?" }));

    expect(screen.getByRole("button", { name: "Mover series" })).toBeVisible();
  });

  it("lists a valid target and carries the source prescription id", () => {
    const { session, exercises } = completedWithTwo();
    renderRunner({ session, exercises });
    fireEvent.click(screen.getByRole("button", { name: "¿Registraste esto en el ejercicio equivocado?" }));

    expect(within(screen.getByRole("combobox", { name: "Mover a" })).getByRole("option", { name: "Fondos en máquina" })).toBeInTheDocument();
    expect(document.querySelector('input[name="sourcePrescriptionId"]')).toHaveValue("presc-a");
  });

  it("offers an exercise that already has sets as a swap, not a refusal", () => {
    // The real production case: the entries under one exercise belong to
    // another, and vice versa. Refusing this made the feature useless.
    const session = buildSession({ status: "completed" as const });
    const exercises = [
      buildExercise({
        id: "presc-a",
        exerciseNameEs: "Biceps en polea",
        targetSets: 3,
        loggedSets: [buildSet({ id: "set-1", setNumber: 1 })],
      }),
      buildExercise({
        id: "presc-b",
        exerciseNameEs: "Curl martillo con mancuernas",
        targetSets: 3,
        loggedSets: [buildSet({ id: "set-2", setNumber: 1 })],
      }),
    ];
    renderRunner({ session, exercises });
    fireEvent.click(screen.getAllByRole("button", { name: "¿Registraste esto en el ejercicio equivocado?" })[0]!);

    expect(
      within(screen.getByRole("combobox", { name: "Mover a" })).getByRole("option", {
        name: /Curl martillo con mancuernas — intercambiar/,
      }),
    ).toBeInTheDocument();
    // And the swap is explained, so it is never a surprise.
    expect(screen.getByText(/se queda con las del otro/)).toBeVisible();
  });

  it("shows a refused target with its reason rather than hiding it", () => {
    // Someone hunting for the exercise they meant needs to see why it will not
    // take the sets, not wonder where it went.
    const session = buildSession({ status: "completed" as const });
    const exercises = [
      buildExercise({
        id: "presc-a",
        exerciseNameEs: "Curl martillo",
        targetSets: 3,
        loggedSets: [buildSet({ id: "set-1", setNumber: 1 })],
      }),
      buildExercise({
        id: "presc-b",
        exerciseNameEs: "Escalera (finalizador)",
        prescriptionType: "duration" as const,
        targetSets: 1,
        loggedSets: [],
      }),
    ];
    renderRunner({ session, exercises });
    fireEvent.click(screen.getByRole("button", { name: "¿Registraste esto en el ejercicio equivocado?" }));

    // Not offered as a choice…
    expect(screen.queryByRole("option", { name: "Escalera (finalizador)" })).toBeNull();
    // …but visible, with why.
    expect(screen.getByText(/se mide por tiempo/)).toBeVisible();
  });

  it("is absent on an active session — this is a correction, not a mid-workout control", () => {
    const { exercises } = completedWithTwo();
    renderRunner({ session: buildSession(), exercises });

    expect(screen.queryByRole("button", { name: "¿Registraste esto en el ejercicio equivocado?" })).toBeNull();
  });
});

describe("SessionRunner — adding a missing set to a completed session", () => {
  // A swap can legitimately leave an exercise with nothing logged (the athlete
  // hit this on "Fondos en máquina"), and she then knows exactly what she
  // lifted with nowhere to put it. The screen already allowed editing and
  // deleting sets here; adding was the missing third.
  function completedSession() {
    return {
      session: buildSession({ status: "completed" as const }),
      exercises: [
        buildExercise({
          id: "presc-a",
          exerciseNameEs: "Fondos en máquina",
          targetSets: 3,
          targetRepMax: 12,
          targetRir: 2,
          loggedSets: [],
        }),
      ],
    };
  }

  it("offers the control even on an exercise with no sets — that is the whole case", () => {
    const { session, exercises } = completedSession();
    renderRunner({ session, exercises });

    expect(screen.getByRole("button", { name: "+ Agregar una serie que falta" })).toBeVisible();
  });

  it("stays collapsed until asked", () => {
    const { session, exercises } = completedSession();
    renderRunner({ session, exercises });

    expect(screen.queryByRole("button", { name: "Guardar serie" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "+ Agregar una serie que falta" }));
    expect(screen.getByRole("button", { name: "Guardar serie" })).toBeVisible();
  });

  it("prefills from the plan's targets, since there is nothing logged to copy", () => {
    const { session, exercises } = completedSession();
    renderRunner({ session, exercises });
    fireEvent.click(screen.getByRole("button", { name: "+ Agregar una serie que falta" }));

    expect(screen.getByLabelText("Reps")).toHaveValue(12);
    expect(screen.getByLabelText("RIR")).toHaveValue("2");
  });

  it("says the set belongs to this session's date, not today's", () => {
    // /progreso buckets by session.completedAt, so this is true — and it is
    // the question an athlete will have before tapping save.
    const { session, exercises } = completedSession();
    renderRunner({ session, exercises });
    fireEvent.click(screen.getByRole("button", { name: "+ Agregar una serie que falta" }));

    expect(screen.getByText(/no en la de hoy/)).toBeVisible();
  });

  it("carries the session and exercise so the server writes it to the right place", () => {
    const { session, exercises } = completedSession();
    renderRunner({ session, exercises });
    fireEvent.click(screen.getByRole("button", { name: "+ Agregar una serie que falta" }));

    expect(document.querySelector('input[name="exercisePrescriptionId"]')).toHaveValue("presc-a");
    expect(document.querySelector('input[name="prescriptionType"]')).toHaveValue("strength");
  });

  it("asks for a duration instead of weight and reps on a timed exercise", () => {
    const session = buildSession({ status: "completed" as const });
    const exercises = [
      buildExercise({
        id: "presc-d",
        exerciseNameEs: "Escalera (finalizador)",
        prescriptionType: "duration" as const,
        durationSeconds: 540,
        targetSets: 1,
        loggedSets: [],
      }),
    ];
    renderRunner({ session, exercises });
    fireEvent.click(screen.getByRole("button", { name: "+ Agregar una serie que falta" }));

    expect(screen.getByLabelText("Duración (segundos)")).toHaveValue(540);
    expect(screen.queryByLabelText("Peso (kg)")).toBeNull();
  });

  it("is absent on an active session, which has its own logging form", () => {
    const { exercises } = completedSession();
    renderRunner({ session: buildSession(), exercises });

    expect(screen.queryByRole("button", { name: "+ Agregar una serie que falta" })).toBeNull();
  });
});

describe("SessionRunner — the completed-session add form uses its own action", () => {
  // Regression: it originally posted to saveSetAction, which requires
  // session.status === "active" and refused with "Esta sesión no está
  // disponible para registrar series." The active guard is deliberate — a
  // phone left open on a session completed elsewhere must not silently append
  // sets — so the fix was a mirrored action, not a relaxed guard.
  it("posts to addSetToCompletedSessionAction, never to saveSetAction", () => {
    const addSetToCompletedSessionAction = vi.fn(async (): Promise<SaveSetActionState> => ({ status: "idle" }));
    const saveSetAction = vi.fn(async (): Promise<SaveSetActionState> => ({ status: "idle" }));

    renderRunner({
      session: buildSession({ status: "completed" as const }),
      exercises: [
        buildExercise({ id: "presc-a", exerciseNameEs: "Fondos en máquina", targetSets: 3, loggedSets: [] }),
      ],
      saveSetAction,
      addSetToCompletedSessionAction,
    });

    fireEvent.click(screen.getByRole("button", { name: "+ Agregar una serie que falta" }));
    fireEvent.change(screen.getByLabelText("Peso (kg)"), { target: { value: "40" } });
    fireEvent.change(screen.getByLabelText("Reps"), { target: { value: "10" } });
    fireEvent.submit(screen.getByRole("button", { name: "Guardar serie" }).closest("form")!);

    expect(addSetToCompletedSessionAction).toHaveBeenCalled();
    expect(saveSetAction).not.toHaveBeenCalled();
  });


});

describe("SessionRunner — the once-per-exercise pain question", () => {
  it("does not ask for pain while logging a set", () => {
    renderRunner({ exercises: [buildExercise({ loggedSets: [] })] });

    // The field that produced 58 of 58 sets at pain 0 is gone. Its label is
    // asserted by absence so re-adding it has to be a deliberate act.
    expect(screen.queryByLabelText("Dolor (0-10)")).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Dolor \(0-10\)$/)).not.toBeInTheDocument();
  });

  it("asks once the exercise's target sets are done", () => {
    renderRunner({
      exercises: [
        buildExercise({
          targetSets: 2,
          loggedSets: [buildSet({ setNumber: 1 }), buildSet({ id: "set-2", setNumber: 2 })],
        }),
      ],
    });

    expect(screen.getByText("¿Algo te molestó en este ejercicio?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "No, todo bien" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sí, algo me molestó" })).toBeInTheDocument();
  });

  it("does not ask before the exercise is finished", () => {
    renderRunner({
      exercises: [buildExercise({ targetSets: 2, loggedSets: [buildSet({ setNumber: 1 })] })],
    });

    expect(screen.queryByText("¿Algo te molestó en este ejercicio?")).not.toBeInTheDocument();
  });

  it("only reveals the 0-10 scale after a 'si'", () => {
    renderRunner({
      exercises: [
        buildExercise({
          targetSets: 2,
          loggedSets: [buildSet({ setNumber: 1 }), buildSet({ id: "set-2", setNumber: 2 })],
        }),
      ],
    });

    expect(screen.queryByLabelText("¿Cuánto? (0-10)")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Sí, algo me molestó" }));

    expect(screen.getByLabelText("¿Cuánto? (0-10)")).toBeInTheDocument();
    // The accessible name of this label swallows its own option list and
    // helper copy, so match the question rather than the whole string.
    expect(screen.getByLabelText(/^¿Dónde\?/)).toBeInTheDocument();

    // The thresholds appear here and only here. They spent months as an
    // always-open block under "Siguiente ejercicio" and then inside a
    // reference disclosure — ambient on every exercise of every session,
    // identical text each time. The number about to be typed is the one these
    // rules act on, so this is the moment they mean anything.
    expect(screen.getByText(/Dolor articular >2 bloquea/)).toBeVisible();
  });

  it("keeps the pain rules out of the way until pain is actually being recorded", () => {
    renderRunner({
      exercises: [
        buildExercise({
          targetSets: 2,
          loggedSets: [buildSet({ setNumber: 1 }), buildSet({ id: "set-2", setNumber: 2 })],
        }),
      ],
    });

    // Asked, not yet escalated: nothing to explain.
    expect(screen.getByRole("button", { name: "Sí, algo me molestó" })).toBeInTheDocument();
    expect(screen.queryByText(/Dolor articular >2 bloquea/)).toBeNull();
  });

  it("reports an already-answered exercise instead of asking again", () => {
    renderRunner({
      exercises: [
        buildExercise({
          targetSets: 2,
          loggedSets: [
            buildSet({ setNumber: 1 }),
            buildSet({ id: "set-2", setNumber: 2, painScore: 0 }),
          ],
        }),
      ],
    });

    expect(screen.queryByText("¿Algo te molestó en este ejercicio?")).not.toBeInTheDocument();
    expect(screen.getByText("Sin molestias en este ejercicio.")).toBeInTheDocument();
  });

  it("escalates its wording when a recorded score crosses the guidance threshold", () => {
    renderRunner({
      exercises: [
        buildExercise({
          targetSets: 2,
          loggedSets: [
            buildSet({ setNumber: 1 }),
            buildSet({ id: "set-2", setNumber: 2, painScore: 8, painLocation: "hombro" }),
          ],
        }),
      ],
    });

    expect(screen.getByText(/consulta a un profesional/)).toBeInTheDocument();
  });
});

describe("SessionRunner — what to put on the bar", () => {
  const GYM = [
    { value: 45, unit: "lb" as const },
    { value: 35, unit: "lb" as const },
    { value: 25, unit: "lb" as const },
    { value: 10, unit: "lb" as const },
    { value: 5, unit: "lb" as const },
    { value: 2.5, unit: "lb" as const },
    { value: 25, unit: "kg" as const },
    { value: 20, unit: "kg" as const },
    { value: 15, unit: "kg" as const },
    { value: 10, unit: "kg" as const },
    { value: 5, unit: "kg" as const },
  ];

  /** Their real hip thrust: 3 x 45 lb per side, logged as 122.47 kg, earning
   *  an increase (target reps hit at RIR 2, no pain). */
  function hipThrust(overrides: Partial<ExerciseWithLoggedSets> = {}) {
    return buildExercise({
      exerciseNameEs: "Hip thrust",
      targetSets: 3,
      targetRepMax: 12,
      loadMechanism: "machine",
      isCompound: true,
      loggedSets: [],
      loadingModel: "plate_loaded",
      hasPlateInventory: true,
      loadAssist: buildLoadAssist({
        lastWeightKg: 122.47,
        loadMechanism: "machine",
        isCompound: true,
        loadingModel: "plate_loaded",
        inventory: GYM,
      }),
      previousPerformance: {
        sessionId: "session-previous",
        prescriptionType: "strength",
        targetRepMax: 12,
        targetSets: 3,
        isUnilateral: false,
        sets: [
          buildSet({ id: "p1", setNumber: 1, actualWeightKg: "122.47", actualReps: 12, rir: 2, painScore: 0 }),
          buildSet({ id: "p2", setNumber: 2, actualWeightKg: "122.47", actualReps: 12, rir: 2, painScore: 0 }),
          buildSet({ id: "p3", setNumber: 3, actualWeightKg: "122.47", actualReps: 12, rir: 2, painScore: 0 }),
        ],
      },
      ...overrides,
    });
  }

  it("tells the athlete what to ADD, not a weight to reverse-engineer", () => {
    renderRunner({ exercises: [hipThrust()] });

    expect(screen.getByText(/1 × 5 lb \+ 1 × 2.5 lb/)).toBeInTheDocument();
    // "por lado" appears in both the instruction and the recipe disclosure.
    expect(screen.getAllByText(/por lado/).length).toBeGreaterThan(0);
  });

  it("states the convention, which nothing else in the app does", () => {
    renderRunner({ exercises: [hipThrust()] });

    expect(screen.getByText("discos en total, sin contar la barra")).toBeInTheDocument();
  });

  it("answers the reverse-engineering question in a secondary disclosure", () => {
    renderRunner({ exercises: [hipThrust()] });

    // Collapsed by default — the instruction is the primary line; the full
    // recipe is only needed for an empty bar.
    expect(screen.getByText("Armar desde cero")).toBeInTheDocument();
    expect(screen.getByText(/3 × 45 lb/)).toBeInTheDocument();
  });

  /**
   * The preview bug, pinned in the rendered words rather than in the data.
   *
   * The first version printed the enumerator's recipe under "La vez pasada"
   * with its mass marked "reales" — two claims about history from arithmetic
   * that had never seen the bar. On this athlete's real numbers it produced
   * `1 × 20 kg + 1 × 25 lb` for a lift loaded entirely with 45 lb discs,
   * because the 25 kg plates are at the far end of the gym.
   */
  it("offers a computed build in the conditional, and claims no true mass for it", () => {
    renderRunner({ exercises: [hipThrust()] });

    expect(screen.getByText(/podrías armarlo así/i)).toBeInTheDocument();
    expect(screen.queryByText(/^La vez pasada:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/reales/)).not.toBeInTheDocument();
  });

  it("states a recorded build flatly, and only then claims a true mass", () => {
    const recorded = hipThrust({
      loadAssist: buildLoadAssist({
        lastWeightKg: 122,
        loadMechanism: "machine",
        isCompound: true,
        loadingModel: "plate_loaded",
        inventory: GYM,
        recordedBuild: [{ value: 45, unit: "lb", count: 3 }],
      }),
    });
    renderRunner({ exercises: [recorded] });

    expect(screen.getByText(/Así lo armas:/)).toBeInTheDocument();
    expect(screen.getByText(/122.5kg reales · 6 discos/)).toBeInTheDocument();
    // The guess is withdrawn once there is an answer.
    expect(screen.queryByText(/podrías armarlo así/i)).not.toBeInTheDocument();
  });

  /**
   * The plate build is durable configuration the athlete maintains across
   * months and checks against the bar in front of them. It gets its own row,
   * labelled with its own state, rather than riding on a summary about
   * coaching cues.
   */
  it("puts the recorded build on its own summary line, so no tap is needed to read it", () => {
    const recorded = hipThrust({
      loadAssist: buildLoadAssist({
        lastWeightKg: 122,
        loadMechanism: "machine",
        isCompound: true,
        loadingModel: "plate_loaded",
        inventory: GYM,
        recordedBuild: [{ value: 45, unit: "lb", count: 3 }],
      }),
    });
    renderRunner({ exercises: [recorded] });

    const summary = screen.getByText("Configuración de carga").closest("summary")!;
    expect(summary).toHaveTextContent("3 × 45 lb por lado");
    expect(summary).toHaveTextContent("122.5kg");
    expect(summary.closest("details")).not.toHaveAttribute("open");
    // Its own disclosure, not the one holding cues and substitutions.
    expect(summary.closest("details")).not.toContainElement(screen.getByText("Detalles del ejercicio"));
  });

  /**
   * Invariant 14 enforced by layout rather than convention: only a build the
   * athlete recorded may state a mass, so the unrecorded summary carries none.
   */
  it("names no weight on the summary until a build has been recorded", () => {
    renderRunner({ exercises: [hipThrust()] });

    const summary = screen.getByText("Configuración de carga").closest("summary")!;
    expect(summary).not.toHaveTextContent(/kg/);
    expect(summary).not.toHaveTextContent(/lb/);
  });

  it("offers a way to disagree with the computed build", () => {
    renderRunner({ exercises: [hipThrust()] });

    const disagree = screen.getByRole("button", { name: "Yo lo armo distinto" });
    fireEvent.click(disagree);

    // One tap target per denomination the gym stocks — and only those, so the
    // editor cannot express a disc that does not exist.
    expect(screen.getByRole("button", { name: "Añadir un disco de 45 lb" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Añadir un disco de 55 lb" })).not.toBeInTheDocument();
  });

  it("shows the mass and the disc count live as the athlete taps", () => {
    renderRunner({ exercises: [hipThrust()] });
    fireEvent.click(screen.getByRole("button", { name: "Yo lo armo distinto" }));

    // Re-queried each time on purpose: the first tap replaces the chip with a
    // stepper row, so the element genuinely changes identity. The accessible
    // name does not, which is the point of giving both the same label.
    const add45 = () => screen.getByRole("button", { name: "Añadir un disco de 45 lb" });
    fireEvent.click(add45());
    fireEvent.click(add45());
    fireEvent.click(add45());

    // Both numbers, deliberately: the disc count is what you can verify by
    // looking down at the bar, and 6 across both sides is the convention this
    // app records weights under.
    const summary = screen.getByRole("status");
    expect(summary).toHaveTextContent("3 × 45 lb");
    expect(summary).toHaveTextContent("122.5kg");
    expect(summary).toHaveTextContent("6 discos");
  });

  /**
   * Promoting a chip unmounts a button in one container and mounts a different
   * one in another, so React cannot reconcile it as a move. Without this,
   * focus falls to <body> and a keyboard or VoiceOver user loses their place
   * mid-edit — a regression on a screen that has no focus-loss issue today.
   */
  it("keeps focus on the disc it just promoted, so the next tap is the second plate", () => {
    renderRunner({ exercises: [hipThrust()] });
    fireEvent.click(screen.getByRole("button", { name: "Yo lo armo distinto" }));

    fireEvent.click(screen.getByRole("button", { name: "Añadir un disco de 45 lb" }));

    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Añadir un disco de 45 lb" }));
    expect(document.activeElement).not.toBe(document.body);
  });

  /**
   * The height complaint, pinned as a count. Eleven full steppers cost 572px —
   * most of the viewport — to ask about eight discs nobody touched.
   */
  it("starts as chips only, and grows a stepper for the disc you actually used", () => {
    renderRunner({ exercises: [hipThrust()] });
    fireEvent.click(screen.getByRole("button", { name: "Yo lo armo distinto" }));

    // Nothing on the bar yet, so nothing to decrement.
    expect(screen.queryAllByRole("button", { name: /^Quitar un disco/ })).toHaveLength(0);
    expect(screen.queryAllByRole("button", { name: /^Añadir un disco/ })).toHaveLength(GYM.length);

    fireEvent.click(screen.getByRole("button", { name: "Añadir un disco de 45 lb" }));

    // Exactly one denomination is in play, so exactly one stepper exists.
    expect(screen.queryAllByRole("button", { name: /^Quitar un disco/ })).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Quitar un disco de 45 lb" })).toBeInTheDocument();
  });

  /**
   * A row that returns to zero must not collapse back into a chip under the
   * thumb that just tapped it — this screen has a documented history of
   * controls shifting mid-interaction. It is still dropped on save.
   */
  it("keeps a stepper on screen after its count returns to zero", () => {
    renderRunner({ exercises: [hipThrust()] });
    fireEvent.click(screen.getByRole("button", { name: "Yo lo armo distinto" }));

    fireEvent.click(screen.getByRole("button", { name: "Añadir un disco de 45 lb" }));
    fireEvent.click(screen.getByRole("button", { name: "Quitar un disco de 45 lb" }));

    expect(screen.getByRole("button", { name: "Quitar un disco de 45 lb" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Sin discos");
  });

  /**
   * The ordering bug, and the reason the athlete had to scroll. The inventory
   * arrives kg-family-first, value-descending within each family, so 45 lb
   * (20.41 kg — the second-heaviest disc in this gym) rendered SIXTH, below
   * 5 kg. Comparing printed numbers across unit families is the trap.
   */
  it("orders the discs by real mass, not by the number printed on them", () => {
    renderRunner({ exercises: [hipThrust()] });
    fireEvent.click(screen.getByRole("button", { name: "Yo lo armo distinto" }));

    const order = screen
      .getAllByRole("button", { name: /^Añadir un disco/ })
      .map((node) => node.getAttribute("aria-label")!.replace("Añadir un disco de ", ""));

    expect(order.slice(0, 4)).toEqual(["25 kg", "45 lb", "20 kg", "35 lb"]);
    expect(order.at(-1)).toBe("2.5 lb");
  });

  it("seeds the editor from the build already recorded, so a correction is one tap", () => {
    const recorded = hipThrust({
      loadAssist: buildLoadAssist({
        lastWeightKg: 122,
        loadMechanism: "machine",
        isCompound: true,
        loadingModel: "plate_loaded",
        inventory: GYM,
        recordedBuild: [{ value: 45, unit: "lb", count: 3 }],
      }),
    });
    renderRunner({ exercises: [recorded] });

    fireEvent.click(screen.getByRole("button", { name: "Cambiar los discos" }));
    fireEvent.click(screen.getByRole("button", { name: "Añadir un disco de 2.5 lb" }));

    expect(screen.getByRole("status")).toHaveTextContent("3 × 45 lb + 1 × 2.5 lb");
  });

  /**
   * Invariant 13 at the UI edge. The bar held 122.47 and the athlete typed
   * 122; the box for the NEXT set gets the true number, and nothing rewrites
   * the row that already exists.
   */
  it("prefills the weight box from a recorded build, without touching history", () => {
    const recorded = hipThrust({
      loadAssist: buildLoadAssist({
        lastWeightKg: 122,
        loadMechanism: "machine",
        isCompound: true,
        loadingModel: "plate_loaded",
        inventory: GYM,
        recordedBuild: [{ value: 45, unit: "lb", count: 3 }],
      }),
    });
    renderRunner({ exercises: [recorded] });

    // Earned an increase, so the box carries where the step lands — computed
    // off 122.47, not off the hand-rounded 122.
    expect(screen.getByLabelText(/peso/i)).toHaveValue(129.27);
  });

  /**
   * Reported from a real session: the athlete saved a build and the weight box
   * kept the old number. `StrengthSetFields` seeds `useState` from its props,
   * so it reads them once; the enclosing form is keyed on the set number,
   * which does not change when a build is recorded.
   */
  it("moves the weight box when the recorded build changes the true weight", () => {
    const withoutBuild = hipThrust({
      loadAssist: buildLoadAssist({
        lastWeightKg: 122,
        loadMechanism: "machine",
        isCompound: true,
        loadingModel: "plate_loaded",
        inventory: GYM,
      }),
    });
    const { rerender } = renderRunner({ exercises: [withoutBuild] });
    // Where this gym's discs land stepping up from the 122 the athlete typed.
    expect(screen.getByLabelText(/peso/i)).toHaveValue(128.8);

    // What revalidatePath does after "Guardar discos": same session, same set
    // number, new loadAssist.
    rerender(
      runnerElement({
        exercises: [
          hipThrust({
            loadAssist: buildLoadAssist({
              lastWeightKg: 122,
              loadMechanism: "machine",
              isCompound: true,
              loadingModel: "plate_loaded",
              inventory: GYM,
              recordedBuild: [{ value: 45, unit: "lb", count: 3 }],
            }),
          }),
        ],
      }),
    );

    expect(screen.getByLabelText(/peso/i)).toHaveValue(129.27);
  });

  /**
   * The other half of that fix. Refreshing the weight by remounting the whole
   * field group also reset `reps` (state) and the RIR radios (defaultChecked),
   * so the athlete who typed their reps, picked a RIR and THEN recorded the
   * discs lost both without being told.
   */
  it("keeps typed reps and the chosen RIR when a recorded build moves the weight", () => {
    const withoutBuild = hipThrust({
      loadAssist: buildLoadAssist({
        lastWeightKg: 122,
        loadMechanism: "machine",
        isCompound: true,
        loadingModel: "plate_loaded",
        inventory: GYM,
      }),
    });
    const { rerender } = renderRunner({ exercises: [withoutBuild] });

    fireEvent.change(screen.getByLabelText(/reps/i), { target: { value: "9" } });
    fireEvent.click(screen.getByRole("radio", { name: /^1$/ }));

    // What revalidatePath does after "Guardar discos".
    rerender(
      runnerElement({
        exercises: [
          hipThrust({
            loadAssist: buildLoadAssist({
              lastWeightKg: 122,
              loadMechanism: "machine",
              isCompound: true,
              loadingModel: "plate_loaded",
              inventory: GYM,
              recordedBuild: [{ value: 45, unit: "lb", count: 3 }],
            }),
          }),
        ],
      }),
    );

    expect(screen.getByLabelText(/peso/i)).toHaveValue(129.27);
    expect(screen.getByLabelText(/reps/i)).toHaveValue(9);
    expect(screen.getByRole("radio", { name: /^1$/ })).toBeChecked();
  });

  /**
   * The field used one `step` for both the ± buttons and HTML validation, so
   * the browser refused anything off the half-kilo grid — "20.2" was bounced
   * with "the two nearest valid values are 20 and 20.5". Once a recorded build
   * began prefilling the true mass of the bar it also refused the app's own
   * prefill, since 3 × 45 lb is 122.47.
   */
  it("accepts a weight the server would store, not just multiples of the button step", () => {
    renderRunner({ exercises: [hipThrust()] });

    const weight = screen.getByLabelText(/peso/i) as HTMLInputElement;

    // numeric(6,2) and set-log-schema's toFixed(2) — the browser now accepts
    // exactly what the server stores.
    expect(weight.step).toBe("0.01");

    fireEvent.change(weight, { target: { value: "20.2" } });
    expect(weight.checkValidity()).toBe(true);
    expect(weight).toHaveValue(20.2);
  });

  it("still moves in half kilos when the buttons are used", () => {
    renderRunner({ exercises: [hipThrust()] });

    // The typed value is unconstrained; the buttons stay a half-kilo
    // convenience, which is what anyone loading a bar actually wants.
    expect(screen.getByRole("button", { name: "Sumar 0.5" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Restar 0.5" })).toBeInTheDocument();
  });

  /**
   * A *suggested build* is a guess and never reaches the box — but the step is
   * not a guess about history, it is the instruction printed directly above
   * the box ("Añade 1 x 5 lb + 1 x 2.5 lb por lado -> 129.27kg"). Leaving the
   * box on suggestNextWeightKg's percentage put 128.5 under an instruction
   * that lands on 129.27, which is the same two-disagreeing-answers defect
   * this screen removed from the badge one commit earlier. The athlete cannot
   * load 128.5 with these discs.
   */
  it("takes the step's own total, since that is the instruction on screen", () => {
    renderRunner({ exercises: [hipThrust()] });

    // The line rounds for display, the box carries what the server stores —
    // the same number, and no longer two different ones.
    expect(screen.getByText(/Añade/)).toHaveTextContent("129.3kg");
    expect(screen.getByLabelText(/peso/i)).toHaveValue(129.27);
  });

  it("says there is no appropriate jump rather than inventing one", () => {
    // A gym stocking only 25 lb discs: the smallest pair on a 40 kg load is
    // +57%, so there is no load change to make.
    const coarse = hipThrust({
      loadAssist: buildLoadAssist({
        lastWeightKg: 40,
        loadMechanism: "machine",
        isCompound: true,
        loadingModel: "plate_loaded",
        inventory: [{ value: 25, unit: "lb" }],
      }),
    });
    renderRunner({ exercises: [coarse] });

    expect(screen.getByText(/no hay un salto de carga apropiado/i)).toBeInTheDocument();
    // And with no step to follow, the box keeps suggestNextWeightKg's answer
    // for this exercise's own history: the override is scoped to an
    // instruction actually being on screen.
    expect(screen.getByLabelText(/peso/i)).toHaveValue(128.5);
  });

  /**
   * Reported by the athlete on the first exercise they ever logged with this
   * feature on: no way to record a build at all. The panel lived inside the
   * "última vez" card and buildLoadAssist refused to return anything without a
   * previous weight — so the one session where the app knows least and the
   * athlete knows most was the one session it asked nothing.
   */
  describe("a first session on an exercise", () => {
    function firstTime(overrides: Partial<ExerciseWithLoggedSets> = {}) {
      return hipThrust({
        previousPerformance: null,
        loadAssist: buildLoadAssist({
          lastWeightKg: null,
          loadMechanism: "machine",
          isCompound: true,
          loadingModel: "plate_loaded",
          inventory: GYM,
        }),
        ...overrides,
      });
    }

    it("still offers to record which discs went on the bar", () => {
      renderRunner({ exercises: [firstTime()] });

      expect(screen.getByRole("button", { name: "Yo lo armo distinto" })).toBeInTheDocument();
      expect(screen.getByText("discos en total, sin contar la barra")).toBeInTheDocument();
    });

    it("says it does not know yet rather than guessing from nothing", () => {
      renderRunner({ exercises: [firstTime()] });

      expect(screen.getByText(/Todavía no sé con qué discos armas/)).toBeInTheDocument();
      // No history means no "add this much" — that question is about history.
      expect(screen.queryByText(/^Añade /)).not.toBeInTheDocument();
    });

    it("fills the weight box from the recorded build, which is the whole point", () => {
      const recorded = firstTime({
        loadAssist: buildLoadAssist({
          lastWeightKg: null,
          loadMechanism: "machine",
          isCompound: true,
          loadingModel: "plate_loaded",
          inventory: GYM,
          recordedBuild: [{ value: 45, unit: "lb", count: 3 }],
        }),
      });
      renderRunner({ exercises: [recorded] });

      // They loaded the bar and tapped three 45s. No pound-to-kilo arithmetic
      // in anyone's head, on the one screen that previously offered nothing.
      expect(screen.getByLabelText(/peso/i)).toHaveValue(122.47);
    });

    it("can still be told whether the machine takes discs", () => {
      renderRunner({
        exercises: [firstTime({ loadingModel: null, loadAssist: null, hasPlateInventory: true })],
      });

      fireEvent.click(screen.getByRole("button", { name: "Discos" }));
      expect(screen.getByRole("button", { name: "Usar discos" })).toBeInTheDocument();
    });
  });

  it("renders nothing at all when the exercise is not plate-loaded", () => {
    // loadMechanism "machine" covers both a pin stack and a plate-loaded
    // machine, so this must stay silent rather than guess.
    renderRunner({ exercises: [hipThrust({ loadingModel: null, loadAssist: null })] });

    expect(screen.queryByText("Armar desde cero")).not.toBeInTheDocument();
    expect(screen.queryByText("discos en total, sin contar la barra")).not.toBeInTheDocument();
  });
});

it("prefills the matching pin, suggests reps and lets the athlete override the weight", () => {
  const exercise = buildExercise({
    loadingModel: "stack",
    stack: { increment: { value: 5, unit: "kg" }, addOn: null },
    previousPerformance: {
      sessionId: "previous", prescriptionType: "strength", targetRepMax: 10, targetSets: 1, isUnilateral: false,
      sets: [buildSet({ actualWeightKg: "50.00", actualReps: 10, rir: 2, painScore: 0 })],
    },
  });
  renderRunner({ exercises: [exercise] });
  const weight = screen.getByLabelText("Peso (kg)");
  expect(weight).toHaveValue(50);
  expect(screen.getByText("Añade una repetición")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Peso siguiente de la torre" }));
  expect(weight).toHaveValue(55);
  fireEvent.change(weight, { target: { value: "51" } });
  expect(screen.getByText(/Peso fuera de los saltos/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Peso anterior de la torre" }));
  expect(weight).toHaveValue(50);
});

it("keeps an unsaved stack open on returning to the same exercise", () => {
  const exercises = [buildExercise(), buildExercise({ id: "b", exerciseNameEs: "Remo" })];
  renderRunner({ exercises });
  const summary = screen.getByText("Configuración de carga").closest("summary")!;
  fireEvent.click(summary);
  fireEvent.click(screen.getByRole("button", { name: "Torre con pin" }));
  const step = screen.getByLabelText("Salto entre posiciones");
  fireEvent.change(step, { target: { value: "7" } });
  fireEvent.click(screen.getByRole("button", { name: "Siguiente ejercicio" }));
  expect(step).not.toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Torre con pin" }));
  const other = screen.getByRole("spinbutton", { name: "Salto entre posiciones" });
  expect(other).not.toBe(step);
  expect(other).toHaveValue(null);
  fireEvent.click(screen.getByRole("button", { name: "Anterior" }));
  expect(step).toBeVisible();
  expect(step).toHaveValue(7);
  expect(summary).toHaveTextContent("Sin guardar");
});

it("keeps stack configuration reachable after choosing plates on a machine", () => {
  renderRunner({ exercises: [buildExercise({ loadingModel: "plate_loaded" })] });
  fireEvent.click(screen.getByText("Configuración de carga"));
  fireEvent.click(screen.getByRole("button", { name: "Torre con pin" }));
  expect(screen.getByText("Guardar torre")).toBeVisible();
});

it("switches from pins to plates to manual and restores the saved pin settings", async () => {
  const stack = { increment: { value: 5, unit: "kg" as const }, addOn: { value: 2.5, unit: "kg" as const } };
  const machine = buildExercise({ hasPlateInventory: true, loadingModel: "stack", stack });
  const submitted: FormData[] = [];
  const save = async (_state: SetLoadingModelActionState, form: FormData): Promise<SetLoadingModelActionState> => {
    submitted.push(form);
    return { status: "saved" };
  };
  const props = (exercise: ExerciseWithLoggedSets) => ({ exercises: [exercise], setLoadingModelAction: save });
  const view = renderRunner(props(machine));
  const tap = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  fireEvent.click(screen.getByText("Configuración de carga"));
  tap("Discos");
  expect(submitted).toHaveLength(0);
  expect(screen.getByRole("button", { name: "Peso siguiente de la torre" })).toBeVisible();
  tap("Usar discos");
  await waitFor(() => expect(screen.getByRole("button", { name: "Torre con pin" })).toBeEnabled());
  expect(submitted[0]?.get("loadingModel")).toBe("plate_loaded");
  expect(submitted[0].has("incrementValue")).toBe(false);
  const inactive = { ...machine, stack: null, inactiveStack: stack };
  view.rerender(runnerElement(props({ ...inactive, loadingModel: "plate_loaded", loadAssist: buildLoadAssist({
    loadingModel: "plate_loaded", loadMechanism: "machine", isCompound: true, lastWeightKg: 50,
    inventory: [{ value: 5, unit: "kg" }],
  }) })));
  expect(screen.getByText("Armar desde cero")).toBeVisible();
  tap("Peso manual");
  tap("Usar peso manual");
  await waitFor(() => expect(screen.getByRole("button", { name: "Torre con pin" })).toBeEnabled());
  expect(submitted[1]?.get("loadingModel")).toBe("other");
  view.rerender(runnerElement(props({ ...inactive, loadingModel: "other" })));
  expect(screen.queryByText("Armar desde cero")).toBeNull();
  expect(screen.queryByRole("button", { name: "Peso siguiente de la torre" })).toBeNull();
  tap("Torre con pin");
  expect(screen.getByLabelText("Salto entre posiciones")).toHaveValue(5);
  expect(screen.getByLabelText("Pesa adicional (opcional)")).toHaveValue(2.5);
  tap("Guardar torre");
  await waitFor(() => expect(screen.getByRole("button", { name: "Torre con pin" })).toBeEnabled());
  expect(submitted[2]?.get("loadingModel")).toBe("stack");
  expect(submitted[2].get("addOnValue")).toBe("2.5");
});
