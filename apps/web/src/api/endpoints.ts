import { api } from "./client.js";
import type {
  Activity,
  ActivityListResponse,
  Category,
  CategoryMetrics,
  Overview,
  PeriodInfo,
  Session,
  Summary,
  User,
  WeeklyPoint,
} from "./types.js";

export interface AuthResult {
  user: User;
  token: string;
}

export const authApi = {
  async register(email: string, password: string): Promise<AuthResult> {
    return (await api.post<AuthResult>("/auth/register", { email, password })).data;
  },
  async login(email: string, password: string): Promise<AuthResult> {
    return (await api.post<AuthResult>("/auth/login", { email, password })).data;
  },
  async me(): Promise<User> {
    return (await api.get<{ user: User }>("/auth/me")).data.user;
  },
};

export const categoriesApi = {
  async list(): Promise<Category[]> {
    return (await api.get<{ categories: Category[] }>("/categories")).data.categories;
  },
  async create(name: string, description: string | null): Promise<Category> {
    return (await api.post<{ category: Category }>("/categories", { name, description })).data
      .category;
  },
  async update(id: string, patch: Partial<Pick<Category, "name" | "description">>) {
    return (await api.patch<{ category: Category }>(`/categories/${id}`, patch)).data.category;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/categories/${id}`);
  },
};

export interface ActivityFilters {
  status?: string[];
  categoryId?: string;
  search?: string;
  limit?: number;
  offset?: number;
  sort?: string;
  order?: "asc" | "desc";
}

export const activitiesApi = {
  async list(filters: ActivityFilters = {}): Promise<ActivityListResponse> {
    return (await api.get<ActivityListResponse>("/activities", { params: filters })).data;
  },
  async current(): Promise<Activity | null> {
    return (await api.get<{ activity: Activity | null }>("/activities/current")).data.activity;
  },
  async getById(id: string): Promise<Activity> {
    return (await api.get<{ activity: Activity }>(`/activities/${id}`)).data.activity;
  },
  async create(body: { title: string; description?: string | null; categoryId?: string | null }) {
    return (await api.post<{ activity: Activity }>("/activities", body)).data.activity;
  },
  async update(id: string, patch: Record<string, unknown>): Promise<Activity> {
    return (await api.patch<{ activity: Activity }>(`/activities/${id}`, patch)).data.activity;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/activities/${id}`);
  },
  async start(id: string): Promise<Activity> {
    return (await api.post<{ activity: Activity }>(`/activities/${id}/start`)).data.activity;
  },
  async pause(id: string): Promise<Activity> {
    return (await api.post<{ activity: Activity }>(`/activities/${id}/pause`)).data.activity;
  },
  async complete(id: string): Promise<Activity> {
    return (await api.post<{ activity: Activity }>(`/activities/${id}/complete`)).data.activity;
  },
  async cancel(id: string): Promise<Activity> {
    return (await api.post<{ activity: Activity }>(`/activities/${id}/cancel`)).data.activity;
  },
  async sessions(id: string): Promise<Session[]> {
    return (await api.get<{ sessions: Session[] }>(`/activities/${id}/sessions`)).data.sessions;
  },
};

export const sessionsApi = {
  async update(id: string, patch: { startedAt?: string; endedAt?: string | null }) {
    return (await api.patch<{ session: Session }>(`/sessions/${id}`, patch)).data.session;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/sessions/${id}`);
  },
};

export interface Period {
  from?: string;
  to?: string;
}

export const analyticsApi = {
  async overview(period: Period = {}): Promise<{ period: PeriodInfo; overview: Overview }> {
    return (await api.get("/analytics/overview", { params: period })).data;
  },
  async categories(
    period: Period = {},
  ): Promise<{ period: PeriodInfo; categories: CategoryMetrics[] }> {
    return (await api.get("/analytics/categories", { params: period })).data;
  },
  async trends(period: Period = {}): Promise<{ period: PeriodInfo; weeks: WeeklyPoint[] }> {
    return (await api.get("/analytics/trends", { params: period })).data;
  },
  async forActivity(id: string): Promise<{
    activityId: string;
    title: string;
    status: string;
    totalActiveSeconds: number;
    sessionCount: number;
    sessionDuration: Summary;
    firstSessionAt: string | null;
    lastSessionEndedAt: string | null;
  }> {
    return (await api.get(`/analytics/activities/${id}`)).data;
  },
};
