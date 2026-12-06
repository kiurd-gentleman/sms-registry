import type { Metadata } from "next";
import { LoginPage } from "@/components/login-page";

export const metadata: Metadata = { title: "Sign in" };

/** The one sign-in page for staff and students (D-052). No role choice: the server finds it from the email. */
export default function Login() {
  return <LoginPage />;
}
