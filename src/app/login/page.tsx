import { redirect } from "next/navigation";
import { currentUser } from "@/auth/session";
import { LoginForm } from "./LoginForm";

export default async function LoginPage() {
  if (await currentUser()) redirect("/");
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <LoginForm />
    </main>
  );
}
