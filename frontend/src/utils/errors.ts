import axios from "axios";

interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
    details?: Record<string, string>;
  };
}

export function getApiErrorCode(error: unknown): string | null {
  if (!axios.isAxiosError<ApiErrorBody>(error)) return null;
  return error.response?.data?.error?.code ?? null;
}

export function getApiErrorMessage(
  error: unknown,
  fallback = "Something went wrong. Please try again."
): string {
  if (axios.isAxiosError<ApiErrorBody>(error)) {
    const apiMessage = error.response?.data?.error?.message;
    if (apiMessage) return apiMessage;
    if (!error.response) {
      return "Unable to reach the server. Check that the backend is running.";
    }
  }
  return fallback;
}
