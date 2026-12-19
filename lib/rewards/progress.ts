export type RewardProgress = {
  /** Stamps towards the next one, never more than `required`. */
  current: number;
  required: number;
  ready: boolean;
};

/**
 * A reward needs stamps from this host on `required` different days. Each time
 * it is redeemed it uses up that many, so 3 stamps earn one karak and 6 earn two.
 * Every reward counts on its own.
 */
export function rewardProgress(
  required: number,
  stampDays: number,
  timesRedeemed: number,
): RewardProgress {
  const left = Math.max(0, stampDays - timesRedeemed * required);
  return {
    current: Math.min(left, required),
    required,
    ready: required > 0 && left >= required,
  };
}
