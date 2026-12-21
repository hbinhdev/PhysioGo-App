import { AuthShell } from "@/features/auth/AuthShell";
import { LoginForm } from "@/features/auth/LoginForm";

export default function LoginPage() {
  return (
    <AuthShell
      activeTab="login"
      title="Chào mừng trở lại"
      subtitle="Đăng nhập bằng Email và Mật khẩu hoặc 1 chạm qua Google."
    >
      <LoginForm />
    </AuthShell>
  );
}

