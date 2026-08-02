import type { ActivityStatus } from "@observa/domain";

/** Контракты ответов API. Повторяют DTO backend (§15). */

export interface User {
  id: string;
  email: string;
  createdAt: string;
}

export interface Category {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Activity {
  id: string;
  title: string;
  description: string | null;
  status: ActivityStatus;
  source: string;
  categoryId: string | null;
  category: Category | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  activeSeconds: number;
  hasOpenSession: boolean;
}

export interface Session {
  id: string;
  activityId: string;
  startedAt: string;
  endedAt: string | null;
  durationSeconds: number;
  createdAt: string;
  updatedAt: string;
}

export interface Summary {
  count: number;
  total: number;
  mean: number | null;
  median: number | null;
  min: number | null;
  max: number | null;
}

export interface PeriodInfo {
  from: string | null;
  to: string | null;
  activityCount: number;
  sessionCount: number;
}

export interface Overview {
  totalActiveSeconds: number;
  completedCount: number;
  completedDuration: Summary;
  activitiesWithData: number;
}

export interface CategoryMetrics {
  categoryId: string | null;
  categoryName: string | null;
  totalActiveSeconds: number;
  completedCount: number;
  duration: Summary;
}

export interface WeeklyPoint {
  weekStart: string;
  activeSeconds: number;
  completedCount: number;
}

export interface ActivityListResponse {
  activities: Activity[];
  total: number;
  limit: number;
  offset: number;
}
