import { AuthShell } from "@/features/auth/AuthShell";
import { RegisterForm } from "@/features/auth/RegisterForm";

export default function RegisterPage() {
  return (
    <AuthShell
      activeTab="register"
      title="Tạo tài khoản PhysioGo"
      subtitle="Đăng ký làm Khách hàng để đặt lịch trị liệu hoặc nộp hồ sơ trở thành Chuyên gia đối tác."
    >
      <RegisterForm />
    </AuthShell>
  );
}

