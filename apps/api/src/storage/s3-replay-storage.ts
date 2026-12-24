import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3ServiceException,
  type S3Client,
} from "@aws-sdk/client-s3";
import { replayKey, ReplayStorage, type ReplayObject, type ReplayObjectHead, type PutResult } from "./replay-storage";

export class S3ReplayStorage extends ReplayStorage {
  public constructor(
    private readonly s3Client: S3Client,
    private readonly bucket: string,
  ) {
    super();
  }

  public async putObject(object: ReplayObject, bytes: Uint8Array): Promise<PutResult> {
    try {
      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: replayKey(object),
          Body: bytes,
          IfNoneMatch: "*",
          ContentType: object.kind === "json" ? "application/json" : "application/octet-stream",
        }),
      );
      return "stored";
    } catch (error) {
      if (error instanceof S3ServiceException && error.$metadata.httpStatusCode === 412) return "exists";
      throw error;
    }
  }

  public async getObject(object: ReplayObject): Promise<Uint8Array | undefined> {
    try {
      const result = await this.s3Client.send(new GetObjectCommand({ Bucket: this.bucket, Key: replayKey(object) }));
      return await result.Body?.transformToByteArray();
    } catch (error) {
      if (isMissing(error)) return undefined;
      throw error;
    }
  }

  public async deleteObject(object: ReplayObject): Promise<void> {
    await this.s3Client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: replayKey(object) }));
  }

  public async headObject(object: ReplayObject): Promise<ReplayObjectHead | undefined> {
    try {
      const response = await this.s3Client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: replayKey(object) }));
      if (response.ContentLength === undefined) throw new Error("Storage did not return a content length");
      const head: ReplayObjectHead = { sizeBytes: response.ContentLength };
      return head;
    } catch (error) {
      if (isMissing(error)) return undefined;
      throw error;
    }
  }
}

function isMissing(error: unknown): boolean {
  return error instanceof S3ServiceException && (error.name === "NoSuchKey" || error.name === "NotFound");
}
