"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowRight,
  GraduationCap,
  ClipboardCheck,
  ShieldCheck,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  Mail,
} from "lucide-react";

type Portal = "student" | "manager" | "admin";

const copy = {
  student: {
    label: "Sinh viên",
    icon: GraduationCap,
    title: "Chào mừng trở lại",
    description: "Tiếp tục hành trình Sinh viên 5 Tốt.",
    identifier: "MSSV hoặc email",
  },
  manager: {
    label: "Quản lý",
    icon: ClipboardCheck,
    title: "Cổng xét duyệt",
    description: "Dành cho Liên chi Hội trưởng và Hội Sinh viên trường.",
    identifier: "Email quản lý",
  },
  admin: {
    label: "Quản trị viên",
    icon: ShieldCheck,
    title: "Quản trị hệ thống",
    description: "Khu vực bảo mật dành cho quản trị viên.",
    identifier: "Email quản trị",
  },
};

export function LoginForm({ portal }: { portal: Portal }) {
  const {
    icon: PortalIcon,
    label,
    title,
    description,
    identifier,
  } = copy[portal];
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    const data = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          identifier: data.get("identifier"),
          password: data.get("password"),
          portal,
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error?.message ?? "Không thể đăng nhập.");
      window.location.assign(result.data.redirectTo);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Không thể đăng nhập.",
      );
      setPending(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      <div className="auth-heading">
        <span className="login-role">
          <PortalIcon size={19} />
          {label}
        </span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <label>
        <span>{identifier}</span>
        <div className="input-wrap">
          <Mail size={18} />
          <input
            name="identifier"
            autoCapitalize="none"
            spellCheck={false}
            autoComplete="username"
            required
            placeholder={
              portal === "student"
                ? "Mã số sinh viên hoặc email"
                : "ten@gmail.com"
            }
          />
        </div>
      </label>
      <div className="login-password">
        <div className="login-password-label">
          <label htmlFor="login-password">Mật khẩu</label>
          <Link href="/forgot-password">Quên mật khẩu?</Link>
        </div>
        <div className="input-wrap">
          <LockKeyhole size={18} />
          <input
            id="login-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            placeholder="Nhập mật khẩu"
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button className="button button-primary button-full" disabled={pending}>
        {pending ? (
          <>
            <LoaderCircle className="spin" size={18} /> Đang xác thực
          </>
        ) : (
          <>
            Đăng nhập <ArrowRight size={18} />
          </>
        )}
      </button>
      {portal === "student" && (
        <p className="auth-switch">
          Chưa có tài khoản? <Link href="/register">Đăng ký ngay</Link>
        </p>
      )}
    </form>
  );
}
