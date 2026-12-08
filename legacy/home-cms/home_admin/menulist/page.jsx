"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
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

// 📌 ย้าย Options และ Initial State ออกนอก Component เพื่อป้องกันการสร้างใหม่ทุกครั้งที่ Re-render
const TYPE_OPTIONS = [
  { label: "ข่าวประชาสัมพันธ์", value: "ANNOUNCEMENT" },
  { label: "เอกสารดาวน์โหลด", value: "DOCUMENT" },
  { label: "บทความ", value: "ARTICLE" },
];

const STATUS_OPTIONS = [
  { label: "⏳ รอตรวจสอบ (PENDING)", value: "PENDING" },
  { label: "✅ เผยแพร่แล้ว (ACTIVE)", value: "ACTIVE" },
  { label: "📝 ฉบับร่าง (DRAFT)", value: "DRAFT" },
  { label: "❌ ปิดใช้งาน (INACTIVE)", value: "INACTIVE" },
];

const INITIAL_FORM_STATE = {
  id: null,
  title: "",
  description: "",
  image_url: "",
  file_url: "",
  type: "ANNOUNCEMENT",
  group_department_id: "",
  menuSubItemId: "",
  status: "PENDING",
  subItems: [],
};

export default function DocumentUserView() {
  const [activeTab, setActiveTab] = useState("list");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // 📁 State สำหรับเก็บไฟล์ที่รอส่งตอนกดบันทึก
  const [imageFile, setImageFile] = useState(null);
  const [documentFile, setDocumentFile] = useState(null);

  // 🖼️ State สำหรับแสดงตัวอย่างรูปภาพก่อนบันทึก
  const [imagePreview, setImagePreview] = useState("");

  const toastRef = useRef(null);
  const imageInputRef = useRef(null);
  const fileInputRef = useRef(null);

  // 🏢 เก็บค่า group_department_id ของ User ที่ login อยู่
  const [userDepartmentId, setUserDepartmentId] = useState("");

  // 📂 เก็บรายการหัวข้อย่อยสำหรับ Dropdown
  const [subItemsList, setSubItemsList] = useState([]);

  const [formData, setFormData] = useState(INITIAL_FORM_STATE);

  // 🧹 คืน Memory ลบ Blob URL เมื่อ Unmount หรือเปลี่ยน Preview
  useEffect(() => {
    return () => {
      if (imagePreview && imagePreview.startsWith("blob:")) {
        URL.revokeObjectURL(imagePreview);
      }
    };
  }, [imagePreview]);

  // 1. ดึงข้อมูล MenuSubItem มาใส่ Dropdown ตอนโหลดหน้าจอ
  useEffect(() => {
    const fetchSubItems = async () => {
      try {
        const response = await axiosCon.get("/web/sub-items");
        const rawData = response.data;
        const subItemsData = Array.isArray(rawData) ? rawData : rawData?.data || [];

        const formattedItems = subItemsData.map((sub) => ({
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
  const fetchUserData = useCallback(async () => {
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
  }, []);

  // 🔍 โหลดรายการเอกสาร
  const fetchItems = useCallback(async () => {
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
  }, []);

  // โหลดข้อมูลเมื่อ Component ถูกแสดงผลครั้งแรก
  useEffect(() => {
    fetchUserData();
    fetchItems();
  }, [fetchUserData, fetchItems]);

  // 🔄 ล้างฟอร์ม + ลบ Memory ของ Blob URL
  const resetForm = useCallback(() => {
    setFormData({
      ...INITIAL_FORM_STATE,
      group_department_id: userDepartmentId,
      status: "PENDING",
      menuSubItemId: "",
      subItems: [],
    });
    setImageFile(null);
    setDocumentFile(null);
    setImagePreview((prev) => {
      if (prev && prev.startsWith("blob:")) {
        URL.revokeObjectURL(prev);
      }
      return "";
    });
    if (imageInputRef.current) imageInputRef.current.value = "";
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [userDepartmentId]);

  // ⚡ กดปุ่มเพิ่มข้อมูลใหม่ (ไม่ยิง API ซ้ำ ใช้ deptId เดิม)
  const handleAddNew = useCallback(() => {
    resetForm();
    setActiveTab("form");
  }, [resetForm]);

  const handleEdit = useCallback(
    (item) => {
      setFormData({
        id: item.id,
        title: item.title || "",
        description: item.description || "",
        image_url: item.image_url || "",
        file_url: item.file_url || "",
        type: item.type || "ANNOUNCEMENT",
        group_department_id: item.group_department_id || userDepartmentId,
        status: item.status || "PENDING",
        menuSubItemId: item.menuSubItemId || item.menu_sub_item_id || "",
        subItems: item.subItems
          ? item.subItems.map((sub) => ({
              subtitle: sub.subtitle || "",
              detail: sub.detail || "",
            }))
          : [],
      });
      setImageFile(null);
      setDocumentFile(null);
      setImagePreview((prev) => {
        if (prev && prev.startsWith("blob:")) {
          URL.revokeObjectURL(prev);
        }
        return item.image_url || "";
      });
      setActiveTab("form");
    },
    [userDepartmentId]
  );

  // 🖼️ เลือกรูปภาพ + จัดการ Memory leak
  const handleImageChange = useCallback((e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImageFile(file);
    setImagePreview((prev) => {
      if (prev && prev.startsWith("blob:")) {
        URL.revokeObjectURL(prev);
      }
      return URL.createObjectURL(file);
    });
  }, []);

  // 📄 จัดการเมื่อผู้ใช้เลือกเอกสาร
  const handleDocumentChange = useCallback((e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setDocumentFile(file);
  }, []);

  const handleAddSubItem = useCallback(() => {
    setFormData((prev) => ({
      ...prev,
      subItems: [...prev.subItems, { subtitle: "", detail: "" }],
    }));
  }, []);

  const handleRemoveSubItem = useCallback((index) => {
    setFormData((prev) => ({
      ...prev,
      subItems: prev.subItems.filter((_, i) => i !== index),
    }));
  }, []);

  const handleSubItemChange = useCallback((index, field, value) => {
    setFormData((prev) => {
      const updatedSubItems = [...prev.subItems];
      updatedSubItems[index] = { ...updatedSubItems[index], [field]: value };
      return { ...prev, subItems: updatedSubItems };
    });
  }, []);

  // 💾 บันทึกข้อมูล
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

      const postData = new FormData();
      postData.append("title", formData.title);
      postData.append("description", formData.description || "");
      postData.append("type", formData.type);
      postData.append(
        "group_department_id",
        String(formData.group_department_id || userDepartmentId)
      );
      postData.append("menuSubItemId", String(formData.menuSubItemId));
      postData.append("status", formData.status);
      postData.append("subItems", JSON.stringify(formData.subItems || []));

      if (imageFile) {
        postData.append("image", imageFile);
      } else {
        postData.append("image_url", formData.image_url || "");
      }

      if (documentFile) {
        postData.append("file", documentFile);
      } else {
        postData.append("file_url", formData.file_url || "");
      }

      const config = {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      };

      if (formData.id) {
        await axiosCon.put(`/settings/documents/${formData.id}`, postData, config);
        toastRef.current?.show({
          severity: "success",
          summary: "สำเร็จ",
          detail: "อัปเดตข้อมูลและไฟล์เรียบร้อยแล้ว",
          life: 3000,
        });
      } else {
        await axiosCon.post("/settings/documents", postData, config);
        toastRef.current?.show({
          severity: "success",
          summary: "สำเร็จ",
          detail: "เพิ่มข้อมูลรายการและไฟล์เรียบร้อยแล้ว",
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
        detail: "ไม่สามารถบันทึกข้อมูลและไฟล์ได้",
        life: 3000,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = useCallback(
    async (id) => {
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
    },
    [formData.id, fetchItems, resetForm]
  );

  const confirmDelete = useCallback(
    (item) => {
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
    },
    [handleDelete]
  );

  // 🚀 Memoize Table Cell Renderers ป้องกันการสร้างฟังก์ชันใหม่เมื่อกรอก Form
  const typeBodyTemplate = useCallback((rowData) => {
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
  }, []);

  const statusBodyTemplate = useCallback((rowData) => {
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
  }, []);

  const actionBodyTemplate = useCallback(
    (rowData) => (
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
    ),
    [handleEdit, confirmDelete]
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
              ระบบดึงรหัสกลุ่มแผนกจากข้อมูล User ของคุณให้อัตโนมัติ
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
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, menuSubItemId: e.value }))
                }
                className="w-full text-xs"
                placeholder="-- กรุณาเลือกหัวข้อย่อย --"
                required
              />
            </div>

            {/* 🟢 หัวข้อหลัก และ ประเภทข้อมูล */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="font-semibold block mb-1 text-slate-700">
                  หัวข้อหลัก (Title) <span className="text-red-500">*</span>
                </label>
                <InputText
                  value={formData.title}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, title: e.target.value }))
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
                  options={TYPE_OPTIONS}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, type: e.value }))
                  }
                  className="w-full text-xs"
                  placeholder="เลือกประเภทข้อมูล"
                />
              </div>
            </div>

            {/* 🟢 สถานะเอกสาร และ รหัสกลุ่มแผนก */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="font-semibold block mb-1 text-slate-700">
                  สถานะเอกสาร (Status) <span className="text-red-500">*</span>
                </label>
                <Dropdown
                  value={formData.status}
                  options={STATUS_OPTIONS}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, status: e.value }))
                  }
                  className="w-full text-xs"
                  placeholder="เลือกสถานะ"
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

            {/* 🖼️ เลือกรูปภาพปก / รูปประกอบ */}
            <div className="p-4 border border-slate-200 rounded-lg bg-slate-50 space-y-3">
              <label className="font-semibold block text-slate-700 flex items-center gap-1.5">
                <i className="pi pi-image text-blue-600"></i>
                รูปภาพประกอบ / รูปปก (Image Upload)
              </label>

              <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
                <input
                  type="file"
                  ref={imageInputRef}
                  onChange={handleImageChange}
                  accept="image/*"
                  className="hidden"
                />

                <Button
                  type="button"
                  label="เลือกรูปภาพ"
                  icon="pi pi-upload"
                  className="p-button-outlined p-button-info text-xs py-1.5"
                  onClick={() => imageInputRef.current?.click()}
                />

                <span className="text-slate-500 text-[11px] truncate">
                  {imageFile
                    ? `เลือกไฟล์แล้ว: ${imageFile.name}`
                    : formData.image_url
                    ? `ใช้รูปเดิม: ${formData.image_url}`
                    : "ยังไม่ได้เลือกรูปภาพ"}
                </span>
              </div>

              {/* Preview รูปภาพตัวอย่าง */}
              {imagePreview && (
                <div className="relative w-full max-w-xs mt-2 border border-slate-300 rounded-lg overflow-hidden bg-white">
                  <img
                    src={imagePreview}
                    alt="Preview"
                    className="w-full h-40 object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                  <div className="p-2 flex justify-between items-center bg-slate-800/80 text-white text-[11px]">
                    <span className="truncate max-w-[200px]">
                      {imageFile ? imageFile.name : formData.image_url}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setImageFile(null);
                        setImagePreview((prev) => {
                          if (prev && prev.startsWith("blob:")) {
                            URL.revokeObjectURL(prev);
                          }
                          return "";
                        });
                        setFormData((prev) => ({ ...prev, image_url: "" }));
                        if (imageInputRef.current)
                          imageInputRef.current.value = "";
                      }}
                      className="text-red-400 hover:text-red-200 font-semibold ml-2"
                    >
                      ยกเลิกรูปนี้
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 📄 เลือกไฟล์เอกสารแนบ */}
            <div className="p-4 border border-slate-200 rounded-lg bg-slate-50 space-y-3">
              <label className="font-semibold block text-slate-700 flex items-center gap-1.5">
                <i className="pi pi-file text-emerald-600"></i>
                ไฟล์เอกสารแนบ (Document Upload)
              </label>

              <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleDocumentChange}
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar"
                  className="hidden"
                />

                <Button
                  type="button"
                  label="เลือกไฟล์เอกสาร"
                  icon="pi pi-file-import"
                  className="p-button-outlined p-button-emerald text-xs py-1.5"
                  onClick={() => fileInputRef.current?.click()}
                />

                <span className="text-slate-500 text-[11px] truncate">
                  {documentFile
                    ? `เลือกไฟล์แล้ว: ${documentFile.name}`
                    : formData.file_url
                    ? `ใช้ไฟล์เดิม: ${formData.file_url}`
                    : "ยังไม่ได้เลือกไฟล์เอกสาร"}
                </span>
              </div>

              {/* แสดงชื่อไฟล์เอกสารที่เลือกไว้ */}
              {(documentFile || formData.file_url) && (
                <div className="flex items-center justify-between p-2.5 bg-white border border-slate-200 rounded-md text-xs">
                  <div className="flex items-center gap-2 truncate">
                    <i className="pi pi-file-pdf text-red-500 text-base"></i>
                    <span className="truncate text-slate-700">
                      {documentFile ? documentFile.name : formData.file_url}
                    </span>
                  </div>
                  <Button
                    type="button"
                    icon="pi pi-times"
                    className="p-button-text p-button-danger p-button-sm py-0"
                    onClick={() => {
                      setDocumentFile(null);
                      setFormData((prev) => ({ ...prev, file_url: "" }));
                      if (fileInputRef.current)
                        fileInputRef.current.value = "";
                    }}
                    tooltip="ยกเลิกไฟล์นี้"
                  />
                </div>
              )}
            </div>

            {/* 🟢 รายละเอียดภาพรวม (Description) */}
            <div>
              <label className="font-semibold block mb-1 text-slate-700">
                รายละเอียดภาพรวม (Description)
              </label>
              <InputTextarea
                value={formData.description}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    description: e.target.value,
                  }))
                }
                rows={5}
                className="w-full text-xs p-3"
                placeholder="กรอกรายละเอียดภาพรวมของเอกสารหรือข่าวสาร..."
                autoResize
              />
            </div>

            {/* 🟢 หัวข้อรอง / ประเด็นย่อย (Sub-Items) */}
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
                label="บันทึกข้อมูล"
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