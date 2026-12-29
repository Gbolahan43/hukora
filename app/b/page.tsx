import { redirect } from "next/navigation";

/** Superseded by the hybrid: the editorial landing now lives at /. */
export default function Page() {
  redirect("/");
}
