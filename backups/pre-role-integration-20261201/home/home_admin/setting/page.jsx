"use client";

import React, { useState, useEffect, useRef } from "react";
import axiosCon from "@/app/config/axiosCon";
import {
  Bot,
  CheckCircle2,
  CheckCircle,
  AlertCircle,
  Loader2,
  Trash2,
  ExternalLink,
  RefreshCw,
  Plus,
  Save,
} from "lucide-react";
import { useUser } from "@/context/usercontext";
import OptionsManager from "@/app/components/addtype";

export default function SettingsPage() {
  const { user, fetchUser } = useUser();
  const [isOtpEnabled, setIsOtpEnabled] = useState(false);
  const [activeTab, setActiveTab] = useState("profile");
  const [loading, setLoading] = useState(false);

  // State สำหรับแผนก
  const [departments, setDepartments] = useState([]);
  const [isAdding, setIsAdding] = useState(false);
  const [newDepartmentName, setNewDepartmentName] = useState("");
  const [isAddingDept, setIsAddingDept] = useState(false);
  const [isLoadingDepts, setIsLoadingDepts] = useState(false);

  // State สำหรับ Group Departments
  const [groupDepartments, setGroupDepartments] = useState([]);
  const [isLoadingGroupDepts, setIsLoadingGroupDepts] = useState(false);

  // State สำหรับการจัดการเมนู (เพิ่ม subtitle และ detail ตามที่ต้องการ)
  const [savingMenu, setSavingMenu] = useState(false);
  const [formData, setFormData] = useState({
    title: "",
    group_department_id: "",
    subtitle: "",
    detail: "",
  });

  const [telegramChatId, setTelegramChatId] = useState("");
  const toastRef = useRef(null);
  const [toast, setToast] = useState({
    show: false,
    message: "",
    type: "success",
  });

  const BOT_USERNAME = "akatwebnoti_bot";

  const handleConnectTelegram = () => {
    const currentUserId =
      user?._id || user?.id || user?.userId || user?.user_id;

    if (!currentUserId) {
      showToastNotification("ไม่พบ User ID กรุณาลองใหม่อีกครั้ง", "error");
      return;
    }

    // 1. สร้าง URL แบบยิงตรงเข้าแอป Telegram (Direct Protocol)
    const directAppUrl = `tg://resolve?domain=${BOT_USERNAME}&start=${currentUserId}`;

    // 2. ลิงก์หน้าเว็บแบบเดิม
    const webUrl = `https://t.me/${BOT_USERNAME}?start=${currentUserId}`;

    // พยายามเปิดแอปพลิเคชัน Telegram โดยตรงก่อน
    window.location.href = directAppUrl;

    // ตั้งเวลาสำรอง: ถ้าในเครื่องไม่ได้ลงแอปไว้ ให้เปิดหน้าเว็บ t.me แทน
    setTimeout(() => {
      window.open(webUrl, "_blank");
    }, 1200);
  };

  const showToastNotification = (message, type = "success") => {
    setToast({ show: true, message, type });
    setTimeout(() => {
      setToast({ show: false, message: "", type: "success" });
    }, 3000);
  };

  const handleToggleOtp = async (e) => {
    const isChecked = e.target.checked;

    if (isChecked && !user?.telegramChatId) {
      showToastNotification(
        "กรุณาผูก Telegram Chat ID ก่อนเปิดใช้งาน OTP",
        "error",
      );
      return;
    }

    setIsOtpEnabled(isChecked);
    setLoading(true);

    try {
      const res = await axiosCon.patch("/auth/users/toggle-otp", {
        otp: isChecked,
      });

      if (res.status === 200 || res.data?.status) {
        if (fetchUser) await fetchUser();
        showToastNotification(
          isChecked
            ? "เปิดใช้งาน OTP เรียบร้อยแล้ว"
            : "ปิดใช้งาน OTP เรียบร้อยแล้ว",
          "success",
        );
      }
    } catch (error) {
      console.error("Update OTP error:", error);
      setIsOtpEnabled(!isChecked);
      showToastNotification(
        error.response?.data?.message || "ไม่สามารถอัปเดตการตั้งค่าได้",
        "error",
      );
    } finally {
      setLoading(false);
    }
  };

  const fetchDepartments = async () => {
    setIsLoadingDepts(true);
    try {
      const res = await axiosCon.get("/auth/users/departments");
      setDepartments(res.data);
    } catch (err) {
      console.error("Error fetching departments:", err);
    } finally {
      setIsLoadingDepts(false);
    }
  };

  const fetchGroupDepartments = async () => {
    setIsLoadingGroupDepts(true);
    try {
      const res = await axiosCon.get("/auth/users/group-departments");
      setGroupDepartments(res.data);
    } catch (err) {
      console.error("Error fetching group departments:", err);
    } finally {
      setIsLoadingGroupDepts(false);
    }
  };

  useEffect(() => {
    fetchDepartments();
    fetchGroupDepartments();
  }, []);

  const handleCreateDepartment = async () => {
    if (!newDepartmentName.trim()) return;
    setIsAddingDept(true);

    try {
      await axiosCon.post("/auth/users/addDepartments", {
        name: newDepartmentName.trim(),
      });
      showToastNotification("เพิ่มแผนกเรียบร้อยแล้ว", "success");
      setNewDepartmentName("");
      setIsAdding(false);
      fetchDepartments();
    } catch (error) {
      showToastNotification(
        error.response?.data?.message || "ไม่สามารถเพิ่มแผนกได้",
        "error",
      );
    } finally {
      setIsAddingDept(false);
    }
  };

  const handleDeleteDepartment = async (deptId) => {
    if (!confirm("คุณต้องการลบแผนกนี้ใช่หรือไม่?")) return;
    try {
      await axiosCon.delete(`/auth/users/departments/${deptId}`);
      showToastNotification("ลบแผนกเรียบร้อยแล้ว", "success");
      fetchDepartments();
    } catch (error) {
      showToastNotification(
        error.response?.data?.message || "ไม่สามารถลบแผนกได้",
        "error",
      );
    }
  };

  const handleSaveMenu = async (e) => {
    e.preventDefault();
    if (!formData.title || !formData.group_department_id) {
      showToastNotification(
        "กรุณากรอกชื่อเมนูและเลือกกลุ่มงานให้ครบถ้วน",
        "error",
      );
      return;
    }

    setSavingMenu(true);
    try {
      const payload = {
        title: formData.title,
        group_department_id: Number(formData.group_department_id),
        subtitle: formData.subtitle,
        detail: formData.detail,
      };

      const res = await axiosCon.post("/settings/documentsdepart", payload);
      if (res.status === 200 || res.status === 201) {
        showToastNotification("บันทึกเมนูเรียบร้อยแล้ว", "success");
        setFormData({
          title: "",
          group_department_id: "",
          subtitle: "",
          detail: "",
        });
      }
    } catch (error) {
      console.error("Save menu error:", error);
      showToastNotification(
        error.response?.data?.message || "ไม่สามารถบันทึกเมนูได้",
        "error",
      );
    } finally {
      setSavingMenu(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4 mt-25">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">ตั้งค่าระบบ</h1>
        <p className="text-sm text-slate-500">
          จัดการข้อมูลส่วนตัว การแจ้งเตือน และความปลอดภัยของบัญชีผู้ใช้
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-6 ">
        <aside className="w-full md:w-64 shrink-0">
          <nav className="flex md:flex-col gap-1 bg-white p-2 rounded-2xl border border-slate-200/80 shadow-sm">
            <button
              onClick={() => setActiveTab("profile")}
              className={`flex items-center gap-3 w-full px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                activeTab === "profile"
                  ? "bg-blue-600 text-white shadow-md shadow-blue-500/20"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <span>👤</span> ข้อมูลส่วนตัว
            </button>
            <button
              onClick={() => setActiveTab("account")}
              className={`flex items-center gap-3 w-full px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                activeTab === "account"
                  ? "bg-blue-600 text-white shadow-md shadow-blue-500/20"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <span>🔒</span> บัญชีและความปลอดภัย
            </button>
            <button
              onClick={() => setActiveTab("addDepartment")}
              className={`flex items-center gap-3 w-full px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                activeTab === "addDepartment"
                  ? "bg-blue-600 text-white shadow-md shadow-blue-500/20"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <span>🏢</span> จัดการแผนกและเมนู
            </button>
            <button
              onClick={() => setActiveTab("securitypolicies")}
              className={`flex items-center gap-3 w-full px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                activeTab === "securitypolicies"
                  ? "bg-blue-600 text-white shadow-md shadow-blue-500/20"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <span>🏢</span>เพิ่มนโยบายและความปลอดภัย
            </button>
          </nav>
        </aside>

        <main className="flex-1 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-sm">
          {activeTab === "profile" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-slate-800">
                  ข้อมูลส่วนตัว
                </h2>
                <p className="text-xs text-slate-500">
                  อัปเดตข้อมูลรายละเอียดผู้ใช้งานของคุณ
                </p>
              </div>
              <hr className="border-slate-100" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    ชื่อ-นามสกุล
                  </label>
                  <div className="text-sm font-medium text-slate-800">
                    {user?.username || "-"}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    อีเมล
                  </label>
                  <div className="text-sm font-medium text-slate-800">
                    {user?.email || "-"}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    แผนกหรือสังกัด
                  </label>
                  <div className="text-sm font-medium text-slate-800">
                    {user?.department || "-"}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    กลุ่มงาน
                  </label>
                  <div className="text-sm font-medium text-slate-800">
                    {user?.groupdepartmentName || "-"}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "account" && (
            <div className="space-y-6 max-w-xl">
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-sky-500/10 text-sky-600 rounded-xl">
                      <Bot className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-800">
                        เชื่อมต่อ Telegram Bot
                      </h3>
                      <p className="text-xs text-slate-500">
                        สำหรับรับรหัส OTP เข้าสู่ระบบ
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => fetchUser && fetchUser()}
                    className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200/50 transition-all"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
                <hr className="border-slate-200/60" />
                {user?.telegramChatId ? (
                  <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200/60 p-3.5 rounded-xl">
                    <div className="flex items-center gap-2.5">
                      <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
                      <div>
                        <p className="text-xs font-bold text-emerald-800">
                          เชื่อมต่อสำเร็จแล้ว
                        </p>
                        <p className="text-[11px] text-emerald-600 font-mono">
                          Chat ID: {user.telegramChatId}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={handleConnectTelegram}
                      className="text-xs text-emerald-700 hover:underline flex items-center gap-1 font-medium"
                    >
                      เชื่อมต่อใหม่ <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs text-slate-600 leading-relaxed">
                      กดปุ่มด้านล่างเพื่อเปิด Telegram จากนั้นกดปุ่ม{" "}
                      <span className="font-bold text-sky-600 font-mono">
                        START
                      </span>{" "}
                      ในแอป เพื่อผูกบัญชีอัตโนมัติ
                    </p>
                    <button
                      onClick={handleConnectTelegram}
                      className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-sky-500 hover:bg-sky-600 text-white rounded-xl text-xs font-semibold shadow-sm transition-all"
                    >
                      <Bot className="w-4 h-4" />+ เพิ่ม Telegram Bot (กด Start
                      เพื่อเชื่อมต่อ)
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm">
                <div className="space-y-1 pr-4">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-slate-800">
                      การยืนยันตัวตนด้วย OTP
                    </p>
                    {loading && (
                      <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    เพิ่มความปลอดภัยโดยส่ง OTP ไปที่ Telegram
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={isOtpEnabled}
                    disabled={loading || !user?.telegramChatId}
                    onChange={handleToggleOtp}
                    className="sr-only peer"
                  />
                  <div className="w-14 h-7 bg-slate-200 rounded-full peer peer-checked:after:translate-x-7 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-6 after:w-6 after:shadow-sm after:transition-all peer-checked:bg-gradient-to-r peer-checked:from-blue-500 peer-checked:to-indigo-600 peer-disabled:opacity-40 transition-colors"></div>
                </label>
              </div>
            </div>
          )}

          {activeTab === "addDepartment" && (
            <div className="space-y-8">
              {/* ส่วนจัดการแผนก */}
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-800">
                    จัดการแผนก
                  </h2>
                  <p className="text-xs text-slate-500">
                    ดูรายการและเพิ่มแผนกใหม่เข้าสู่ระบบ
                  </p>
                </div>
                <hr className="border-slate-100" />
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-700">
                    รายการแผนกทั้งหมด ({departments.length})
                  </h3>
                  <button
                    onClick={() => setIsAdding(!isAdding)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-50 text-blue-600 hover:bg-blue-100 transition-all flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />{" "}
                    {isAdding ? "ยกเลิก" : "เพิ่มแผนก"}
                  </button>
                </div>

                {isAdding && (
                  <div className="p-4 bg-blue-50/50 rounded-xl border border-blue-100 space-y-3">
                    <label className="block text-xs font-semibold text-slate-700">
                      ชื่อแผนกใหม่
                    </label>
                    <input
                      type="text"
                      value={newDepartmentName}
                      onChange={(e) => setNewDepartmentName(e.target.value)}
                      placeholder="กรอกชื่อแผนกที่ต้องการเพิ่ม..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => {
                          setIsAdding(false);
                          setNewDepartmentName("");
                        }}
                        className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg transition-all"
                      >
                        ยกเลิก
                      </button>
                      <button
                        onClick={handleCreateDepartment}
                        disabled={!newDepartmentName.trim() || isAddingDept}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded-lg text-xs font-semibold transition-all"
                      >
                        {isAddingDept && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        )}
                        บันทึกแผนก
                      </button>
                    </div>
                  </div>
                )}

                <div className="max-h-48 overflow-y-auto border border-slate-100 rounded-xl divide-y divide-slate-100">
                  {isLoadingDepts ? (
                    <div className="p-4 text-center text-xs text-slate-400">
                      กำลังโหลดข้อมูล...
                    </div>
                  ) : departments.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-400">
                      ยังไม่มีรายการแผนก
                    </div>
                  ) : (
                    departments.map((dept, i) => (
                      <div
                        key={dept._id || dept.id || i}
                        className="p-3 text-sm text-slate-700 flex justify-between items-center hover:bg-slate-50/50 transition-colors"
                      >
                        <span className="font-medium">{dept.name || dept}</span>
                        <button
                          onClick={() =>
                            handleDeleteDepartment(dept._id || dept.id)
                          }
                          className="text-slate-400 hover:text-red-500 transition-colors p-1 rounded-md"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* ส่วนเพิ่มเมนูใหม่ */}
              <div className="space-y-4 pt-4 border-t border-slate-100">
                <div>
                  <h2 className="text-lg font-bold text-slate-800">
                    เพิ่มเมนูใหม่
                  </h2>
                  <p className="text-xs text-slate-500">
                    กำหนดชื่อเมนู (title), กลุ่มงาน (group_department_id) รวมถึง
                    subtitle และ detail
                  </p>
                </div>

                <form onSubmit={handleSaveMenu} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* 1. เลือกชื่อเมนู/ชื่อกลุ่มงานจาก API มาเก็บใน title */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        ชื่อเมนู / กลุ่มงาน (Title)
                      </label>
                      <select
                        value={formData.title}
                        onChange={(e) => {
                          const selectedName = e.target.value;
                          setFormData({ ...formData, title: selectedName });
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="">-- เลือกชื่อเมนู --</option>
                        {isLoadingGroupDepts ? (
                          <option disabled>กำลังโหลดข้อมูล...</option>
                        ) : (
                          groupDepartments.map((grp, i) => (
                            <option key={grp.id || i} value={grp.name}>
                              {grp.name}
                            </option>
                          ))
                        )}
                      </select>
                    </div>

                    {/* 2. เลือกกลุ่มงาน (เก็บ id ลง group_department_id) */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        เลือกกลุ่มงาน (Group Department ID)
                      </label>
                      <select
                        value={formData.group_department_id}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            group_department_id: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="">-- เลือกกลุ่มงาน --</option>
                        {isLoadingGroupDepts ? (
                          <option disabled>กำลังโหลดกลุ่มงาน...</option>
                        ) : (
                          groupDepartments.map((grp, i) => (
                            <option key={grp.id || i} value={grp.id}>
                              {grp.name}
                            </option>
                          ))
                        )}
                      </select>
                    </div>

                    {/* 3. เพิ่มฟิลด์ Subtitle */}
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        หัวข้อย่อย (Subtitle)
                      </label>
                      <input
                        type="text"
                        value={formData.subtitle}
                        onChange={(e) =>
                          setFormData({ ...formData, subtitle: e.target.value })
                        }
                        placeholder="กรอกหัวข้อย่อย (ถ้ามี)..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    {/* 4. เพิ่มฟิลด์ Detail */}
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        รายละเอียด (Detail)
                      </label>
                      <textarea
                        rows={3}
                        value={formData.detail}
                        onChange={(e) =>
                          setFormData({ ...formData, detail: e.target.value })
                        }
                        placeholder="กรอกรายละเอียดเพิ่มเติม..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  {/* ปุ่มบันทึก */}
                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={savingMenu}
                      className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all disabled:bg-slate-300"
                    >
                      {savingMenu ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      บันทึกเมนูใหม่
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
          {activeTab === "securitypolicies" && (
            <div className="space-y-8">
              {/* ส่วนจัดการแผนก */}
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-800">
                    จัดการนโยบายและความปลอดถัย
                  </h2>
                  <p className="text-xs text-slate-500">
                    ดูรายการและเพิ่มแผนกใหม่เข้าสู่ระบบ
                  </p>
                  <OptionsManager />
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Toast Notification */}
      <div
        ref={toastRef}
        className={`fixed bottom-5 right-5 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl shadow-xl border backdrop-blur-md transition-all duration-300 ${
          toast.show
            ? "opacity-100 translate-y-0 scale-100"
            : "opacity-0 translate-y-4 scale-95 pointer-events-none"
        } ${
          toast.type === "success"
            ? "bg-emerald-500/90 text-white border-emerald-400/30"
            : "bg-rose-500/90 text-white border-rose-400/30"
        }`}
      >
        {toast.type === "success" ? (
          <CheckCircle2 className="w-5 h-5 shrink-0" />
        ) : (
          <AlertCircle className="w-5 h-5 shrink-0" />
        )}
        <span className="text-xs sm:text-sm font-medium">{toast.message}</span>
      </div>
    </div>
  );
}
