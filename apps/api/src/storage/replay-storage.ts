export type ReplayKind = "rofl" | "json" | "parsed";

export interface ReplayObject {
  readonly userId: string;
  readonly gameId: string;
  readonly kind: ReplayKind;
}

export interface ReplayObjectHead {
  readonly sizeBytes: number;
}

export type PutResult = "stored" | "exists";

export abstract class ReplayStorage {
  public abstract putObject(object: ReplayObject, bytes: Uint8Array): Promise<PutResult>;
  public abstract getObject(object: ReplayObject): Promise<Uint8Array | undefined>;
  public abstract deleteObject(object: ReplayObject): Promise<void>;
  public abstract headObject(object: ReplayObject): Promise<ReplayObjectHead | undefined>;
}

export function replayKey(object: ReplayObject): string {
  return `replays/${encodeURIComponent(object.userId)}/${encodeURIComponent(object.gameId)}.${object.kind}`;
}
