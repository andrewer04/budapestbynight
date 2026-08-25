import type { DataError } from "./errors";

export interface AsyncDataState<T> {
  data: T;
  loading: boolean;
  error: DataError | null;
}

export interface AsyncValueState<T> {
  data: T | null;
  loading: boolean;
  error: DataError | null;
}

export type MutationStatus = "idle" | "saving" | "success" | "error";

export interface MutationState {
  status: MutationStatus;
  error: DataError | null;
}
