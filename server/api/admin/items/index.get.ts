import { defineEventHandler } from "h3";
import type { AdminLists } from "../../../../shared/types/admin";
import { listItems } from "../../../utils/adminRepo";
import { useDb } from "../../../utils/db";

export default defineEventHandler((event): Promise<AdminLists> => listItems(useDb(event)));
