import { S3Client } from "@aws-sdk/client-s3";
import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

import type { Env } from "../config/env.validation";
import { MatchesModule } from "../matches/matches.module";
import { ReplayController } from "./replay.controller";
import { ReplayService } from "./replay.service";
import { ReplayStorage } from "./replay-storage";
import { S3ReplayStorage } from "./s3-replay-storage";

@Module({
  imports: [MatchesModule],
  controllers: [ReplayController],
  providers: [ReplayService, { provide: ReplayStorage, inject: [ConfigService], useFactory: storageFactory }],
  exports: [ReplayStorage],
})
export class StorageModule {}

function storageFactory(config: ConfigService<Env, true>): ReplayStorage | null {
  const bucket = config.get("S3_BUCKET", { infer: true });
  if (!bucket) return null;
  const endpoint = config.get("S3_ENDPOINT", { infer: true });
  const accessKeyId = config.get("S3_ACCESS_KEY_ID", { infer: true });
  const secretAccessKey = config.get("S3_SECRET_ACCESS_KEY", { infer: true });
  const client = new S3Client({
    endpoint,
    region: config.get("S3_REGION", { infer: true }),
    forcePathStyle: endpoint !== undefined,
    credentials: accessKeyId && secretAccessKey ? { accessKeyId, secretAccessKey } : undefined,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    requestHandler: { requestTimeout: 30_000, throwOnRequestTimeout: true },
  });
  return new S3ReplayStorage(client, bucket);
}
