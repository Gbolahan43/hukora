import { redirect } from "next/navigation";

/** Superseded by the hybrid: clip review now lives at /app (light theme). */
export default function Page() {
  redirect("/app");
}
