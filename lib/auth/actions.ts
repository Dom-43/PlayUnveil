"use server";

import { redirect } from "next/navigation";
import { deleteCurrentSession } from "./session";

export async function logout(): Promise<void> {
  await deleteCurrentSession();
  redirect("/");
}
