import type { Metadata } from "next";
import { redirect } from "next/navigation";
import LoginForm from "@/components/account/login-form";
import { currentSession } from "@/lib/accounts";
import { adminLogin } from "../actions";

export const metadata: Metadata = { title: "Ingresar" };

export default async function AdminLoginPage() {
  if (await currentSession("admin")) redirect("/");
  return (
    <div className="mx-auto w-full max-w-md rounded-3xl bg-white p-6 shadow-sm sm:p-10">
      <h1 className="mb-6 font-display text-2xl uppercase text-ink">Panel de pedidos</h1>
      <LoginForm action={adminLogin} doneHref="/" emailHint="Solo para los emails de administración. Te llega un código." />
    </div>
  );
}
