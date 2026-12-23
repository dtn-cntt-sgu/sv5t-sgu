import type { Metadata } from "next";
import { ForgotPassword } from "@/components/auth/password-recovery";

export const metadata: Metadata = { title: "Quên mật khẩu" };
export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <ForgotPassword
      invalidLink={(await searchParams).error === "verification"}
    />
  );
}
