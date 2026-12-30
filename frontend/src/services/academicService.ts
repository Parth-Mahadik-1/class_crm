import { api } from "./api";
import type { HistoryEntry } from "./accountService";
import {
  getCachedValue,
  invalidateAcademicCache,
  setCachedValue,
} from "../utils/academicCache";

export interface StandardItem {
  id: string;
  name: string;
  is_active: boolean;
  batches_count: number;
  students_count: number;
}

export interface BatchItem {
  id: string;
  name: string;
  standard_id: string;
  standard_name: string | null;
  is_active: boolean;
  students_count: number;
}

export interface StandardPayload {
  name: string;
  is_active?: boolean;
}

export interface BatchPayload {
  name: string;
  standard_id: string;
  is_active?: boolean;
}

export async function fetchStandards(
  activeOnly = false,
  signal?: AbortSignal
): Promise<StandardItem[]> {
  const cacheKey = `academic:standards:${activeOnly ? "active" : "all"}`;
  const cached = getCachedValue<StandardItem[]>(cacheKey);
  if (cached) return cached;

  const response = await api.get<{ standards: StandardItem[] }>("/admin/standards", {
    params: activeOnly ? { active_only: "true" } : undefined,
    signal,
  });
  setCachedValue(cacheKey, response.data.standards);
  return response.data.standards;
}

export async function createStandard(payload: StandardPayload): Promise<StandardItem> {
  const response = await api.post<{ standard: StandardItem }>(
    "/admin/standards",
    payload
  );
  invalidateAcademicCache();
  return response.data.standard;
}

export async function updateStandard(
  id: string,
  payload: StandardPayload
): Promise<StandardItem> {
  const response = await api.put<{ standard: StandardItem }>(
    `/admin/standards/${id}`,
    payload
  );
  invalidateAcademicCache();
  return response.data.standard;
}

export async function updateStandardStatus(
  id: string,
  is_active: boolean
): Promise<StandardItem> {
  const response = await api.patch<{ standard: StandardItem }>(
    `/admin/standards/${id}/status`,
    { is_active }
  );
  invalidateAcademicCache();
  return response.data.standard;
}

export async function deleteStandard(id: string): Promise<void> {
  await api.delete(`/admin/standards/${id}`);
  invalidateAcademicCache();
}

export async function fetchStandardHistory(id: string): Promise<HistoryEntry[]> {
  const response = await api.get<{ history: HistoryEntry[] }>(
    `/admin/standards/${id}/history`
  );
  return response.data.history;
}

export async function undoStandard(id: string): Promise<StandardItem> {
  const response = await api.post<{ standard: StandardItem }>(
    `/admin/standards/${id}/undo`
  );
  invalidateAcademicCache();
  return response.data.standard;
}

export async function fetchBatches(
  standardId?: string,
  activeOnly = false,
  signal?: AbortSignal
): Promise<BatchItem[]> {
  const cacheKey = `academic:batches:${standardId ?? "all"}:${activeOnly ? "active" : "all"}`;
  const cached = getCachedValue<BatchItem[]>(cacheKey);
  if (cached) return cached;

  const params: Record<string, string> = {};
  if (standardId) params.standard_id = standardId;
  if (activeOnly) params.active_only = "true";

  const response = await api.get<{ batches: BatchItem[] }>("/admin/batches", {
    params: Object.keys(params).length > 0 ? params : undefined,
    signal,
  });
  setCachedValue(cacheKey, response.data.batches);
  return response.data.batches;
}

export async function createBatch(payload: BatchPayload): Promise<BatchItem> {
  const response = await api.post<{ batch: BatchItem }>("/admin/batches", payload);
  invalidateAcademicCache();
  return response.data.batch;
}

export async function updateBatch(
  id: string,
  payload: BatchPayload
): Promise<BatchItem> {
  const response = await api.put<{ batch: BatchItem }>(
    `/admin/batches/${id}`,
    payload
  );
  invalidateAcademicCache();
  return response.data.batch;
}

export async function updateBatchStatus(
  id: string,
  is_active: boolean
): Promise<BatchItem> {
  const response = await api.patch<{ batch: BatchItem }>(
    `/admin/batches/${id}/status`,
    { is_active }
  );
  invalidateAcademicCache();
  return response.data.batch;
}

export async function deleteBatch(id: string): Promise<void> {
  await api.delete(`/admin/batches/${id}`);
  invalidateAcademicCache();
}

export async function fetchBatchHistory(id: string): Promise<HistoryEntry[]> {
  const response = await api.get<{ history: HistoryEntry[] }>(
    `/admin/batches/${id}/history`
  );
  return response.data.history;
}

export async function undoBatch(id: string): Promise<BatchItem> {
  const response = await api.post<{ batch: BatchItem }>(
    `/admin/batches/${id}/undo`
  );
  invalidateAcademicCache();
  return response.data.batch;
}
