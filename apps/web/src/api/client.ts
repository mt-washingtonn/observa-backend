import axios from "axios";
import type { AxiosError } from "axios";
import type { ApiErrorBody, ErrorCode } from "@observa/shared";

export const TOKEN_STORAGE_KEY = "observa.token";

export const api = axios.create({
  baseURL: "/api/v1",
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

/**
 * Ошибка API в форме §17.
 *
 * Отдельный класс нужен, чтобы интерфейс мог различать причины: истёкший токен
 * требует перехода на вход, а конфликт — показа объяснения на месте.
 */
export class ApiError extends Error {
  readonly code: ErrorCode | "NETWORK_ERROR";
  readonly status: number;
  readonly details: unknown;

  constructor(
    code: ErrorCode | "NETWORK_ERROR",
    status: number,
    message: string,
    details: unknown,
  ) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

function toApiError(error: unknown): ApiError {
  const axiosError = error as AxiosError<ApiErrorBody>;
  const body = axiosError.response?.data;

  if (body?.error) {
    return new ApiError(
      body.error.code,
      axiosError.response?.status ?? 500,
      body.error.message,
      body.error.details,
    );
  }

  return new ApiError("NETWORK_ERROR", 0, "Не удалось связаться с сервером", null);
}

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    const apiError = toApiError(error);

    // Токен истёк или подделан: держать его дальше бессмысленно. Переход на
    // страницу входа выполняет вызывающий код, чтобы не связывать клиент с
    // маршрутизатором.
    if (apiError.status === 401) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }

    return Promise.reject(apiError);
  },
);
