import type { Db, Logger } from "@repo/service-kit";
import type { PushSender } from "../modules/notifications/push";

export const SERVICE = "notification-service";

export interface NotificationDeps {
  db: Db;
  logger: Logger;
  push: PushSender;
}
