import { Module } from "@nestjs/common";
import { MatchesModule } from "../matches/matches.module";
import { StorageModule } from "../storage/storage.module";
import { ClipsController } from "./clips.controller";
import { ClipsService } from "./clips.service";

@Module({ imports: [MatchesModule, StorageModule], controllers: [ClipsController], providers: [ClipsService] })
export class ClipsModule {}
