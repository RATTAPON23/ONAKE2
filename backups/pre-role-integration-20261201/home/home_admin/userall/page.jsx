"use client";

import { useEffect, useState } from "react";
import { getUsers, updateUserRole } from "@/app/service/userService";
import { getme } from "@/app/service/authService";
import { Pencil, Search } from "lucide-react";
import { Dialog } from "primereact/dialog";

export default function Page() {
  const [users, setUsers] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  // State สำหรับค้นหา
  const [searchTerm, setSearchTerm] = useState("");

  // State สำหรับ Dialog แก้ไข
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [editFormData, setEditFormData] = useState({
    id: "",
    username: "",
    email: "",
    department: "",
    status: 1,
    roles: "USER",
    permission_id: "",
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

  const handleOpenEdit = (userToEdit) => {
    setEditFormData({
      id: userToEdit.id,
      username: userToEdit.username || "",
      email: userToEdit.email || "",
      department: userToEdit.department || "",
      status: userToEdit.status ?? 1,
      roles: userToEdit.roles || "USER",
      permission_id: userToEdit.permission_id || "",
    });
    setShowEditDialog(true);
  };

  const handleSaveEdit = async () => {
    try {
      setIsSubmitting(true);
      
      // ✅ แก้ไขไวยากรณ์ editFormData.permission_id
      await updateUserRole(
        editFormData.id, 
        editFormData.roles, 
        editFormData.permission_id
      );

      setUsers((prevUsers) =>
        prevUsers.map((item) =>
          item.id === editFormData.id ? { ...item, ...editFormData } : item
        )
      );

      setShowEditDialog(false);
    } catch (error) {
      console.error("Failed to update user:", error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const canEditUser = (targetUserId) => {
    // ✅ เพิ่มการเช็ค SUPERUSER ให้มีสิทธิ์แก้ไขด้วย
    const isCurrentUserAdmin = ["ADMIN", "SUPERUSER"].includes(currentUser?.roles);
    const isNotSelf = targetUserId !== currentUser?.id;
    return isCurrentUserAdmin && isNotSelf;
  };

  // กรองรายชื่อผู้ใช้ตามคำค้นหา
  const filteredUsers = users.filter((user) => {
    const term = searchTerm.toLowerCase();
    const username = (user.username || "").toLowerCase();
    const email = (user.email || "").toLowerCase();
    const department = (user.department || "").toLowerCase();

    return (
      username.includes(term) ||
      email.includes(term) ||
      department.includes(term)
    );
  });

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
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="text-3xl font-bold text-slate-800">ข้อมูลผู้ใช้งาน</h1>

        {/* ช่องค้นหาผู้ใช้งาน */}
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
          <input
            type="text"
            placeholder="ค้นหา Username, Email, แผนก..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1); // Reset หน้ากลับไปที่หน้าแรกเมื่อค้นหา
            }}
            className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-sm"
          />
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden p-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <span>แสดง</span>
            <select
              value={rowsPerPage}
              onChange={(e) => {
                setRowsPerPage(Number(e.target.value));
                setCurrentPage(1);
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
            พบข้อมูลทั้งหมด {filteredUsers.length} รายการ
          </div>
        </div>

        {/* ตาราง */}
        <div className="overflow-x-auto">
          <div className="max-h-[450px] overflow-y-auto relative border border-slate-100 rounded-2xl">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-slate-600 text-sm font-semibold">
                <tr>
                  <th className="p-4 w-16 text-center">รูป</th>
                  <th className="p-4">Username</th>
                  <th className="p-4">Email</th>
                  <th className="p-4">แผนก</th>
                  <th className="p-4 text-center">สถานะ</th>
                  <th className="p-4 text-center">Role</th>
                  <th className="p-4 text-center">แก้ไข</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 text-sm text-slate-700 bg-white">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-8 text-slate-400">
                      ไม่พบข้อมูลผู้ใช้งานที่ค้นหา
                    </td>
                  </tr>
                ) : (
                  filteredUsers
                    .slice(
                      (currentPage - 1) * rowsPerPage,
                      currentPage * rowsPerPage
                    )
                    .map((user) => {
                      const isEditable = canEditUser(user.id);
                      const isSelf = user.id === currentUser?.id;

                      return (
                        <tr
                          key={user.id}
                          className="hover:bg-slate-50/80 transition-colors"
                        >
                          <td className="p-4">
                            {user.avatar ? (
                              <img
                                src={user.avatar}
                                alt={user.username || "User Avatar"}
                                className="w-10 h-10 rounded-full object-cover"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center text-slate-500 font-bold">
                                {user.username?.charAt(0) || "U"}
                              </div>
                            )}
                          </td>

                          <td className="p-4 font-medium text-slate-900">
                            {user.username}
                            {isSelf && (
                              <span className="ml-2 px-2 py-0.5 text-[10px] bg-amber-100 text-amber-700 rounded-full font-normal">
                                คุณ
                              </span>
                            )}
                          </td>
                          <td className="p-4 text-slate-500">{user.email}</td>
                          <td className="p-4 text-slate-500">
                            {user.department || "-"}
                          </td>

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
                                {isSelf ? "บัญชีของคุณ" : "ไม่มีสิทธิ์"}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* ส่วนปุ่มเปลี่ยนหน้า */}
        {filteredUsers.length > 0 && (
          <div className="flex items-center justify-between mt-4 px-2">
            <span className="text-sm text-slate-500">
              หน้าที่ {currentPage} จาก{" "}
              {Math.ceil(filteredUsers.length / rowsPerPage) || 1}
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                disabled={currentPage === 1}
                className="px-3 py-1.5 text-sm rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                ก่อนหน้า
              </button>
              <button
                onClick={() =>
                  setCurrentPage((prev) =>
                    Math.min(
                      prev + 1,
                      Math.ceil(filteredUsers.length / rowsPerPage)
                    )
                  )
                }
                disabled={
                  currentPage >= Math.ceil(filteredUsers.length / rowsPerPage)
                }
                className="px-3 py-1.5 text-sm rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                ถัดไป
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Dialog แก้ไขข้อมูลผู้ใช้งาน */}
      <Dialog
        header="แก้ไขข้อมูลผู้ใช้งาน"
        visible={showEditDialog}
        onHide={() => setShowEditDialog(false)}
        className="w-[90vw] max-w-lg"
      >
        <div className="space-y-4 pt-2">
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
              <option value="ADMIN">ADMIN</option>
              <option value="SUPERUSER">SUPERUSER</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              ให้สิทธิการแก้เพิ่มลบแก้ไขผู้บริหารและ ita
            </label>
            <select
              value={editFormData.permission_id}
              onChange={(e) =>
                setEditFormData({ ...editFormData, permission_id: e.target.value })
              }
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">-- เลือกสิทธิ์ --</option>
              <option value="1">ita</option>
              <option value="2">directors</option>
              <option value="3">All</option>
            </select>
          </div>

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
