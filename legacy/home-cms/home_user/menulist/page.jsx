"use client";

import React, { useState, useEffect, useRef } from "react";
import axiosCon from "@/app/config/axiosCon";
import { DataTable } from "primereact/datatable";
import { Column } from "primereact/column";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { Dropdown } from "primereact/dropdown";
import { Button } from "primereact/button";
import { Toast } from "primereact/toast";
import { ConfirmDialog, confirmDialog } from "primereact/confirmdialog";
import Link from "next/link";
import { decrypt } from "@/app/lib/crypto";
import { getme } from "@/app/service/authService";

export default function DocumentUserView() {
  const [activeTab, setActiveTab] = useState("list");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const toastRef = useRef(null);

  // 🏢 เก็บค่า group_department_id ของ User ที่ login อยู่
  const [userDepartmentId, setUserDepartmentId] = useState("");

  // 📂 เก็บรายการหัวข้อย่อยสำหรับ Dropdown
  const [subItemsList, setSubItemsList] = useState([]);

  const typeOptions = [
    { label: "ข่าวประชาสัมพันธ์", value: "ANNOUNCEMENT" },
    { label: "เอกสารดาวน์โหลด", value: "DOCUMENT" },
  ];

  const initialFormState = {
    id: null,
    title: "",
    description: "",
    file_url: "",
    type: "ANNOUNCEMENT",
    group_department_id: "",
    menuSubItemId: "",
    status: "PENDING", // บังคับเป็น PENDING เสมอสำหรับ User
    subItems: [],
  };

  const [formData, setFormData] = useState(initialFormState);

  // 1. ดึงข้อมูล MenuSubItem เฉพาะของแผนกตัวเองมาใส่ Dropdown ตอนโหลดหน้าจอ
  useEffect(() => {
    const fetchSubItems = async () => {
      try {
        const response = await axiosCon.get('/web/sub-items'); 
        let rawData = response.data;
        
        if (rawData && typeof rawData === "object" && rawData.data) {
          rawData = rawData.data;
        }

        let decryptedData = rawData;
        if (typeof rawData === "string" && rawData.trim() !== "") {
          try {
            const decryptedResult = await decrypt(rawData);
            decryptedData = typeof decryptedResult === "string" ? JSON.parse(decryptedResult) : decryptedResult;
          } catch (e) {
            decryptedData = [];
          }
        }

        const subItemsArray = Array.isArray(decryptedData) ? decryptedData : (decryptedData?.data || []);

        const formattedItems = subItemsArray.map((sub) => ({
          label: sub.subtitle,
          value: sub.id,
        }));

        setSubItemsList(formattedItems);
      } catch (error) {
        console.error("Error fetching sub items:", error);
        setSubItemsList([]);
      }
    };

    fetchSubItems();
  }, []);

  // 🔍 ฟังก์ชันดึงข้อมูลผู้ใช้ปัจจุบันผ่าน getme()
  const fetchUserData = async () => {
    try {
      const res = await getme();
      const userData = res?.data || res;
      const deptId = userData?.group_department_id || "";

      if (deptId) {
        setUserDepartmentId(deptId);
        setFormData((prev) => ({
          ...prev,
          group_department_id: deptId,
        }));
        return deptId;
      }
    } catch (e) {
      console.error("Error fetching user data from getme():", e);
    }
    return "";
  };

  useEffect(() => {
    fetchUserData();
    fetchItems();
  }, []);

  const fetchItems = async () => {
    try {
      setLoading(true);
      const response = await axiosCon.get("/settings/documents");

      let rawData = response.data;

      if (rawData && typeof rawData === "object" && rawData.data) {
        rawData = rawData.data;
      }

      let decryptedData = rawData;

      if (typeof rawData === "string" && rawData.trim() !== "") {
        try {
          const decryptedResult = await decrypt(rawData);
          decryptedData =
            typeof decryptedResult === "string"
              ? JSON.parse(decryptedResult)
              : decryptedResult;
        } catch (decryptError) {
          console.error("Decryption error:", decryptError);
          decryptedData = [];
        }
      }

      if (Array.isArray(decryptedData)) {
        setItems(decryptedData);
      } else if (decryptedData && Array.isArray(decryptedData.data)) {
        setItems(decryptedData.data);
      } else {
        setItems([]);
      }
    } catch (error) {
      console.error("Fetch items error:", error);
      toastRef.current?.show({
        severity: "error",
        summary: "ผิดพลาด",
        detail: "ไม่สามารถโหลดหรือถอดรหัสข้อมูลรายการได้",
        life: 3000,
      });
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setFormData({
      ...initialFormState,
      group_department_id: userDepartmentId,
      status: "PENDING",
      menuSubItemId: "",
      subItems: [],
    });
  };

  const handleAddNew = async () => {
    const latestDeptId = await fetchUserData();

    setFormData({
      ...initialFormState,
      group_department_id: latestDeptId || userDepartmentId,
      status: "PENDING",
      menuSubItemId: "",
      subItems: [],
    });
    setActiveTab("form");
  };

  const handleEdit = (item) => {
    setFormData({
      id: item.id,
      title: item.title || "",
      description: item.description || "",
      file_url: item.file_url || "",
      type: item.type || "ANNOUNCEMENT",
      group_department_id: item.group_department_id || userDepartmentId,
      status: "PENDING", // บังคับให้เป็น PENDING เสมอเมื่อ User แก้ไข เพื่อส่งตรวจใหม่
      menuSubItemId: item.menuSubItemId || item.menu_sub_item_id || "",
      subItems: item.subItems
        ? item.subItems.map((sub) => ({
            subtitle: sub.subtitle,
            detail: sub.detail || "",
          }))
        : [],
    });
    setActiveTab("form");
  };

  const handleAddSubItem = () => {
    setFormData({
      ...formData,
      subItems: [...formData.subItems, { subtitle: "", detail: "" }],
    });
  };

  const handleRemoveSubItem = (index) => {
    const updatedSubItems = formData.subItems.filter((_, i) => i !== index);
    setFormData({ ...formData, subItems: updatedSubItems });
  };

  const handleSubItemChange = (index, field, value) => {
    const updatedSubItems = [...formData.subItems];
    updatedSubItems[index][field] = value;
    setFormData({ ...formData, subItems: updatedSubItems });
  };

  const handleSave = async (e) => {
    e.preventDefault();

    if (!formData.title.trim()) {
      toastRef.current?.show({
        severity: "error",
        summary: "แจ้งเตือน",
        detail: "กรุณากรอกหัวข้อเอกสาร/ข่าวสาร",
        life: 3000,
      });
      return;
    }

    if (!formData.menuSubItemId) {
      toastRef.current?.show({
        severity: "error",
        summary: "แจ้งเตือน",
        detail: "กรุณาเลือกหัวข้อย่อยที่ต้องการ",
        life: 3000,
      });
      return;
    }

    try {
      setSaving(true);

      const payload = {
        title: formData.title,
        description: formData.description,
        file_url: formData.file_url,
        type: formData.type,
        group_department_id: Number(
          formData.group_department_id || userDepartmentId
        ),
        menuSubItemId: Number(formData.menuSubItemId),
        status: "PENDING", // บังคับส่งสถานะ PENDING เสมอ
        subItems: formData.subItems,
      };

      if (formData.id) {
        await axiosCon.put(`/settings/documents/${formData.id}`, payload);
        toastRef.current?.show({
          severity: "success",
          summary: "สำเร็จ",
          detail: "อัปเดตข้อมูลและส่งรอตรวจสอบเรียบร้อยแล้ว",
          life: 3000,
        });
      } else {
        await axiosCon.post("/settings/documents", payload);
        toastRef.current?.show({
          severity: "success",
          summary: "สำเร็จ",
          detail: "เพิ่มข้อมูลรายการและส่งรอตรวจสอบเรียบร้อยแล้ว",
          life: 3000,
        });
      }

      fetchItems();
      resetForm();
      setActiveTab("list");
    } catch (error) {
      console.error("Save error:", error);
      toastRef.current?.show({
        severity: "error",
        summary: "ผิดพลาด",
        detail: "ไม่สามารถบันทึกข้อมูลได้",
        life: 3000,
      });
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (item) => {
    confirmDialog({
      message: `คุณต้องการลบรายการ "${item.title}" ใช่หรือไม่?`,
      header: "ยืนยันการลบข้อมูล",
      icon: "pi pi-exclamation-triangle",
      acceptClassName: "p-button-danger text-xs",
      rejectClassName: "p-button-text text-xs",
      acceptLabel: "ลบข้อมูล",
      rejectLabel: "ยกเลิก",
      accept: () => handleDelete(item.id),
    });
  };

  const handleDelete = async (id) => {
    try {
      await axiosCon.delete(`/settings/documents/${id}`);
      toastRef.current?.show({
        severity: "success",
        summary: "สำเร็จ",
        detail: "ลบรายการเรียบร้อยแล้ว",
        life: 3000,
      });

      if (formData.id === id) {
        resetForm();
      }
      fetchItems();
    } catch (error) {
      console.error("Delete error:", error);
      toastRef.current?.show({
        severity: "error",
        summary: "ผิดพลาด",
        detail: "ไม่สามารถลบข้อมูลได้",
        life: 3000,
      });
    }
  };

  const typeBodyTemplate = (rowData) => {
    const isAnnouncement = rowData.type === "ANNOUNCEMENT";
    return (
      <span
        className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
          isAnnouncement
            ? "bg-blue-100 text-blue-700"
            : "bg-emerald-100 text-emerald-700"
        }`}
      >
        {isAnnouncement ? "ข่าวประชาสัมพันธ์" : "เอกสารดาวน์โหลด"}
      </span>
    );
  };

  const statusBodyTemplate = (rowData) => {
    let badgeClass = "bg-orange-100 text-orange-700";
    let textLabel = "⏳ รอตรวจสอบ";

    if (rowData.status === "ACTIVE") {
      badgeClass = "bg-green-100 text-green-700";
      textLabel = "✅ เผยแพร่แล้ว";
    } else if (rowData.status === "DRAFT") {
      badgeClass = "bg-amber-100 text-amber-700";
      textLabel = "📝 ฉบับร่าง";
    } else if (rowData.status === "INACTIVE") {
      badgeClass = "bg-red-100 text-red-700";
      textLabel = "❌ ปิดใช้งาน";
    }

    return (
      <span
        className={`px-2.5 py-1 rounded-full text-[10px] font-medium ${badgeClass}`}
      >
        {textLabel}
      </span>
    );
  };

  const actionBodyTemplate = (rowData) => (
    <div className="flex gap-1 justify-center items-center">
      <Link href={`/other/dataitem/${rowData.id}`}>
        <Button
          icon="pi pi-eye"
          className="p-button-rounded p-button-text p-button-info p-button-sm"
          tooltip="ดูรายละเอียด"
          tooltipOptions={{ position: "top" }}
        />
      </Link>
      <Button
        icon="pi pi-pencil"
        className="p-button-rounded p-button-text p-button-warning p-button-sm"
        onClick={() => handleEdit(rowData)}
        tooltip="แก้ไข"
        tooltipOptions={{ position: "top" }}
      />
      <Button
        icon="pi pi-trash"
        className="p-button-rounded p-button-text p-button-danger p-button-sm"
        onClick={() => confirmDelete(rowData)}
        tooltip="ลบ"
        tooltipOptions={{ position: "top" }}
      />
    </div>
  );

  return (
    <div className="w-full bg-white rounded-lg p-5 shadow-sm border border-slate-200 mt-20">
      <Toast ref={toastRef} />
      <ConfirmDialog />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 mb-5 border-b border-slate-200">
        <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200 w-fit">
          <button
            type="button"
            onClick={() => setActiveTab("list")}
            className={`flex items-center gap-2 px-4 py-1.5 rounded-md text-xs font-semibold transition-all ${
              activeTab === "list"
                ? "bg-white text-blue-600 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <i className="pi pi-list"></i>
            รายการเอกสาร/ข่าวสารของคุณ
          </button>

          <button
            type="button"
            onClick={handleAddNew}
            className={`flex items-center gap-2 px-4 py-1.5 rounded-md text-xs font-semibold transition-all ${
              activeTab === "form"
                ? "bg-white text-blue-600 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <i className={formData.id ? "pi pi-pencil" : "pi pi-plus"}></i>
            {formData.id ? "แก้ไขเอกสาร/ข่าวสาร" : "เพิ่มเอกสาร/ข่าวสารใหม่"}
          </button>
        </div>

        {activeTab === "list" && (
          <Button
            label="รีเฟรชข้อมูล"
            icon="pi pi-refresh"
            className="p-button-outlined p-button-secondary text-xs"
            onClick={fetchItems}
            loading={loading}
          />
        )}
      </div>

      {activeTab === "list" && (
        <div>
          <DataTable
            value={Array.isArray(items) ? items : []}
            loading={loading}
            paginator
            rows={10}
            rowsPerPageOptions={[5, 10, 20, 50]}
            stripedRows
            scrollable
            emptyMessage="ไม่พบข้อมูลเอกสารหรือข่าวประชาสัมพันธ์"
            className="text-xs p-datatable-sm"
          >
            <Column
              field="id"
              header="ID"
              sortable
              style={{ width: "60px", textAlign: "center" }}
            />
            <Column field="title" header="หัวข้อ (Title)" sortable />
            <Column field="description" header="รายละเอียด (Description)" />
            <Column field="username" header="ผู้สร้าง" />
            <Column field="group_department_name" header="กลุ่มงาน" sortable />
            <Column
              field="type"
              header="ประเภท"
              body={typeBodyTemplate}
              style={{ width: "130px", textAlign: "center" }}
            />
            <Column
              field="status"
              header="สถานะ"
              body={statusBodyTemplate}
              style={{ width: "120px", textAlign: "center" }}
            />
            <Column
              header="การจัดการ"
              body={actionBodyTemplate}
              style={{ width: "130px", textAlign: "center" }}
            />
          </DataTable>
        </div>
      )}

      {activeTab === "form" && (
        <div className="max-w-3xl mx-auto py-2">
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-800">
              {formData.id
                ? "✏️ แก้ไขข้อมูลเอกสาร/ข่าวสาร"
                : "➕ เพิ่มเอกสาร/ข่าวสารใหม่"}
            </h3>
            <p className="text-xs text-slate-500">
              ระบบดึงรหัสกลุ่มแผนกและกำหนดสถานะ <span className="text-orange-600 font-semibold">"รอตรวจสอบ"</span> ให้อัตโนมัติ
            </p>
          </div>

          <form onSubmit={handleSave} className="space-y-4 text-xs">
            {/* 💡 เลือกหัวข้อย่อย (MenuSubItem) */}
            <div>
              <label className="font-semibold block mb-1 text-slate-700">
                หัวข้อย่อยที่ต้องการ <span className="text-red-500">*</span>
              </label>
              <Dropdown
                value={formData.menuSubItemId}
                options={subItemsList}
                onChange={(e) => setFormData({ ...formData, menuSubItemId: e.value })}
                className="w-full text-xs"
                placeholder="-- กรุณาเลือกหัวข้อย่อย --"
                required
              />
            </div>

            {/* 🟢 จัดเรียงหัวข้อหลัก และ ประเภทข้อมูล ให้อยู่ข้างกัน */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="font-semibold block mb-1 text-slate-700">
                  หัวข้อหลัก (Title) <span className="text-red-500">*</span>
                </label>
                <InputText
                  value={formData.title}
                  onChange={(e) =>
                    setFormData({ ...formData, title: e.target.value })
                  }
                  className="w-full text-xs"
                  placeholder="กรอกหัวข้อเอกสารหรือข่าวประชาสัมพันธ์"
                  required
                />
              </div>

              <div>
                <label className="font-semibold block mb-1 text-slate-700">
                  ประเภทข้อมูล
                </label>
                <Dropdown
                  value={formData.type}
                  options={typeOptions}
                  onChange={(e) => setFormData({ ...formData, type: e.value })}
                  className="w-full text-xs"
                  placeholder="เลือกประเภทข้อมูล"
                />
              </div>
            </div>

            {/* 🟢 สถานะเอกสาร (ล็อกค่าเป็น PENDING) และ รหัสกลุ่มแผนก ให้อยู่ข้างกัน */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="font-semibold block mb-1 text-slate-700">
                  สถานะเอกสาร (Status) <span className="text-orange-500">* (กำหนดอัตโนมัติ)</span>
                </label>
                <InputText
                  value="⏳ รอตรวจสอบ (PENDING)"
                  disabled
                  className="w-full text-xs bg-slate-100 text-orange-600 font-semibold cursor-not-allowed"
                />
              </div>

              <div>
                <label className="font-semibold block mb-1 text-slate-700">
                  รหัสกลุ่มแผนก (จากข้อมูล User)
                </label>
                <InputText
                  value={`แผนก / กลุ่มงาน ID: ${
                    formData.group_department_id ||
                    userDepartmentId ||
                    "กำลังโหลด..."
                  }`}
                  disabled
                  className="w-full text-xs bg-slate-100 text-slate-600 font-semibold cursor-not-allowed"
                />
              </div>
            </div>

            {/* 🟢 ขยายรายละเอียดภาพรวม (Description) ให้กว้างและสูงขึ้น */}
            <div>
              <label className="font-semibold block mb-1 text-slate-700">
                รายละเอียดภาพรวม (Description)
              </label>
              <InputTextarea
                value={formData.description}
                onChange={(e) =>
                  setFormData({ ...formData, description: e.target.value })
                }
                rows={5}
                className="w-full text-xs p-3"
                placeholder="กรอกรายละเอียดภาพรวมของเอกสารหรือข่าวสาร..."
                autoResize
              />
            </div>

            <div className="border border-slate-200 p-4 rounded-lg bg-slate-50 space-y-3">
              <div className="flex justify-between items-center">
                <label className="font-bold text-slate-700 flex items-center gap-1">
                  <i className="pi pi-list-check text-blue-600"></i> หัวข้อรอง /
                  ประเด็นย่อย (Sub-Items)
                </label>
                <Button
                  type="button"
                  label="เพิ่มหัวข้อรอง"
                  icon="pi pi-plus"
                  className="p-button-sm p-button-outlined text-xs py-1 px-2"
                  onClick={handleAddSubItem}
                />
              </div>

              {formData.subItems.length === 0 ? (
                <p className="text-slate-400 text-center py-2 italic text-[11px]">
                  ยังไม่มีหัวข้อรอง กดปุ่ม "เพิ่มหัวข้อรอง" ด้านบนเพื่อเพิ่มข้อมูล
                </p>
              ) : (
                formData.subItems.map((sub, index) => (
                  <div
                    key={index}
                    className="flex gap-2 items-start bg-white p-3 rounded border border-slate-200 shadow-xs"
                  >
                    <div className="flex-1 space-y-2">
                      <InputText
                        value={sub.subtitle}
                        onChange={(e) =>
                          handleSubItemChange(index, "subtitle", e.target.value)
                        }
                        placeholder={`ชื่อหัวข้อรองที่ ${index + 1}`}
                        className="w-full text-xs"
                      />
                      <InputTextarea
                        value={sub.detail}
                        onChange={(e) =>
                          handleSubItemChange(index, "detail", e.target.value)
                        }
                        placeholder="รายละเอียดของหัวข้อรอง (ถ้ามี)"
                        rows={2}
                        className="w-full text-xs"
                        autoResize
                      />
                    </div>
                    <Button
                      type="button"
                      icon="pi pi-trash"
                      className="p-button-danger p-button-text p-button-sm"
                      onClick={() => handleRemoveSubItem(index)}
                      tooltip="ลบหัวข้อนี้"
                    />
                  </div>
                ))
              )}
            </div>

            <div>
              <label className="font-semibold block mb-1 text-slate-700">
                ลิงก์ไฟล์เอกสาร (File URL)
              </label>
              <InputText
                value={formData.file_url}
                onChange={(e) =>
                  setFormData({ ...formData, file_url: e.target.value })
                }
                className="w-full text-xs"
                placeholder="https://example.com/files/document.pdf"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <Button
                type="button"
                label="ยกเลิก"
                icon="pi pi-times"
                className="p-button-text p-button-secondary text-xs"
                onClick={() => {
                  resetForm();
                  setActiveTab("list");
                }}
                disabled={saving}
              />
              <Button
                type="submit"
                label="บันทึกข้อมูลและส่งตรวจสอบ"
                icon="pi pi-check"
                className="p-button-primary text-xs"
                loading={saving}
              />
            </div>
          </form>
        </div>
      )}
    </div>
  );
}