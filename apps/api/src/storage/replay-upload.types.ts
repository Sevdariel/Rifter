import type { ReplayKind } from "./replay-storage";

export interface ReplayStatus {
  readonly gameId: string;
  readonly files: Readonly<Record<ReplayKind, boolean>>;
}
