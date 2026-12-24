import { replayKey, ReplayStorage, type ReplayObject, type ReplayObjectHead, type PutResult } from "./replay-storage";

export class InMemoryReplayStorage extends ReplayStorage {
  private readonly objects = new Map<string, Uint8Array>();

  public async putObject(object: ReplayObject, bytes: Uint8Array): Promise<PutResult> {
    const key = replayKey(object);
    if (this.objects.has(key)) return "exists";
    this.objects.set(key, Uint8Array.from(bytes));
    return "stored";
  }

  public async getObject(object: ReplayObject): Promise<Uint8Array | undefined> {
    return this.objects.get(replayKey(object))?.slice();
  }

  public async deleteObject(object: ReplayObject): Promise<void> {
    this.objects.delete(replayKey(object));
  }

  public async headObject(object: ReplayObject): Promise<ReplayObjectHead | undefined> {
    const bytes = this.objects.get(replayKey(object));
    const head: ReplayObjectHead | undefined = bytes && { sizeBytes: bytes.length };
    return head;
  }
}
