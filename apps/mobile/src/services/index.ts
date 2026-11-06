import * as identityV1 from "./identity/v1";
import * as memberV1 from "./member/v1";
import * as notificationV1 from "./notification/v1";

export const api = {
  identity: { v1: identityV1 },
  member: { v1: memberV1 },
  notification: { v1: notificationV1 },
};
