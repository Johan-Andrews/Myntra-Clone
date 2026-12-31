import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from "axios";
import { getAuthToken } from "@/utils/storage";

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || "http://localhost:5000";

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface RetryConfig extends InternalAxiosRequestConfig {
  __retryCount?: number;
}

const IDEMPOTENT_METHODS = new Set(["get", "head", "options"]);
const MAX_RETRIES = 2;

function isIdempotentRequest(config?: RetryConfig): boolean {
  if (!config) return false;
  const method = (config.method || "get").toLowerCase();
  if (IDEMPOTENT_METHODS.has(method)) {
    return true;
  }
  const headers = config.headers as Record<string, unknown> | undefined;
  return Boolean(headers && (headers["Idempotency-Key"] || headers["idempotency-key"]));
}

export function extractApiError(err: unknown): ApiError {
  if (err instanceof ApiError) {
    return err;
  }
  if (axios.isAxiosError(err)) {
    const status = err.response?.status ?? 0;
    const body = err.response?.data as
      | { error?: { code?: string; message?: string; details?: unknown }; message?: string }
      | undefined;
    const code = body?.error?.code || (status === 0 ? "NETWORK_ERROR" : `HTTP_${status}`);
    const message =
      body?.error?.message ||
      body?.message ||
      (status === 0 ? "Network request failed. Check your connection." : err.message);
    return new ApiError(status, code, message, body?.error?.details);
  }
  if (err instanceof Error) {
    return new ApiError(0, "UNKNOWN_ERROR", err.message);
  }
  return new ApiError(0, "UNKNOWN_ERROR", "An unexpected error occurred");
}

export const api: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 12000,
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use(async (config) => {
  const token = await getAuthToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const config = error.config as RetryConfig | undefined;
    const status = error.response?.status ?? 0;
    const shouldRetry =
      config &&
      isIdempotentRequest(config) &&
      (status === 0 || status >= 500) &&
      (config.__retryCount ?? 0) < MAX_RETRIES;

    if (shouldRetry && config) {
      config.__retryCount = (config.__retryCount ?? 0) + 1;
      const delayMs = 250 * Math.pow(2, config.__retryCount - 1);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      return api.request(config);
    }

    return Promise.reject(extractApiError(error));
  }
);
