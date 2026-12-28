import { defineEventHandler } from "h3";
import type { PurgeResponse } from "../../../shared/types/admin";
import { purgeAfterWrite } from "../../utils/adminPurge";

// Retries the cache purge after a publish or delete reported that it failed.
export default defineEventHandler(async (event): Promise<PurgeResponse> => ({ purge: await purgeAfterWrite(event) }));
