"use client";

import NavbarUs from "@/app/components/NavbarUs";
import SidebarUser from "@/app/components/Sidebaruser"; // 🟢 Sidebar สำหรับ USER (สีเขียว)
import Sidebarsuperadmin from "../../components/Sidebarsuperuser"; // 🟢 Sidebar สำหรับ SUPERUSER (สีม่วง)
import SidebarAdmin from "../../components/Sidebaradmin"; // 🟢 Sidebar สำหรับ ADMIN (สีส้ม)

import { useRouter } from "next/navigation";
import { getme } from "@/app/service/authService";
import { updateDepartment } from "@/app/service/userService";
import { useEffect, useState } from "react";
import { Dialog } from "primereact/dialog";

export default function HomeSuperUserLayout({ children }) {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const roles = user?.roles;

  const [showDeptDialog, setShowDeptDialog] = useState(false);
  const [selectedDept, setSelectedDept] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const departments = [
    "แผนกไอที (IT)",
    "แผนกการเงิน (Finance)",
    "แผนกบุคคล (HR)",
    "แผนกการตลาด (Marketing)",
    "แผนกบริหารทั่วไป (General Management)",
  ];

  useEffect(() => {
    const check = async () => {
      try {
        const res = await getme();
        const userData = res.data;
        const { roles, department } = userData;

        // 🟢 ตรวจสอบสิทธิ์ผู้ใช้งาน (รองรับ ADMIN, SUPERUSER, USER)
        if (roles !== "USER" && roles !== "ADMIN" && roles !== "SUPERUSER") {
          router.push("/home");
          return;
        }

        if (roles !== "SUPERUSER") {
          router.push("/home/home_user");
          return;
        }

        setUser(userData);

        // 🟢 ถ้ายังไม่มี department ให้เปิด Dialog ให้เลือกแผนก
        if (!department || department.trim() === "") {
          setShowDeptDialog(true);
        }
      } catch (error) {
        console.error("Auth error:", error);
        router.push("/");
      }
    };

    check();
  }, [router]);

  const handleSaveDepartment = async () => {
    if (!selectedDept || !user?.id) return;

    setIsSubmitting(true);
    try {
      await updateDepartment(user.id, String(selectedDept));

      setUser((prev) => ({ ...prev, department: selectedDept }));
      setShowDeptDialog(false);
    } catch (error) {
      console.error("Failed to update department:", error);
    } finally {
      setIsSubmitting(false);
    }
  };

  // 🟢 ฟังก์ชันเลือก Render Sidebar ตาม Roles
  const renderSidebar = () => {
    switch (roles) {
      case "ADMIN":
        return <SidebarAdmin />;
      case "SUPERUSER":
        return <Sidebarsuperadmin />;
      case "USER":
      default:
        return <SidebarUser />;
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <p className="text-slate-500 animate-pulse">
          กำลังตรวจสอบสิทธิ์ผู้ใช้งาน...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <NavbarUs />

      <div className="flex">
        {renderSidebar()}
        {/* เอา flex-1 ออก เหลือไว้แค่ w-full และใช้ lg:ml-72 เพื่อเว้นที่ให้ Sidebar */}
        <main className="w-full lg:ml-72 pt-20 lg:pt-6 p-4 lg:p-6 min-h-screen box-border">
          {children}
        </main>
      </div>

      <Dialog
        visible={showDeptDialog}
        onHide={() => {}}
        showHeader={false}
        closable={false}
        className="w-[90vw] max-w-md"
        pt={{
          root: {
            className: "rounded-2xl overflow-hidden shadow-2xl border-none",
          },
          content: { className: "!p-6 bg-white" },
        }}
      >
        <div className="text-center">
          <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-3 text-xl font-bold">
            🏢
          </div>
          <h3 className="text-lg font-bold text-slate-800 mb-1">
            กรุณาระบุแผนกของคุณ
          </h3>
          <p className="text-xs text-slate-500 mb-5">
            ระบบพบว่าคุณยังไม่ได้ระบุแผนกสังกัด กรุณาเลือกแผนกเพื่อเริ่มใช้งาน
          </p>

          <select
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value)}
            className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 mb-6"
          >
            <option value="">-- เลือกแผนกสังกัด --</option>
            {departments.map((dept, index) => (
              <option key={index} value={dept}>
                {dept}
              </option>
            ))}
          </select>

          <button
            onClick={handleSaveDepartment}
            disabled={!selectedDept || isSubmitting}
            className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-semibold rounded-xl text-sm transition-all shadow-md shadow-blue-500/20"
          >
            {isSubmitting ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
          </button>
        </div>
      </Dialog>
    </div>
  );
}
