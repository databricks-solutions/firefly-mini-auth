import { redirect } from "next/navigation";

// The dashboard is the app's home; middleware bounces unauthenticated users to
// /login.
export default function Home() {
  redirect("/dashboard");
}
