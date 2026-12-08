"use client";

import { useEffect, useState, useRef, useMemo } from "react";
import axios from "../../../config/axiosCon";
import { Button } from "primereact/button";
import { InputText } from "primereact/inputtext";
import { DataTable } from "primereact/datatable";
import { Column } from "primereact/column";
import { InputTextarea } from "primereact/inputtextarea";
import { Dropdown } from "primereact/dropdown";
import { FileUpload } from "primereact/fileupload";
import { Dialog } from "primereact/dialog";
import Swal from "sweetalert2";
import { useQuery } from "@tanstack/react-query";
import { decrypt } from "@/app/lib/crypto";

const INITIAL_FORM_STATE = {
  id: "",
  name: "",
  description: "",
  route: "",
  version: "",
  status: "ใช้งาน",
  type: "",
  image: "",
};

const STATUS_OPTIONS = [
  { label: "ใช้งาน", value: "ใช้งาน" },
  { label: "ไม่ได้ใช้งาน", value: "ไม่ได้ใช้งาน" },
  { label: "กำลังพัฒนา", value: "กำลังพัฒนา" },
];

export default function ProgramPage() {
  const [globalFilter, setGlobalFilter] = useState("");
  const [visibleView, setVisibleView] = useState(false);
  const [visibleEdit, setVisibleEdit] = useState(false);
  const [visibleAdd, setVisibleAdd] = useState(false);
  const [selectedProgram, setSelectedProgram] = useState(null);
  
  const [imageFile, setImageFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileUploadRef = useRef(null);

  const [formData, setFormData] = useState(INITIAL_FORM_STATE);

  // จัดการการเกิด Memory Leak จาก URL.createObjectURL
  useEffect(() => {
    if (!imageFile) {
      setPreviewUrl("");
      return;
    }
    if (typeof imageFile === "string") {
      setPreviewUrl(imageFile);
      return;
    }
    const objectUrl = URL.createObjectURL(imageFile);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [imageFile]);

  const resetForm = () => {
    setFormData(INITIAL_FORM_STATE);
    setImageFile(null);
    if (fileUploadRef.current) {
      fileUploadRef.current.clear();
    }
  };

  const handleRemoveImage = () => {
    setImageFile(null);
    if (fileUploadRef.current) {
      fileUploadRef.current.clear();
    }
  };

  const fetchProgram = async () => {
    try {
      const res = await axios.get("/applicationcon");
      const decrypted = await decrypt(res.data?.data);

      let result = decrypted;
      if (typeof decrypted === "string") {
        try {
          result = JSON.parse(decrypted);
        } catch (parseError) {
          console.error("JSON parse error:", parseError);
          return [];
        }
      }
      return Array.isArray(result) ? result : [];
    } catch (error) {
      console.error("Fetch program error:", error);
      return [];
    }
  };

  const { data: programs = [], isLoading, refetch } = useQuery({
    queryKey: ["programs"],
    queryFn: fetchProgram,
  });

  const saveProgram = async () => {
    const missing = [];
    if (!formData.name.trim()) missing.push("ชื่อโปรแกรม");
    if (!formData.description.trim()) missing.push("คำอธิบายโปรแกรม");
    if (!formData.route.trim()) missing.push("ลิงก์ที่ใช้งาน");
    if (!formData.version.trim()) missing.push("เวอร์ชัน");
    if (!formData.type.trim()) missing.push("ประเภทโปรแกรม");
    if (!imageFile) missing.push("รูปภาพไอคอน");

    if (missing.length > 0) {
      Swal.fire({
        icon: "warning",
        title: "กรอกข้อมูลไม่ครบถ้วน",
        html: `<div className="text-left text-sm mt-2">กรุณาระบุข้อมูลในช่องต่อไปนี้:<br><b>• ${missing.join("<br>• ")}</b></div>`,
        confirmButtonColor: "#0284c7",
      });
      return;
    }

    try {
      setIsSubmitting(true);
      const form = new FormData();
      form.append("name", formData.name);
      form.append("description", formData.description);
      form.append("route", formData.route);
      form.append("version", formData.version);
      form.append("status", formData.status);
      form.append("type", formData.type);

      if (imageFile instanceof File) {
        form.append("icon", imageFile);
      }

      await axios.post("/applicationcon", form);
      Swal.fire({
        icon: "success",
        title: "บันทึกข้อมูลสำเร็จ",
        timer: 1500,
        showConfirmButton: false,
      });

      refetch();
      setVisibleAdd(false);
      resetForm();
    } catch (err) {
      console.error(err);
      Swal.fire({
        icon: "error",
        title: "เกิดข้อผิดพลาด",
        text: "ไม่สามารถบันทึกข้อมูลได้ กรุณาลองใหม่อีกครั้ง",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const updateProgram = async () => {
    try {
      setIsSubmitting(true);
      const form = new FormData();
      form.append("id", formData.id);
      form.append("name", formData.name);
      form.append("description", formData.description);
      form.append("version", formData.version);
      form.append("status", formData.status);
      form.append("type", formData.type);
      form.append("route", formData.route);

      if (imageFile instanceof File) {
        form.append("icon", imageFile);
      }

      await axios.put(`/applicationcon/${formData.id}`, form);
      refetch();
      setVisibleEdit(false);
      resetForm();

      Swal.fire({
        icon: "success",
        title: "แก้ไขข้อมูลสำเร็จ",
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (err) {
      console.error(err);
      Swal.fire({
        icon: "error",
        title: "เกิดข้อผิดพลาด",
        text: "ไม่สามารถอัปเดตข้อมูลได้ กรุณาลองใหม่อีกครั้ง",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    const result = await Swal.fire({
      title: "ยืนยันการลบโปรแกรม?",
      text: "เมื่อลบแล้วจะไม่สามารถกู้คืนข้อมูลนี้ได้",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "ลบข้อมูล",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#ef4444",
      cancelButtonColor: "#64748b",
      customClass: {
        confirmButton: "rounded-lg px-4 py-2",
        cancelButton: "rounded-lg px-4 py-2",
      },
    });

    if (!result.isConfirmed) return;

    try {
      await axios.delete(`/applicationcon/${id}`);
      Swal.fire({
        icon: "success",
        title: "ลบข้อมูลสำเร็จ",
        timer: 1500,
        showConfirmButton: false,
      });
      refetch();
    } catch (err) {
      console.error(err);
      Swal.fire({
        icon: "error",
        title: "เกิดข้อผิดพลาด",
        text: "ไม่สามารถลบข้อมูลได้",
      });
    }
  };

  // Render Component ภายใน Form เพิ่ม/แก้ไข
  const renderFormFields = () => (
    <div className="flex flex-col gap-4 text-slate-700">
      <div>
        <label className="font-semibold block mb-1 text-sm">
          ชื่อโปรแกรม <span className="text-red-500">*</span>
        </label>
        <InputText
          className="w-full p-inputtext-sm rounded-lg"
          placeholder="เช่น ระบบจัดการเอกสาร..."
          value={formData.name}
          onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
        />
      </div>

      <div>
        <label className="font-semibold block mb-1 text-sm">
          รายละเอียดเพิ่มเติม <span className="text-red-500">*</span>
        </label>
        <InputTextarea
          rows={4}
          className="w-full text-sm rounded-lg"
          placeholder="รายละเอียดการทำงานของโปรแกรม..."
          value={formData.description}
          onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="font-semibold block mb-1 text-sm">
            ประเภทโปรแกรม <span className="text-red-500">*</span>
          </label>
          <select
            className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
            value={formData.type}
            onChange={(e) => setFormData((prev) => ({ ...prev, type: e.target.value }))}
          >
            <option value="" disabled>-- เลือกประเภทโปรแกรม --</option>
            <option value="โปรแกรมภายใน">โปรแกรมภายใน</option>
            <option value="โปรแกรมภายนอก">โปรแกรมภายนอก</option>
            <option value="ศูนย์ดำรงธรรม">ศูนย์ดำรงธรรม</option>
          </select>
        </div>

        <div>
          <label className="font-semibold block mb-1 text-sm">
            เวอร์ชัน <span className="text-red-500">*</span>
          </label>
          <InputText
            className="w-full p-inputtext-sm rounded-lg"
            placeholder="เช่น 1.0.0"
            value={formData.version}
            onChange={(e) => setFormData((prev) => ({ ...prev, version: e.target.value }))}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="font-semibold block mb-1 text-sm">
            ลิงก์ใช้งาน (Route) <span className="text-red-500">*</span>
          </label>
          <InputText
            className="w-full p-inputtext-sm rounded-lg"
            placeholder="เช่น https://example.com"
            value={formData.route}
            onChange={(e) => setFormData((prev) => ({ ...prev, route: e.target.value }))}
          />
        </div>

        <div>
          <label className="font-semibold block mb-1 text-sm">
            สถานะ <span className="text-red-500">*</span>
          </label>
          <Dropdown
            className="w-full p-inputtext-sm rounded-lg border-slate-300"
            value={formData.status}
            options={STATUS_OPTIONS}
            onChange={(e) => setFormData((prev) => ({ ...prev, status: e.value }))}
          />
        </div>
      </div>

      <div>
        <label className="font-semibold block mb-2 text-sm">
          ไอคอน / รูปภาพโปรแกรม <span className="text-red-500">*</span>
        </label>
        <FileUpload
          ref={fileUploadRef}
          mode="basic"
          chooseLabel={imageFile || formData.image ? "เปลี่ยนรูปภาพ" : "เลือกรูปภาพ"}
          accept="image/*"
          auto={false}
          customUpload
          maxFileSize={5000000}
          className="p-button-outlined p-button-secondary text-sm"
          onSelect={(e) => {
            if (e.files && e.files[0]) {
              setImageFile(e.files[0]);
            }
          }}
        />

        {previewUrl && (
          <div className="mt-3 relative inline-block border rounded-xl overflow-hidden bg-slate-50 p-1">
            <img src={previewUrl} alt="preview" className="w-36 h-28 object-cover rounded-lg" />
            <button
              type="button"
              onClick={handleRemoveImage}
              className="absolute top-2 right-2 bg-red-500/80 hover:bg-red-600 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs transition-colors shadow"
            >
              ✕
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto space-y-6 p-4 md:p-6 mt-15">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">จัดการโปรแกรม</h1>
          <p className="text-slate-500 text-sm mt-1">จัดการระบบและแอปพลิเคชันที่แสดงบนเว็บไซต์</p>
        </div>
        <Button
          label="เพิ่มโปรแกรม"
          icon="pi pi-plus"
          className="border-0 rounded-xl bg-sky-600 hover:bg-sky-700 text-white shadow-sm transition-all px-4 py-2.5 text-sm"
          onClick={() => {
            resetForm();
            setVisibleAdd(true);
          }}
        />
      </div>

      {/* Main Table Container */}
     <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        {/* Search Header */}
        <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-4">
          <span className="p-input-icon-left w-full sm:w-80">
            <i className="pi pi-search text-slate-400" />
            <InputText
              value={globalFilter}
              onChange={(e) => setGlobalFilter(e.target.value)}
              placeholder="ค้นหาชื่อ, ประเภท หรือ สถานะ..."
              className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:border-sky-500"
            />
          </span>
        </div>

        <DataTable
          value={programs}
          loading={isLoading}
          paginator
          rows={10}
          rowsPerPageOptions={[10, 20, 50]}
          stripedRows
          removableSort
          globalFilter={globalFilter}
          emptyMessage="ไม่พบข้อมูลโปรแกรม"
          className="p-datatable-sm"
          scrollable          // เปิดใช้งานการเลื่อน
          scrollHeight="450px"  // ความสูงสูงสุดของตาราง (สามารถปรับเปลี่ยนค่าพิกเซล หรือใช้เป็น vh เช่น "50vh" ได้ตามต้องการ)
        >
          <Column
            header="รูป"
            body={(rowData) =>
              rowData.image ? (
                <img
                  src={rowData.image}
                  alt={rowData.name}
                  className="w-12 h-12 object-cover rounded-lg border border-slate-100 shadow-sm"
                />
              ) : (
                <div className="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400 text-xs">
                  ไม่มีรูป
                </div>
              )
            }
            style={{ width: "80px" }}
          />
          <Column field="name" header="ชื่อโปรแกรม" sortable className="font-medium text-slate-800" />
          <Column
            field="description"
            header="คำอธิบายโปรแกรม"
            sortable
            body={(rowData) => (
              <div className="max-w-[200px] truncate text-slate-600" title={rowData.description}>
                {rowData.description || "-"}
              </div>
            )}
          />
          <Column
            field="route"
            header="ลิงก์โปรแกรม"
            sortable
            body={(rowData) => (
              <a
                href={rowData.route}
                target="_blank"
                rel="noreferrer"
                className="max-w-[180px] truncate block text-sky-600 hover:underline"
                title={rowData.route}
              >
                {rowData.route || "-"}
              </a>
            )}
          />
          <Column field="type" header="ประเภท" sortable />
          <Column field="version" header="เวอร์ชัน" sortable body={(rowData) => `v${rowData.version || "1.0"}`} />
          <Column
            field="status"
            header="สถานะ"
            sortable
            body={(rowData) => (
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                  rowData.status === "ใช้งาน"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : rowData.status === "กำลังพัฒนา"
                    ? "bg-amber-50 text-amber-700 border border-amber-200"
                    : "bg-rose-50 text-rose-700 border border-rose-200"
                }`}
              >
                {rowData.status}
              </span>
            )}
          />
          <Column
            header="จัดการ"
            body={(rowData) => (
              <div className="flex gap-1">
                <Button
                  icon="pi pi-eye"
                  rounded
                  text
                  severity="info"
                  onClick={() => {
                    setSelectedProgram(rowData);
                    setVisibleView(true);
                  }}
                />
                <Button
                  icon="pi pi-pencil"
                  rounded
                  text
                  severity="warning"
                  onClick={() => {
                    setSelectedProgram(rowData);
                    setFormData({
                      id: rowData.id || "",
                      name: rowData.name || "",
                      description: rowData.description || "",
                      route: rowData.route || "",
                      version: rowData.version || "",
                      status: rowData.status || "ใช้งาน",
                      type: rowData.type || "",
                      image: rowData.image || "",
                    });
                    setImageFile(rowData.image || null);
                    setVisibleEdit(true);
                  }}
                />
                <Button
                  icon="pi pi-trash"
                  rounded
                  text
                  severity="danger"
                  onClick={() => handleDelete(rowData.id)}
                />
              </div>
            )}
          />
        </DataTable>
      </div>

      {/* Dialog แสดงรายละเอียด */}
      <Dialog
        header="รายละเอียดโปรแกรม"
        visible={visibleView}
        style={{ width: "90vw", maxWidth: "32rem" }}
        onHide={() => setVisibleView(false)}
        className="rounded-2xl"
      >
        {selectedProgram && (
          <div className="space-y-4 text-slate-700 text-sm">
            {selectedProgram.image && (
              <div className="flex justify-center bg-slate-50 p-4 rounded-xl border border-slate-100">
                <img
                  src={selectedProgram.image}
                  alt={selectedProgram.name}
                  className="w-32 h-32 object-cover rounded-xl shadow-sm"
                />
              </div>
            )}
            <div>
              <span className="text-xs text-slate-400 block mb-0.5">ชื่อโปรแกรม</span>
              <p className="font-semibold text-base text-slate-800">{selectedProgram.name}</p>
            </div>
            <div>
              <span className="text-xs text-slate-400 block mb-0.5">รายละเอียด</span>
              <p className="whitespace-pre-line text-slate-600 leading-relaxed">{selectedProgram.description}</p>
            </div>
            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100 text-xs">
              <div>
                <span className="text-slate-400 block">ประเภท</span>
                <span className="font-medium text-slate-700">{selectedProgram.type || "-"}</span>
              </div>
              <div>
                <span className="text-slate-400 block">เวอร์ชัน</span>
                <span className="font-medium text-slate-700">v{selectedProgram.version || "-"}</span>
              </div>
              <div>
                <span className="text-slate-400 block">สถานะ</span>
                <span className="font-medium text-slate-700">{selectedProgram.status}</span>
              </div>
              <div>
                <span className="text-slate-400 block">วันที่เพิ่ม</span>
                <span className="font-medium text-slate-700">
                  {selectedProgram.createdAt ? new Date(selectedProgram.createdAt).toLocaleDateString("th-TH") : "-"}
                </span>
              </div>
            </div>
          </div>
        )}
      </Dialog>

      {/* Dialog เพิ่มโปรแกรม */}
      <Dialog
        header="เพิ่มโปรแกรมใหม่"
        visible={visibleAdd}
        style={{ width: "90vw", maxWidth: "42rem" }}
        onHide={() => {
          setVisibleAdd(false);
          resetForm();
        }}
      >
        {renderFormFields()}
        <div className="flex justify-end gap-2 mt-6 pt-4 border-t border-slate-100">
          <Button
            label="ยกเลิก"
            severity="secondary"
            text
            onClick={() => {
              setVisibleAdd(false);
              resetForm();
            }}
          />
          <Button
            label="บันทึกข้อมูล"
            icon="pi pi-check"
            loading={isSubmitting}
            className="bg-sky-600 hover:bg-sky-700 text-white rounded-lg px-4"
            onClick={saveProgram}
          />
        </div>
      </Dialog>

      {/* Dialog แก้ไขโปรแกรม */}
      <Dialog
        header="แก้ไขโปรแกรม"
        visible={visibleEdit}
        style={{ width: "90vw", maxWidth: "42rem" }}
        onHide={() => {
          setVisibleEdit(false);
          resetForm();
        }}
      >
        {renderFormFields()}
        <div className="flex justify-end gap-2 mt-6 pt-4 border-t border-slate-100">
          <Button
            label="ยกเลิก"
            severity="secondary"
            text
            onClick={() => {
              setVisibleEdit(false);
              resetForm();
            }}
          />
          <Button
            label="บันทึกการแก้ไข"
            icon="pi pi-check"
            loading={isSubmitting}
            className="bg-sky-600 hover:bg-sky-700 text-white rounded-lg px-4"
            onClick={updateProgram}
          />
        </div>
      </Dialog>
    </div>
  );
}