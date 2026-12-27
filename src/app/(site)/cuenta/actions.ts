"use server";

import { redirect } from "next/navigation";
import { endSession, isAccountsEnabled } from "@/lib/accounts";
import { runLoginStep, type LoginState } from "@/lib/login-step";

export async function customerLogin(_prev: LoginState, formData: FormData): Promise<LoginState> {
  if (!isAccountsEnabled()) {
    return { step: "email", email: "", error: "Las cuentas no están disponibles en este momento." };
  }
  return runLoginStep("cliente", formData);
}

export async function customerLogout(): Promise<void> {
  await endSession("cliente");
  redirect("/cuenta");
}
