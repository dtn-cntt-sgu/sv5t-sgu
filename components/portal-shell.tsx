"use client";
import { RagChatbot } from "@/components/qa/rag-chatbot";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Bell,
  ChevronRight,
  History,
  HelpCircle,
  LogOut,
  Menu,
  X,
  LayoutDashboard,
  FileText,
  UserRound,
  MessageSquareText,
  Settings,
  Files,
  BarChart3,
  Archive,
  UserCog,
  ShieldCheck,
  ClipboardList,
} from "lucide-react";
import {
  NotificationProvider,
  NotificationBell,
} from "@/components/notifications/notification-context";
import { ParticipationBanner } from "@/components/participation-banner";
import {
  DocumentsAccessProvider,
  DocumentsLink,
} from "@/components/documents-access";
import { Brand } from "@/components/brand";
import { usePortalProfile } from "@/components/portal-profile-provider";
import { api } from "@/lib/client/api";
import { STUDENT_APPLICATION_FEATURES_ENABLED } from "@/lib/config/student-features";
import { roleLabels } from "@/lib/domain/models";
export type PortalNavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  active?: boolean;
};
const studentNav = [
  { label: "Tổng quan", href: "/dashboard", icon: LayoutDashboard },
  { label: "Hồ sơ của tôi", href: "/application", icon: FileText },
  {
    label: "Phản hồi xét duyệt",
    href: "/dashboard/feedback",
    icon: MessageSquareText,
  },
  { label: "Thông báo", href: "/dashboard/notifications", icon: Bell },
  { label: "Hỏi đáp", href: "/dashboard/qa", icon: HelpCircle },
  {
    label: "Thông tin & Tài khoản",
    href: "/dashboard/profile",
    icon: UserRound,
  },
];
const managerNav = [
  { label: "Tổng quan", href: "/manager", icon: LayoutDashboard },
  { label: "Danh sách hồ sơ", href: "/manager/applications", icon: Files },
  {
    label: "Danh sách đăng kí",
    href: "/manager/participation",
    icon: ClipboardList,
  },
  {
    label: "Thống kê và Lưu trữ",
    href: "/manager/statistics",
    icon: BarChart3,
  },
  { label: "Đợt xét duyệt", href: "/manager/campaigns", icon: Archive },
  { label: "Thông báo sinh viên", href: "/manager/notifications", icon: Bell },
  { label: "Hỏi đáp", href: "/manager/qa", icon: HelpCircle },
  {
    label: "Thông tin và Tài khoản",
    href: "/manager/profile",
    icon: UserRound,
  },
];
const adminNav = [
  { label: "Tổng quan", href: "/admin", icon: LayoutDashboard },
  { label: "Quản lý tài khoản", href: "/admin/users", icon: UserCog },
  { label: "Đợt xét duyệt", href: "/admin/campaigns", icon: Archive },
  { label: "Tài liệu công khai", href: "/admin/documents", icon: FileText },
  { label: "Nhật ký hệ thống", href: "/admin/audit", icon: History },
  { label: "Các khoa ngành", href: "/admin/catalog", icon: Files },
  { label: "Cấu hình", href: "/admin/settings", icon: Settings },
  { label: "Bảo mật", href: "/admin/security", icon: ShieldCheck },
];
export function PortalShell({
  portal,
  title,
  subtitle,
  documentsRegistrationRequired,
  children,
}: {
  portal: "student" | "manager" | "admin";
  title: string;
  subtitle?: string;
  documentsRegistrationRequired?: boolean;
  items?: PortalNavItem[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");
  const profile = usePortalProfile();
  const items = (
    portal === "student"
      ? studentNav
      : portal === "manager"
        ? managerNav
        : adminNav
  ).filter(
    (item) =>
      ((item.href !== "/manager/campaigns" &&
        item.href !== "/manager/notifications" &&
        item.href !== "/manager/participation" &&
        item.href !== "/manager/qa") ||
        profile.data?.role === "SCHOOL_PRESIDENT") &&
      (item.href !== "/manager" || profile.data?.role !== "FACULTY_SECRETARY"),
  );
  async function logout() {
    setSigningOut(true);
    try {
      await api("/auth/logout", { method: "POST" });
      window.location.assign(
        portal === "student" ? "/login" : `/${portal}/login`,
      );
    } catch {
      setError("Chưa thể đăng xuất. Vui lòng thử lại.");
      setSigningOut(false);
    }
  }
  const initials =
    profile.data?.full_name
      .split(" ")
      .slice(-2)
      .map((s) => s[0])
      .join("") ?? "…";
  const roleTheme =
    profile.data?.role === "FACULTY_SECRETARY"
      ? "portal-role-faculty"
      : profile.data?.role === "SCHOOL_PRESIDENT"
        ? "portal-role-president"
        : profile.data?.role === "SUPER_ADMIN"
          ? "portal-role-admin"
          : "";
  return (
    <DocumentsAccessProvider
      enabled={portal === "student"}
      initiallyBlocked={documentsRegistrationRequired}
    >
      <NotificationProvider
        userId={
          profile.data?.role === "STUDENT" && profile.data.is_active
            ? profile.data.id
            : undefined
        }
      >
        <main className={`portal portal-${portal} ${roleTheme}`}>
          <a href="#portal-content" className="skip-link">
            Đến nội dung chính
          </a>
          <aside className={`portal-sidebar ${open ? "is-open" : ""}`}>
            <div className="sidebar-brand">
              <Brand />
              <button
                className="mobile-menu"
                aria-label="Đóng menu"
                onClick={() => setOpen(false)}
              >
                <X size={22} />
              </button>
            </div>
            <span className="nav-caption">
              {portal === "student"
                ? "GÓC CỦA BẠN"
                : portal === "admin"
                  ? "QUẢN LÝ"
                  : "KHÔNG GIAN LÀM VIỆC"}
            </span>
            <nav aria-label="Điều hướng tài khoản">
              {items.map(({ label, href, icon: Icon }, index) => {
                const active =
                  pathname === href ||
                  (href !== "/manager" &&
                    href !== "/admin" &&
                    href !== "/dashboard" &&
                    pathname.startsWith(`${href}/`));
                const disabledStudentFeature =
                  portal === "student" &&
                  !STUDENT_APPLICATION_FEATURES_ENABLED &&
                  (href === "/application" || href === "/dashboard/feedback");
                return (
                  <Fragment key={href}>
                    {portal === "admin" && index === 4 && (
                      <span className="admin-nav-group">HỆ THỐNG</span>
                    )}
                    {disabledStudentFeature ? (
                      <button
                        type="button"
                        className="nav-disabled"
                        aria-label={`${label} — tạm thời chưa sử dụng`}
                        title="Tính năng đang tạm thời tắt"
                        disabled
                      >
                        <Icon size={19} />
                        <span>{label}</span>
                      </button>
                    ) : (
                      <Link
                        onClick={() => setOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={active ? "active" : ""}
                        href={href}
                      >
                        <Icon size={19} />
                        <span>{label}</span>
                        {active && <i />}
                      </Link>
                    )}
                  </Fragment>
                );
              })}
            </nav>
            {portal === "student" && (
              <div className="sidebar-inspiration">
                <span>✦</span>
                <strong>
                  Mỗi ngày <br /> một chút tốt hơn.
                </strong>
                <p>Hành trình của bạn bắt đầu từ những điều nhỏ nhất.</p>
                <DocumentsLink>Khám phá tiêu chí ↗</DocumentsLink>
              </div>
            )}
            <div className="sidebar-bottom">
              <DocumentsLink>
                <HelpCircle size={18} /> Tài liệu & hướng dẫn
              </DocumentsLink>
              <button
                className="logout-button"
                disabled={signingOut}
                onClick={logout}
              >
                <LogOut size={18} />{" "}
                {signingOut ? "Đang đăng xuất…" : "Đăng xuất"}
              </button>
            </div>
          </aside>
          {open && (
            <button
              className="menu-backdrop"
              aria-label="Đóng menu"
              onClick={() => setOpen(false)}
            />
          )}
          <section className="portal-main">
            <header className="portal-header">
              <button
                className="mobile-menu"
                aria-label="Mở menu"
                aria-expanded={open}
                onClick={() => setOpen(true)}
              >
                <Menu size={22} />
              </button>
              <div className="portal-heading">
                {portal === "admin" ? (
                  <nav className="admin-breadcrumb" aria-label="Đường dẫn">
                    <Link href="/admin">Quản trị</Link>
                    <ChevronRight size={14} />
                    <span>{title}</span>
                  </nav>
                ) : (
                  <p>{subtitle ?? "HỘI SINH VIÊN - TRƯỜNG ĐẠI HỌC SÀI GÒN"}</p>
                )}
                {portal !== "admin" && <h1>{title}</h1>}
              </div>
              <ParticipationBanner profile={profile.data} />
              <div className="portal-user">
                {profile.data?.role === "STUDENT" && profile.data.is_active && (
                  <NotificationBell />
                )}
                <div className="portal-avatar">{initials}</div>
                <span>
                  <strong>
                    {profile.data?.full_name ?? "Tài khoản của bạn"}
                  </strong>
                  <small>
                    {profile.data ? roleLabels[profile.data.role] : "Đang tải…"}
                  </small>
                </span>
              </div>
            </header>
            <div id="portal-content" className="portal-content">
              {(error || profile.error) && (
                <p className="form-error" role="alert">
                  {error || profile.error}{" "}
                  <Link
                    href={portal === "student" ? "/login" : `/${portal}/login`}
                  >
                    Đăng nhập lại
                  </Link>
                </p>
              )}
              {children}
            </div>
          </section>
        </main>
        {process.env.NEXT_PUBLIC_RAG_ENABLED === "true" &&
          portal === "student" && profile.data?.role === "STUDENT" && profile.data.is_active && (
            <RagChatbot key={profile.data.id} userId={profile.data.id} />
          )}
      </NotificationProvider>
    </DocumentsAccessProvider>
  );
}
