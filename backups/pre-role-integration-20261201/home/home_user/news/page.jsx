"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import axios from "../../../config/axiosCon";
import { DataTable } from "primereact/datatable";
import { Column } from "primereact/column";
import { Button } from "primereact/button";
import { InputText } from "primereact/inputtext";
import { Dialog } from "primereact/dialog";
import { InputTextarea } from "primereact/inputtextarea";
import { Dropdown } from "primereact/dropdown";
import { FileUpload } from "primereact/fileupload";
import Swal from "sweetalert2";
import { useQuery } from "@tanstack/react-query";
import { decrypt } from "@/app/lib/crypto";
import { useUser } from "@/context/usercontext";
import Select from "react-select";

// 1. เปลี่ยนสถานะเริ่มต้นเป็น "รออนุมัติ"
const INITIAL_FORM_STATE = {
  id: "",
  title: "",
  detail: "",
  image: "",
  status: "รออนุมัติ",
  type: "",
  titleho: "",
  description: "",
  startDate: "",
  endDate: "",
  holidayTypeId: null,
  isActive: true,
};

export default function NewsPage() {
  const [globalFilter, setGlobalFilter] = useState("");
  const { userId } = useUser();
  const [visibleView, setVisibleView] = useState(false);
  const [visibleEdit, setVisibleEdit] = useState(false);
  const [visibleAdd, setVisibleAdd] = useState(false);
  const [selectedNews, setSelectedNews] = useState(null);
  const [imageFile, setImageFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [holidayTypes, setHolidayTypes] = useState([]);
  const [loadingTypes, setLoadingTypes] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileUploadRef = useRef(null);

  const [formData, setFormData] = useState(INITIAL_FORM_STATE);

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

  useEffect(() => {
    const fetchHolidayTypes = async () => {
      try {
        setLoadingTypes(true);
        const response = await axios.get("/news/holidaytype");
        const encryptedData = response.data?.data || response.data;
        const decryptedResult = await decrypt(encryptedData);
        const parsedData =
          typeof decryptedResult === "string"
            ? JSON.parse(decryptedResult)
            : decryptedResult;

        const dataArray = Array.isArray(parsedData)
          ? parsedData
          : Array.isArray(parsedData?.data)
            ? parsedData.data
            : [];

        setHolidayTypes(dataArray);
      } catch (error) {
        console.error("Failed to decrypt or fetch holiday types:", error);
        setHolidayTypes([]);
      } finally {
        setLoadingTypes(false);
      }
    };

    fetchHolidayTypes();
  }, []);

  const holidayOptions = useMemo(() => {
    return holidayTypes.map((type) => ({
      value: type.id,
      label: `${type.date_comment} (${type.date_type})`,
    }));
  }, [holidayTypes]);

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

  const fetchNews = async () => {
    const res = await axios.get("/news");
    const decrypted = await decrypt(res.data.data);
    return typeof decrypted === "string" ? JSON.parse(decrypted) : decrypted;
  };

  const {
    data: news = [],
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["news"],
    queryFn: fetchNews,
  });

  const saveNews = async () => {
    const missing = [];
    if (!formData.title.trim()) missing.push("หัวข้อข่าว");
    if (!formData.detail.trim()) missing.push("รายละเอียดข่าว");
    if (!formData.type) missing.push("ประเภทข่าว");
    if (!imageFile) missing.push("รูปภาพ");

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
      form.append("title", formData.title);
      form.append("detail", formData.detail);
      // ส่งสถานะเป็น "รออนุมัติ" เสมอเมื่อ User เพิ่มข่าวใหม่
      form.append("status", "รออนุมัติ");
      form.append("type", formData.type);

      if (imageFile instanceof File) {
        form.append("image", imageFile);
      }

      if (formData.type === "แจ้งเตือน") {
        form.append("titleho", formData.titleho || formData.title);
        form.append("description", formData.description || "");
        form.append("startDate", formData.startDate || "");
        form.append("endDate", formData.endDate || "");
        form.append("isActive", String(formData.isActive));
        if (formData.holidayTypeId) {
          form.append("holidayTypeId", String(formData.holidayTypeId));
        }
      }

      await axios.post("/news", form);
      Swal.fire({
        icon: "success",
        title: "ส่งข้อมูลสำเร็จ",
        text: "ข่าวสารของคุณถูกส่งเข้าสู่ระบบแล้ว และอยู่ระหว่างรอการอนุมัติจากผู้ดูแลระบบ",
        timer: 2500,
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

  const updateNews = async () => {
    try {
      setIsSubmitting(true);
      const form = new FormData();
      form.append("id", formData.id);
      form.append("title", formData.title);
      form.append("detail", formData.detail);
      // หาก User มีการแก้ไขข้อมูล ให้เปลี่ยนสถานะกลับเป็น "รออนุมัติ" เพื่อให้ Admin ตรวจสอบใหม่
      form.append("status", "รออนุมัติ");
      form.append("type", formData.type);

      if (imageFile instanceof File) {
        form.append("image", imageFile);
      }

      if (formData.type === "แจ้งเตือน") {
        form.append("titleho", formData.titleho || "");
        form.append("description", formData.description || "");
        form.append("startDate", formData.startDate || "");
        form.append("endDate", formData.endDate || "");
        form.append("isActive", String(formData.isActive));
        if (formData.holidayTypeId) {
          form.append("holidayTypeId", String(formData.holidayTypeId));
        }
      }

      await axios.put(`/news/${formData.id}`, form);
      refetch();
      setVisibleEdit(false);
      resetForm();

      Swal.fire({
        icon: "success",
        title: "แก้ไขข้อมูลสำเร็จ",
        text: "ข้อมูลถูกแก้ไขและส่งให้ผู้ดูแลระบบตรวจสอบอีกครั้ง",
        timer: 2000,
        showConfirmButton: false,
      });
    } catch (err) {
      console.error(err);
      Swal.fire({
        icon: "error",
        title: "เกิดข้อผิดพลาด",
        text: "ไม่สามารถแก้ไขข้อมูลได้ กรุณาลองใหม่อีกครั้ง",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    const result = await Swal.fire({
      title: "ยืนยันการลบข่าวสาร?",
      text: "รายการนี้จะถูกลบออกจากระบบและไม่สามารถกู้คืนได้",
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
      await axios.delete(`/news/${id}`);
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

  // Reusable Form Controls
  const renderFormFields = () => (
    <div className=" mt-10 flex flex-col gap-5 text-slate-700">
      <div>
        <label className="font-semibold block mb-1 text-sm">
          หัวข้อข่าว <span className="text-red-500">*</span>
        </label>
        <InputText
          className="w-full p-inputtext-sm rounded-lg"
          placeholder="กรอกหัวข้อข่าวสาร..."
          value={formData.title}
          onChange={(e) =>
            setFormData((prev) => ({ ...prev, title: e.target.value }))
          }
        />
      </div>

      <div>
        <label className="font-semibold block mb-1 text-sm">
          รายละเอียดข่าว <span className="text-red-500">*</span>
        </label>
        <InputTextarea
          rows={5}
          className="w-full text-sm rounded-lg"
          placeholder="กรอกรายละเอียดข่าวสารเพิ่มเติม..."
          value={formData.detail}
          onChange={(e) =>
            setFormData((prev) => ({ ...prev, detail: e.target.value }))
          }
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* แสดงสถานะแบบ Read-Only สำหรับ User */}
        <div>
          <label className="font-semibold block mb-1 text-sm">สถานะ</label>
          <div className="w-full p-2.5 bg-slate-100 border border-slate-200 rounded-lg text-sm font-medium text-amber-700 flex items-center gap-2">
            <i className="pi pi-clock"></i>
            <span>{formData.status || "รออนุมัติ"} (รอตรวจสอบโดยผู้ดูแล)</span>
          </div>
        </div>

        <div>
          <label className="font-semibold block mb-1 text-sm">
            ประเภทข่าว <span className="text-red-500">*</span>
          </label>
          <select
            className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
            value={formData.type}
            onChange={(e) =>
              setFormData((prev) => ({ ...prev, type: e.target.value }))
            }
          >
            <option value="" disabled>
              -- เลือกประเภท --
            </option>
            <option value="ปกติ">ปกติ</option>
            <option value="แจ้งเตือน">แจ้งเตือน</option>
            <option value="ข้อมูลประชาสัมพันธ์">ข้อมูลประชาสัมพันธ์</option>
          </select>
        </div>
      </div>

      {formData.type === "แจ้งเตือน" && (
        <div className="p-4 border border-sky-100 rounded-xl bg-sky-50/50 space-y-4">
          <h3 className="font-semibold text-sky-800 text-sm flex items-center gap-2">
            <i className="pi pi-bell"></i> กำหนดการแจ้งเตือน
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="font-medium block mb-1 text-xs">
                ประเภทการแจ้งเตือน
              </label>
              <select
                className="w-full p-2 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-sky-500"
                value={formData.titleho}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, titleho: e.target.value }))
                }
              >
                <option value="">-- เลือกความสำคัญ --</option>
                <option value="สำคัญ">สำคัญ</option>
                <option value="ด่วน">ด่วน</option>
                <option value="ฉุกเฉิน">ฉุกเฉิน</option>
              </select>
            </div>

            <div>
              <label className="font-medium block mb-1 text-xs">
                ประเภทวันหยุด
              </label>
              <Select
                isLoading={loadingTypes}
                options={holidayOptions}
                value={
                  holidayOptions.find(
                    (opt) => opt.value === formData.holidayTypeId,
                  ) || null
                }
                placeholder="ค้นหา หรือเลือก..."
                isClearable
                className="text-sm"
                styles={{
                  control: (base) => ({
                    ...base,
                    borderRadius: "0.5rem",
                    borderColor: "#cbd5e1",
                    minHeight: "38px",
                  }),
                }}
                onChange={(selectedOption) => {
                  setFormData((prev) => ({
                    ...prev,
                    holidayTypeId: selectedOption ? selectedOption.value : null,
                  }));
                }}
              />
            </div>
          </div>

          <div>
            <label className="font-medium block mb-1 text-xs">
              รายละเอียดการแจ้งเตือนเพิ่มเติม
            </label>
            <InputTextarea
              rows={2}
              className="w-full text-sm rounded-lg"
              placeholder="รายละเอียดสั้นๆ สำหรับแสดงใน Pop-up แจ้งเตือน..."
              value={formData.description}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  description: e.target.value,
                }))
              }
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="font-medium block mb-1 text-xs">
                เริ่มแสดงผล
              </label>
              <InputText
                type="datetime-local"
                className="w-full p-inputtext-sm rounded-lg"
                value={formData.startDate}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    startDate: e.target.value,
                  }))
                }
              />
            </div>
            <div>
              <label className="font-medium block mb-1 text-xs">
                สิ้นสุดการแสดงผล
              </label>
              <InputText
                type="datetime-local"
                className="w-full p-inputtext-sm rounded-lg"
                value={formData.endDate}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, endDate: e.target.value }))
                }
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="isActive"
              checked={Boolean(formData.isActive)}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, isActive: e.target.checked }))
              }
              className="w-4 h-4 text-sky-600 rounded focus:ring-sky-500 cursor-pointer"
            />
            <label
              htmlFor="isActive"
              className="text-sm font-medium cursor-pointer"
            >
              เปิดใช้งานการแจ้งเตือนนี้
            </label>
          </div>
        </div>
      )}

      <div>
        <label className="font-semibold block mb-2 text-sm">
          รูปภาพประกอบ <span className="text-red-500">*</span>
        </label>
        <FileUpload
          ref={fileUploadRef}
          mode="basic"
          chooseLabel={imageFile ? "เปลี่ยนรูปภาพ" : "เลือกรูปภาพ"}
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
            <img
              src={previewUrl}
              alt="preview"
              className="w-48 h-32 object-cover rounded-lg"
            />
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
    <div className="max-w-7xl mx-auto space-y-6 p-4 md:p-6 mt-18">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">
            จัดการข่าวสาร & ประชาสัมพันธ์
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            ส่งหัวข้อข่าวสารประจำวันเพื่อรอการอนุมัติเผยแพร่จากผู้ดูแลระบบ
          </p>
        </div>
        <Button
          label="เพิ่มประกาศข่าว"
          icon="pi pi-plus"
          className="border-0 rounded-xl bg-sky-600 hover:bg-sky-700 text-white shadow-sm transition-all px-4 py-2.5 text-sm"
          onClick={() => {
            resetForm();
            setVisibleAdd(true);
          }}
        />
      </div>

      {/* Table Container */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-4">
          <span className="p-input-icon-left w-full sm:w-80">
            <i className="pi pi-search text-slate-400" />
            <InputText
              value={globalFilter}
              onChange={(e) => setGlobalFilter(e.target.value)}
              placeholder="ค้นหาข่าวสาร..."
              className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:border-sky-500"
            />
          </span>
        </div>

        <DataTable
          value={news}
          loading={isLoading}
          paginator
          rows={5}
          rowsPerPageOptions={[5, 10, 25]}
          stripedRows
          removableSort
          globalFilter={globalFilter}
          emptyMessage="ไม่พบข้อมูลข่าวสาร"
          className="p-datatable-sm"
        >
          <Column
            field="title"
            header="หัวข้อข่าวสาร"
            sortable
            className="font-medium text-slate-800"
          />
          <Column
            header="รูปภาพ"
            body={(rowData) =>
              rowData.image ? (
                <img
                  src={rowData.image}
                  alt={rowData.title}
                  className="w-14 h-14 object-cover rounded-lg border border-slate-100 shadow-sm"
                />
              ) : (
                <span className="text-xs text-slate-400 italic">
                  ไม่มีรูปภาพ
                </span>
              )
            }
          />
          {/* 4. ตกแต่ง Badge แสดงสถานะ (รองรับ เผยแพร่, รออนุมัติ, ไม่เผยแพร่) */}
          <Column
            field="status"
            header="สถานะ"
            sortable
            body={(rowData) => {
              let badgeStyle = "bg-slate-100 text-slate-600";
              if (rowData.status === "เผยแพร่") {
                badgeStyle =
                  "bg-emerald-50 text-emerald-600 border border-emerald-200";
              } else if (rowData.status === "รออนุมัติ") {
                badgeStyle =
                  "bg-amber-50 text-amber-700 border border-amber-200";
              } else if (
                rowData.status === "ไม่อนุมัติ" ||
                rowData.status === "ไม่เผยแพร่"
              ) {
                badgeStyle = "bg-rose-50 text-rose-600 border border-rose-200";
              }

              return (
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${badgeStyle}`}
                >
                  {rowData.status === "รออนุมัติ" && (
                    <i className="pi pi-spin pi-spinner text-[10px]"></i>
                  )}
                  {rowData.status || "รออนุมัติ"}
                </span>
              );
            }}
          />
          <Column
            field="type"
            header="ประเภท"
            sortable
            body={(rowData) => (
              <span
                className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${
                  rowData.type === "แจ้งเตือน"
                    ? "bg-yelllow-50 text-yellow-600 border border-yellow-200"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {rowData.type}
              </span>
            )}
          />
          <Column
            field="createdAt"
            header="วันที่สร้าง"
            sortable
            body={(rowData) =>
              rowData.createdAt
                ? new Date(rowData.createdAt).toLocaleString("th-TH")
                : "-"
            }
          />
          <Column field="username" header="สร้างโดย" sortable />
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
                    setSelectedNews(rowData);
                    setVisibleView(true);
                  }}
                />
                <Button
                  icon="pi pi-pencil"
                  rounded
                  text
                  severity="warning"
                  onClick={() => {
                    setSelectedNews(rowData);
                    setFormData({
                      id: rowData.id || "",
                      title: rowData.title || "",
                      detail: rowData.detail || "",
                      image: rowData.image || "",
                      status: rowData.status || "รออนุมัติ",
                      type: rowData.type || "",
                      titleho: rowData.titleho || "",
                      description: rowData.description || "",
                      startDate: rowData.startDate || "",
                      endDate: rowData.endDate || "",
                      holidayTypeId: rowData.holidayTypeId || null,
                      isActive: rowData.isActive ?? true,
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

      {/* Dialog รายละเอียด */}
      <Dialog
        header="รายละเอียดข่าวสาร"
        visible={visibleView}
        style={{ width: "90vw", maxWidth: "32rem" }}
        onHide={() => setVisibleView(false)}
        className="rounded-2xl"
      >
        {selectedNews && (
          <div className="space-y-4 text-slate-700 text-sm">
            {selectedNews.image && (
              <img
                src={selectedNews.image}
                alt={selectedNews.title}
                className="w-full h-48 object-cover rounded-xl border border-slate-100"
              />
            )}
            <div>
              <span className="text-xs text-slate-400 block mb-0.5">
                หัวข้อ
              </span>
              <p className="font-semibold text-base text-slate-800">
                {selectedNews.title}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-400 block mb-0.5">
                รายละเอียด
              </span>
              <p className="whitespace-pre-line text-slate-600 leading-relaxed">
                {selectedNews.detail}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100 text-xs">
              <div>
                <span className="text-slate-400 block">สถานะ</span>
                <span className="font-medium text-slate-700">
                  {selectedNews.status || "รออนุมัติ"}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">วันที่สร้าง</span>
                <span className="font-medium text-slate-700">
                  {selectedNews.createdAt
                    ? new Date(selectedNews.createdAt).toLocaleString("th-TH")
                    : "-"}
                </span>
              </div>
            </div>
          </div>
        )}
      </Dialog>

      {/* Dialog เพิ่มข่าว */}
      <Dialog
        header="เพิ่มข่าวสารประชาสัมพันธ์"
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
            label="ส่งขออนุมัติ"
            icon="pi pi-send"
            loading={isSubmitting}
            className="bg-sky-600 hover:bg-sky-700 text-white rounded-lg px-4"
            onClick={saveNews}
          />
        </div>
      </Dialog>

      {/* Dialog แก้ไขข่าว */}
      <Dialog
        header="แก้ไขข่าวสาร"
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
            onClick={updateNews}
          />
        </div>
      </Dialog>
    </div>
  );
}
