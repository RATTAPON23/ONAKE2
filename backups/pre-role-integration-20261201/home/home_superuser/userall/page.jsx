"use client";

import { useEffect, useState } from "react";
import { getUsers } from "@/app/service/userService"; // 🟢 เพิ่ม updateUser (ปรับตามชื่อ service ของคุณ)
import { getme } from "@/app/service/authService";
import { Pencil } from "lucide-react";
import { Dialog } from "primereact/dialog"; // 🟢 Import Dialog จาก PrimeReact

export default function Page() {
  const [users, setUsers] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [rowsPerPage, setRowsPerPage] = useState(10); // จำนวนแถวต่อหน้า
  const [currentPage, setCurrentPage] = useState(1); // หน้าปัจจุบัน

  // 🟢 State สำหรับ Dialog แก้ไข
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [editFormData, setEditFormData] = useState({
    id: "",
    username: "",
    email: "",
    department: "",
    status: 1,
    roles: "USER",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const initData = async () => {
      try {
        setLoading(true);
        const meRes = await getme();
        setCurrentUser(meRes.data);
        await fetchUsers();
      } catch (error) {
        console.error("Error loading page data:", error);
      } finally {
        setLoading(false);
      }
    };

    initData();
  }, []);

  const fetchUsers = async () => {
    try {
      const data = await getUsers();
      setUsers(data.data || []);
    } catch (error) {
      console.error(error);
    }
  };

  // 🟢 ฟังก์ชันเปิด Dialog แก้ไข พร้อมใส่ข้อมูลเดิมลงในฟอร์ม
  const handleOpenEdit = (userToEdit) => {
    setEditFormData({
      id: userToEdit.id,
      username: userToEdit.username || "",
      email: userToEdit.email || "",
      department: userToEdit.department || "",
      status: userToEdit.status ?? 1,
      roles: userToEdit.roles || "USER",
    });
    setShowEditDialog(true);
  };

  // 🟢 ฟังก์ชันบันทึกข้อมูลที่แก้ไข
  const handleSaveEdit = async () => {
    try {
      setIsSubmitting(true);

      // เรียก API อัปเดตข้อมูลผู้ใช้ (ปรับพารามิเตอร์ตาม API ของคุณ)
      await updateUser(editFormData.id, editFormData);

      // อัปเดต State ในหน้าเว็บทันที
      setUsers((prevUsers) =>
        prevUsers.map((item) =>
          item.id === editFormData.id ? { ...item, ...editFormData } : item,
        ),
      );

      setShowEditDialog(false);
    } catch (error) {
      console.error("Failed to update user:", error);
    } finally {
      setIsSubmitting(false);
    }
  };

  // เช็กสิทธิ์: ให้เฉพาะ SUPERUSER เท่านั้นที่แก้ SUPERUSER หรือ USER ได้
  const canEditUser = (targetUserRole) => {
    const isCurrentUserSuperUser = currentUser?.roles === "SUPERUSER";
    const isTargetEditable =
      targetUserRole === "SUPERUSER" || targetUserRole === "USER";

    return isCurrentUserSuperUser && isTargetEditable;
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-[400px]">
        <p className="text-slate-500 animate-pulse">
          กำลังโหลดข้อมูลผู้ใช้งาน...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 mt-10">
      <h1 className="text-3xl font-bold text-slate-800">ข้อมูลผู้ใช้งาน</h1>

      {/* ส่วนควบคุม: เลือกจำนวนแถวที่จะแสดง */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-1">
        <div className="flex items-center gap-2 text-sm text-slate-600">
          <span>แสดง</span>
          <select
            value={rowsPerPage}
            onChange={(e) => {
              setRowsPerPage(Number(e.target.value));
              setCurrentPage(1); // รีเซ็ตไปหน้าแรกเมื่อเปลี่ยนจำนวนแถว
            }}
            className="px-3 py-1.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-sky-500"
          >
            <option value={5}>5</option>
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
          </select>
          <span>รายการต่อหน้า</span>
        </div>

        <div className="text-sm text-slate-500">
          พบข้อมูลทั้งหมด {users?.length || 0} รายการ
        </div>
      </div>

      {/* ตารางข้อมูล */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        {/* เพิ่ม max-h-[450px] และ overflow-y-auto ตรงนี้เพื่อให้เกิด scrollbar แนวตั้ง */}
        <div className="overflow-x-auto max-h-[450px] overflow-y-auto relative">
          <table className="w-full text-left border-collapse">
            {/* Header (ตรึงหัวตารางด้วย sticky top-0) */}
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-slate-600 text-sm font-semibold">
              <tr>
                <th className="p-4 w-16 text-center bg-slate-50">รูป</th>
                <th className="p-4 bg-slate-50">Username</th>
                <th className="p-4 bg-slate-50">Email</th>
                <th className="p-4 bg-slate-50">แผนก</th>
                <th className="p-4 text-center bg-slate-50">สถานะ</th>
                <th className="p-4 text-center bg-slate-50">Role</th>
                <th className="p-4 text-center bg-slate-50">แก้ไข</th>
              </tr>
            </thead>

            {/* Body */}
            <tbody className="divide-y divide-slate-100 text-sm text-slate-700 bg-white">
              {users && users.length > 0 ? (
                // ตัดแบ่งข้อมูลตามหน้าที่เลือกด้วย .slice()
                users
                  .slice(
                    (currentPage - 1) * rowsPerPage,
                    currentPage * rowsPerPage,
                  )
                  .map((user) => {
                    const isEditable = canEditUser(user.roles);

                    return (
                      <tr
                        key={user.id}
                        className="hover:bg-slate-50/80 transition-colors"
                      >
                        {/* Profile Icon */}
                        <td className="p-4">
                          {user.avatar ? (
                            <img
                              src={user.avatar}
                              alt={user.name || "User Avatar"}
                              className="w-10 h-10 rounded-full object-cover"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center text-slate-500 font-bold">
                              {user.name?.charAt(0) ||
                                user.username?.charAt(0) ||
                                "U"}
                            </div>
                          )}
                        </td>

                        {/* Info */}
                        <td className="p-4 font-medium text-slate-900">
                          {user.username}
                        </td>
                        <td className="p-4 text-slate-500">{user.email}</td>
                        <td className="p-4 text-slate-500">
                          {user.department || "-"}
                        </td>

                        {/* Status Badge */}
                        <td className="p-4 text-center">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${
                              user.status === 1
                                ? "bg-emerald-50 text-emerald-600 border border-emerald-200"
                                : "bg-rose-50 text-rose-600 border border-rose-200"
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full mr-1.5 ${
                                user.status === 1
                                  ? "bg-emerald-500"
                                  : "bg-rose-500"
                              }`}
                            />
                            {user.status === 1 ? "ใช้งาน" : "ปิดใช้งาน"}
                          </span>
                        </td>

                        {/* Role Badge */}
                        <td className="p-4 text-center">
                          <span
                            className={`inline-block px-3 py-1 rounded-full text-xs font-semibold ${
                              user.roles === "SUPERUSER"
                                ? "bg-indigo-100 text-indigo-700 border border-indigo-200"
                                : user.roles === "ADMIN"
                                  ? "bg-purple-100 text-purple-700"
                                  : "bg-sky-100 text-sky-700"
                            }`}
                          >
                            {user.roles}
                          </span>
                        </td>

                        {/* ปุ่มแก้ไข */}
                        <td className="p-4 text-center">
                          {isEditable ? (
                            <button
                              onClick={() => handleOpenEdit(user)}
                              className="p-1.5 bg-amber-50 text-amber-600 hover:bg-amber-100 rounded-lg transition-colors border border-amber-200"
                              title="แก้ไขข้อมูล"
                            >
                              <Pencil size={16} />
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400 italic">
                              ไม่มีสิทธิ์
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
              ) : (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-400">
                    ไม่พบข้อมูลผู้ใช้งาน
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* ส่วนปุ่มเปลี่ยนหน้า (Pagination Footer) */}
        {users && users.length > 0 && (
          <div className="flex items-center justify-between p-4 border-t border-slate-100 bg-slate-50/50">
            <span className="text-sm text-slate-500">
              หน้าที่ {currentPage} จาก{" "}
              {Math.ceil(users.length / rowsPerPage) || 1}
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                disabled={currentPage === 1}
                className="px-3 py-1.5 text-sm rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                ก่อนหน้า
              </button>
              <button
                onClick={() =>
                  setCurrentPage((prev) =>
                    Math.min(prev + 1, Math.ceil(users.length / rowsPerPage)),
                  )
                }
                disabled={currentPage >= Math.ceil(users.length / rowsPerPage)}
                className="px-3 py-1.5 text-sm rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                ถัดไป
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 🟢 Dialog แก้ไขข้อมูลผู้ใช้งาน */}
      <Dialog
        header="แก้ไขข้อมูลผู้ใช้งาน"
        visible={showEditDialog}
        onHide={() => setShowEditDialog(false)}
        className="w-[90vw] max-w-lg"
      >
        <div className="space-y-4 pt-2">
          {/* Username */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Username
            </label>
            <input
              type="text"
              value={editFormData.username}
              onChange={(e) =>
                setEditFormData({ ...editFormData, username: e.target.value })
              }
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Email */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Email
            </label>
            <input
              type="email"
              value={editFormData.email}
              onChange={(e) =>
                setEditFormData({ ...editFormData, email: e.target.value })
              }
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Department */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              แผนก
            </label>
            <input
              type="text"
              value={editFormData.department}
              onChange={(e) =>
                setEditFormData({ ...editFormData, department: e.target.value })
              }
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Status */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              สถานะ
            </label>
            <select
              value={editFormData.status}
              onChange={(e) =>
                setEditFormData({
                  ...editFormData,
                  status: Number(e.target.value),
                })
              }
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value={1}>ใช้งาน</option>
              <option value={0}>ปิดใช้งาน</option>
            </select>
          </div>

          {/* Role */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Role (สิทธิ์การใช้งาน)
            </label>
            <select
              value={editFormData.roles}
              onChange={(e) =>
                setEditFormData({ ...editFormData, roles: e.target.value })
              }
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="USER">USER</option>
              <option value="SUPERUSER">SUPERUSER</option>
            </select>
          </div>

         


          {/* Action Buttons */}
          <div className="flex justify-end space-x-2 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowEditDialog(false)}
              className="px-4 py-2 border border-slate-200 rounded-lg text-slate-600 text-sm hover:bg-slate-50 transition-colors"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              onClick={handleSaveEdit}
              disabled={isSubmitting}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded-lg text-sm font-medium transition-colors"
            >
              {isSubmitting ? "กำลังบันทึก..." : "บันทึกการแก้ไข"}
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
