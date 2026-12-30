import { requireCurrentUser } from "@/lib/auth-server";
import { getActivePlanForProfile } from "@/plans/plan-repository";
import { getAthleteProfileForUser } from "@/profile/profile-repository";
import { buildEntrenarSessions } from "@/workouts/session-progress";
import { getWorkoutSessionsForProfile } from "@/workouts/workout-repository";

import { ClearCompletedSession } from "./[sessionId]/use-set-drafts";
import { startOrResumeSessionAction } from "./actions";
import { EntrenarPageContent } from "./entrenar-page-content";

type EntrenarPageProps = {
  searchParams?: Promise<{ completed?: string; session?: string }>;
};

export default async function EntrenarPage({ searchParams }: EntrenarPageProps) {
  const user = await requireCurrentUser();
  const profile = await getAthleteProfileForUser(user.id);
  const params = searchParams ? await searchParams : {};

  const activePlan = profile ? await getActivePlanForProfile(profile.id) : null;
  const workoutSessions = profile ? await getWorkoutSessionsForProfile(profile.id) : [];

  const completed = workoutSessions.find(session => session.id === params.session && session.status === "completed");

  return (
    <>
      {completed && <ClearCompletedSession sessionId={completed.id} />}
      <EntrenarPageContent
        hasActivePlan={Boolean(activePlan)}
        sessions={activePlan ? buildEntrenarSessions(activePlan, workoutSessions) : []}
        justCompleted={params.completed === "1"}
        startOrResumeSessionAction={startOrResumeSessionAction}
      />
    </>
  );
}
