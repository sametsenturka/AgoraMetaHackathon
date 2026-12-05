import { restingHeartRate } from '@/data/demo';
import { useLive } from '@/data/useLive';
import { watchWeights } from '@/data/weights';
import { useSignedIn } from '@/lib/auth';
import { fromIso } from '@/lib/dates';
import { useToday } from '@/lib/useToday';

import { useProjection } from './projection';

/** The signed-in person's projection inputs: score, badges, latest weigh-in and the (sample) resting heart rate. */
export function useProjectionData() {
  const { uid, profile, author } = useSignedIn();
  const today = useToday();
  const weights = useLive(`${uid}|90`, watchWeights(uid, 90), []);
  const hr = restingHeartRate(7, fromIso(today));
  const restingHr = hr.length ? Math.round(hr.reduce((s, r) => s + r.bpm, 0) / hr.length) : null;
  const weightKg = weights.data.length ? weights.data[weights.data.length - 1].kg : null;
  const score = profile?.healthScore !== undefined ? profile.healthScore : null;
  const p = useProjection(uid, today, score, profile?.badges ?? [], restingHr, weightKg);
  return { ...p, loading: p.loading || weights.loading, today, name: author.displayName, uid };
}
