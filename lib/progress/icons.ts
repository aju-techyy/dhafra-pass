/** Pictures an achievement can have (drawn in components/progress/badges.tsx). */
export const ACHIEVEMENT_ICONS = [
  "stamp",
  "hand",
  "map",
  "compass",
  "sprout",
  "calendar",
  "headphones",
  "trophy",
] as const;
export type AchievementIcon = (typeof ACHIEVEMENT_ICONS)[number];
