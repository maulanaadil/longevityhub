import { redirect } from "next/navigation";

import { getMe } from "@/lib/me";
import { homePathFor } from "@/lib/session";

export default async function Home() {
  redirect(homePathFor((await getMe()).roles));
}
