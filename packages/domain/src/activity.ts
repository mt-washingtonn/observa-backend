export const ACTIVITY_STATUSES = [
  "PLANNED",
  "IN_PROGRESS",
  "PAUSED",
  "COMPLETED",
  "CANCELLED",
] as const;

export type ActivityStatus = (typeof ACTIVITY_STATUSES)[number];

export const ACTIVITY_SOURCES = ["MANUAL", "JIRA", "GIT"] as const;

export type ActivitySource = (typeof ACTIVITY_SOURCES)[number];

export const ACTIVITY_EVENT_TYPES = [
  "CREATED",
  "STARTED",
  "PAUSED",
  "RESUMED",
  "COMPLETED",
  "CANCELLED",
  "SESSION_EDITED",
] as const;

export type ActivityEventType = (typeof ACTIVITY_EVENT_TYPES)[number];

export const ALLOWED_STATUS_TRANSITIONS: Readonly<
  Record<ActivityStatus, readonly ActivityStatus[]>
> = {
  PLANNED: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["PAUSED", "COMPLETED", "CANCELLED"],
  PAUSED: ["IN_PROGRESS", "COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

export function canTransition(from: ActivityStatus, to: ActivityStatus): boolean {
  return ALLOWED_STATUS_TRANSITIONS[from].includes(to);
}
