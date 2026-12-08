"use client";

import NavbarUs from "@/app/components/NavbarUs";
import SidebarUser from "@/app/components/Sidebaruser";
import SidebarAdminamdUser from "../../components/Sidebaradminoruser";
import SidebarSuperUser from "@/app/components/Sidebarsuperuser";
import { useRouter } from "next/navigation";
import { getme } from "@/app/service/authService";
import { updateDepartment } from "@/app/service/userService";
import { useEffect, useState } from "react";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import axiosCon from "@/app/config/axiosCon";

export default function HomeUserLayout({ children }) {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const roles = user?.roles;

  const [departments, setDepartments] = useState([]);
  const [groupDepartments, setGroupDepartments] = useState([]);
  const [selectedDept, setSelectedDept] = useState("");
  const [selectedGroupDept, setSelectedGroupDept] = useState("");

  const [isLoading, setIsLoading] = useState(true);
  const [showDeptDialog, setShowDeptDialog] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const initData = async () => {
      try {
        setIsLoading(true);

        // ดึงข้อมูลพร้อมกันทั้งหมดเพื่อประสิทธิภาพและความเร็ว
        const [resDept, resGroupDept, resUser] = await Promise.all([
          axiosCon.get("/auth/users/departments"),
          axiosCon.get("/auth/users/group-departments"),
          getme(),
        ]);

        const deptData = resDept.data || [];
        const groupDeptData = resGroupDept.data || [];
        const userData = resUser.data;

        setDepartments(deptData);
        setGroupDepartments(groupDeptData);

        const userRoles = userData?.roles;
        const allowedRoles = ["USER", "ADMIN", "SUPERUSER", "SUPERADMIN"];
        if (!allowedRoles.includes(userRoles)) {
          router.push("/home");
          return;
        }

        setUser(userData);

        // เซ็ตค่าแผนกเดิม
        if (userData.department) {
          setSelectedDept(userData.department);
        }

        // เซ็ตค่ากลุ่มงานเดิมจาก group_department_id
        if (
          userData.group_department_id !== null &&
          userData.group_department_id !== undefined &&
          userData.group_department_id !== ""
        ) {
          const matchedGroup = groupDeptData.find(
            (g) =>
              String(g.id) === String(userData.group_department_id) ||
              g.name === userData.group_department_id
          );

          if (matchedGroup) {
            setSelectedGroupDept(matchedGroup.id);
          } else {
            setSelectedGroupDept(userData.group_department_id);
          }
        }

        // ตรวจสอบว่าผู้ใช้มี department และ group_department_id หรือไม่
        const isDeptEmpty =
          !userData.department ||
          String(userData.department).trim() === "" ||
          userData.department === "null" ||
          userData.department === "undefined";

        const isGroupEmpty =
          !userData.group_department_id ||
          String(userData.group_department_id).trim() === "" ||
          userData.group_department_id === "null" ||
          userData.group_department_id === "undefined" ||
          userData.group_department_id === 0;

        // ถ้าไม่มีข้อมูลอย่างใดอย่างหนึ่ง ให้เปิด Dialog บังคับให้เลือก
        if (isDeptEmpty || isGroupEmpty) {
          setShowDeptDialog(true);
        } else {
          setShowDeptDialog(false);
        }
      } catch (error) {
        console.error("Initialization error:", error);
        router.push("/");
      } finally {
        setIsLoading(false);
      }
    };

    initData();
  }, [router]);

  const handleSaveDepartment = async () => {
    console.log("กำลังบันทึกข้อมูล...", {
      userId: user?.userId || user?.id,
      selectedDept,
      selectedGroupDept,
    });

    const currentUserId = user?.userId || user?.id;
    if (!selectedDept || !selectedGroupDept || !currentUserId) return;

    setIsSubmitting(true);
    try {
      await updateDepartment(currentUserId, selectedDept, selectedGroupDept);

      setUser((prev) => ({
        ...prev,
        department: selectedDept,
        group_department_id: selectedGroupDept,
      }));
      setShowDeptDialog(false);
    } catch (error) {
      console.error("Failed to update department:", error);
    } finally {
      setIsSubmitting(false);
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
        {roles === "ADMIN" ? (
          <SidebarAdminamdUser />
        ) : roles === "SUPERADMIN" || roles === "SUPERUSER" ? (
          <SidebarSuperUser />
        ) : (
          <SidebarUser />
        )}

        <main className="flex-1 ml-0 md:ml-72 p-6">{children}</main>
      </div>

      <Dialog
        visible={showDeptDialog}
        onHide={() => setShowDeptDialog(false)}
        showHeader={false}
        closable={false}
        className="w-[90vw] max-w-md"
      >
        <div className="text-center p-4">
          <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-3 text-xl font-bold">
            🏢
          </div>
          <h3 className="text-lg font-bold text-slate-800 mb-1">
            กรุณาระบุแผนกและกลุ่มงานของคุณ
          </h3>
          <p className="text-xs text-slate-500 mb-5">
            ระบบพบว่าคุณยังระบุข้อมูลไม่ครบถ้วน กรุณาเลือกเพื่อเริ่มใช้งาน
          </p>

          <div className="space-y-4 mb-6 text-left">
            {/* Dropdown เลือกแผนก */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                แผนกสังกัด <span className="text-red-500">*</span>
              </label>
              <Dropdown
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.value)}
                options={departments}
                optionLabel="name"
                optionValue="name"
                placeholder={
                  isLoading ? "กำลังโหลดข้อมูล..." : "-- เลือกแผนกสังกัด --"
                }
                filter
                filterPlaceholder="🔍 พิมพ์เพื่อค้นหา..."
                disabled={isLoading}
                scrollHeight="200px"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Dropdown เลือกกลุ่มงาน */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                กลุ่มงาน <span className="text-red-500">*</span>
              </label>
              <Dropdown
                value={selectedGroupDept}
                onChange={(e) => setSelectedGroupDept(e.value)}
                options={groupDepartments}
                optionLabel="name"
                optionValue="id"
                placeholder={
                  isLoading ? "กำลังโหลดข้อมูล..." : "-- เลือกกลุ่มงาน --"
                }
                filter
                filterPlaceholder="🔍 พิมพ์เพื่อค้นหา..."
                disabled={isLoading}
                scrollHeight="200px"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <button
            onClick={handleSaveDepartment}
            disabled={
              !selectedDept || !selectedGroupDept || isLoading || isSubmitting
            }
            className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-semibold rounded-xl text-sm transition-all shadow-md shadow-blue-500/20 cursor-pointer disabled:cursor-not-allowed"
          >
            {isSubmitting ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
          </button>
        </div>
      </Dialog>
    </div>
  );
}