import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Brand } from "@/components/brand";
import { LoginForm } from "@/components/auth/login-form";
import "./login.css";

const portals = {
  student: {
    heading: "Hành trình",
    highlight: "Sinh viên 5 Tốt",
    description:
      "Hoàn thiện hồ sơ, theo dõi tiến độ và nhận phản hồi cho từng minh chứng.",
  },
  manager: {
    heading: "Xét duyệt chính xác",
    highlight: "Phản hồi minh bạch",
    description:
      "Kiểm tra minh chứng, gửi phản hồi và theo dõi tiến độ xét duyệt của đơn vị.",
  },
  admin: {
    heading: "Quản lý tập trung",
    highlight: "Phân quyền rõ ràng",
    description:
      "Quản lý tài khoản, thiết lập đợt xét duyệt và theo dõi hoạt động của hệ thống.",
  },
};

export function AuthShell({ portal }: { portal: keyof typeof portals }) {
  const { heading, highlight, description } = portals[portal];
  return (
    <main className={`auth-page auth-page-${portal}`}>
      <aside className="auth-aside">
        <Brand />
        <div className="auth-aside-copy">
          <div className="login-art" aria-hidden="true" />
          <h2>
            {heading} <span>{highlight}</span>
          </h2>
          <p>{description}</p>
        </div>
      </aside>
      <section className="auth-panel">
        <Link className="back-link" href="/">
          <ArrowLeft size={16} /> Trang chủ
        </Link>
        <div className="auth-form-wrap">
          <LoginForm portal={portal} />
          <p className="login-note">
            <ShieldCheck size={20} />
            Không chia sẻ thông tin đăng nhập với bất kỳ ai.
          </p>
        </div>
      </section>
    </main>
  );
}
