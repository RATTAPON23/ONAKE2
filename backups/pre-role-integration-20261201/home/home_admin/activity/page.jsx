"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { DataTable } from "primereact/datatable";
import { Column } from "primereact/column";
import { Button } from "primereact/button";
import { InputText } from "primereact/inputtext";
import { Dialog } from "primereact/dialog";
import { InputTextarea } from "primereact/inputtextarea";
import { Dropdown } from "primereact/dropdown";
import { FileUpload } from "primereact/fileupload";
import { useQuery } from "@tanstack/react-query";
import Swal from "sweetalert2";

import axios from "../../../config/axiosCon";
import { decrypt } from "@/app/lib/crypto";
import SecureImage from "@/app/components/SecureImage";

// --- CONSTANTS ---
const MAX_IMAGES = 5;

const STATUS_OPTIONS = [
  { label: "เผยแพร่", value: "เผยแพร่" },
  { label: "ไม่เผยแพร่", value: "ไม่เผยแพร่" },
];

const ACTIVITY_TYPES = [
  { label: "ปกติ", value: "1" },
  { label: "พิเศษ", value: "2" },
  { label: "วันสำคัญ", value: "3" },
];

const INITIAL_FORM_STATE = {
  id: "",
  title: "",
  detail: "",
  date: "",
  status: "เผยแพร่",
  activityTypeId: "1",
  createdAt: "",
  updatedAt: "",
};

// --- SUB-COMPONENTS ---
function ImagePreviewGrid({ files, onRemove }) {
  const previews = useMemo(() => {
    return files.map((file) => ({
      file,
      url: URL.createObjectURL(file),
    }));
  }, [files]);

  useEffect(() => {
    return () => {
      previews.forEach((item) => URL.revokeObjectURL(item.url));
    };
  }, [previews]);

  if (!files.length) return null;

  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mt-4">
      {previews.map((item, index) => (
        <div key={index} className="relative">
          <img
            src={item.url}
            alt="Preview"
            className="w-full h-32 object-cover rounded-xl border"
          />
          <Button
            icon="pi pi-times"
            rounded
            severity="danger"
            size="small"
            type="button"
            className="absolute top-1 right-1"
            onClick={() => onRemove(index)}
          />
        </div>
      ))}
    </div>
  );
}

// --- MAIN PAGE COMPONENT ---
export default function Page() {
  const [globalFilter, setGlobalFilter] = useState("");

  // Dialog Visibility States
  const [visibleView, setVisibleView] = useState(false);
  const [visibleEdit, setVisibleEdit] = useState(false);
  const [visibleAdd, setVisibleAdd] = useState(false);

  // Selected & Form Data States
  const [selectedActivity, setSelectedActivity] = useState(null);
  const [existingImages, setExistingImages] = useState([]);
  const [imageFiles, setImageFiles] = useState([]);
  const [imageUrls, setImageUrls] = useState({});
  const [formData, setFormData] = useState(INITIAL_FORM_STATE);

  const fileUploadRef = useRef(null);

  // --- API FETCHING ---
  const fetchActivities = async () => {
    const res = await axios.get("/activity");
    const decrypted = await decrypt(res.data.data);
    return typeof decrypted === "string" ? JSON.parse(decrypted) : decrypted;
  };

  const { data: activities = [], refetch } = useQuery({
    queryKey: ["activities"],
    queryFn: fetchActivities,
  });

  // --- HANDLERS & HELPERS ---
  const resetForm = () => {
    setFormData(INITIAL_FORM_STATE);
    setImageFiles([]);
    setExistingImages([]);
    if (fileUploadRef.current) {
      fileUploadRef.current.clear();
    }
  };

  const handleSelectFiles = (e, currentTotalCount = 0) => {
    const selected = e.files || [];
    const newTotal = imageFiles.length + currentTotalCount + selected.length;

    if (newTotal > MAX_IMAGES) {
      Swal.fire({
        icon: "warning",
        title: "เกินขีดจำกัด",
        text: `อัปโหลดรูปภาพได้ไม่เกิน ${MAX_IMAGES} รูป`,
      });
      return;
    }

    setImageFiles((prev) => [...prev, ...selected]);
  };

  const handleRemoveNewImage = (indexToRemove) => {
    setImageFiles((prev) => prev.filter((_, index) => index !== indexToRemove));
  };

  const handleRemoveExistingImage = (idToRemove) => {
    setExistingImages((prev) => prev.filter((img) => img.id !== idToRemove));
  };

  // --- CRUD OPERATIONS ---
  const saveActivity = async () => {
    try {
      const formDataSend = new FormData();
      formDataSend.append("title", formData.title);
      formDataSend.append("detail", formData.detail);
      formDataSend.append("date", formData.date);
      formDataSend.append("status", formData.status);
      formDataSend.append("activityTypeId", formData.activityTypeId);

      imageFiles.forEach((file) => {
        formDataSend.append("images", file);
      });

      await axios.post("/activity", formDataSend, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      Swal.fire({
        icon: "success",
        title: "บันทึกข้อมูลสำเร็จ",
        timer: 1500,
        showConfirmButton: false,
      });

      refetch();
      setVisibleAdd(false);
      resetForm();
    } catch (error) {
      console.error("Save Activity Error:", error);
      Swal.fire({
        icon: "error",
        title: "เกิดข้อผิดพลาด",
        text: "ไม่สามารถบันทึกข้อมูลได้",
      });
    }
  };

  const updateActivity = async () => {
    try {
      const formDataSend = new FormData();
      formDataSend.append("title", formData.title);
      formDataSend.append("detail", formData.detail);
      formDataSend.append("date", formData.date);
      formDataSend.append("status", formData.status);
      formDataSend.append("activityTypeId", formData.activityTypeId);

      formDataSend.append(
        "keepImages",
        JSON.stringify(existingImages.map((img) => img.id)),
      );

      imageFiles.forEach((file) => {
        formDataSend.append("images", file);
      });

      await axios.put(`/activity/${formData.id}`, formDataSend, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      Swal.fire({
        icon: "success",
        title: "แก้ไขเรียบร้อยแล้ว",
        timer: 1500,
        showConfirmButton: false,
      });

      refetch();
      setVisibleEdit(false);
      resetForm();
    } catch (error) {
      console.error("Update Activity Error:", error);
      Swal.fire({
        icon: "error",
        title: "เกิดข้อผิดพลาด",
        text: "ไม่สามารถแก้ไขข้อมูลได้",
      });
    }
  };

  const handleDelete = async (id) => {
    const result = await Swal.fire({
      title: "ยืนยันการลบ",
      text: "คุณต้องการลบกิจกรรมนี้ใช่หรือไม่?",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "ลบข้อมูล",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#dc3545",
    });

    if (!result.isConfirmed) return;

    try {
      await axios.delete(`/activity/${id}`);
      Swal.fire({
        icon: "success",
        title: "ลบข้อมูลสำเร็จ",
        timer: 1500,
        showConfirmButton: false,
      });
      refetch();
    } catch (error) {
      console.error("Delete Activity Error:", error);
    }
  };

  // --- LOAD EXISTING IMAGES (FOR EDIT DIALOG) ---
  useEffect(() => {
    let active = true;
    const createdUrls = [];

    const loadImages = async () => {
      const urls = {};
      for (const img of existingImages) {
        try {
          const res = await axios.get(`/activity/image/${img.id}`, {
            responseType: "arraybuffer",
          });
          const blob = new Blob([res.data], {
            type: res.headers["content-type"],
          });
          const url = URL.createObjectURL(blob);
          createdUrls.push(url);
          urls[img.id] = url;
        } catch (error) {
          console.error(`โหลดรูป ${img.id} ไม่สำเร็จ`, error);
        }
      }
      if (active) setImageUrls(urls);
    };

    if (existingImages.length > 0) {
      loadImages();
    } else {
      setImageUrls({});
    }

    return () => {
      active = false;
      createdUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [existingImages]);

  // --- DATATABLE BODY TEMPLATES ---
  const titleBody = (row) => (
    <div className="max-w-[240px] truncate font-medium" title={row.title}>
      {row.title}
    </div>
  );

  const statusBody = (row) => (
    <span
      className={`px-3 py-1 rounded-full text-sm font-medium whitespace-nowrap ${
        row.status === "เผยแพร่"
          ? "bg-green-100 text-green-600"
          : "bg-yellow-100 text-yellow-600"
      }`}
    >
      {row.status}
    </span>
  );

  const activityTypeBody = (row) => (
    <span
      className={`px-3 py-1 rounded-full text-sm font-medium whitespace-nowrap ${
        row.type === "ปกติ"
          ? "bg-green-100 text-green-600"
          : "bg-yellow-100 text-yellow-600"
      }`}
    >
      {row.type}
    </span>
  );

  const imageBody = (row) => (
    <SecureImage
      url={`/activity/image/${row.images?.[0]?.id}`}
      className="w-20 h-14 rounded-xl object-cover shrink-0"
    />
  );

  const actionBody = (row) => (
    <div className="flex gap-2">
      <Button
        icon="pi pi-eye"
        rounded
        text
        severity="info"
        onClick={() => {
          setSelectedActivity(row);
          setVisibleView(true);
        }}
      />
      <Button
        icon="pi pi-pencil"
        rounded
        text
        severity="warning"
        onClick={() => {
          setImageFiles([]);
          setExistingImages(row.images || []);
          setFormData({
            id: row.id,
            title: row.title || "",
            detail: row.detail || "",
            date: row.date || "",
            createdAt: row.createdAt || "",
            status: row.status || "เผยแพร่",
            activityTypeId: String(row.activityTypeId || "1"),
          });
          setVisibleEdit(true);
        }}
      />
      <Button
        icon="pi pi-trash"
        rounded
        text
        severity="danger"
        onClick={() => handleDelete(row.id)}
      />
    </div>
  );

  return (
    <div className="space-y-6 mt-25">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">จัดการกิจกรรม</h1>
          <p className="text-slate-500">จัดการกิจกรรมของเว็บไซต์</p>
        </div>
        <Button
          label="เพิ่มกิจกรรม"
          icon="pi pi-plus"
          className="border-0 rounded-2xl bg-gradient-to-r from-sky-500 to-pink-500"
          onClick={() => {
            resetForm();
            setVisibleAdd(true);
          }}
        />
      </div>

      {/* Search */}
      <div className="bg-white rounded-2xl shadow-sm p-4">
        <InputText
          value={globalFilter}
          onChange={(e) => setGlobalFilter(e.target.value)}
          placeholder="🔍 ค้นหากิจกรรม..."
          className="w-full rounded-2xl"
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
        <DataTable
          value={activities}
          paginator
          rows={10}
          rowsPerPageOptions={[5,10, 20, 50]}
          stripedRows
          scrollable
          scrollHeight="450px" // กำหนดความสูงสูงสุดของตาราง เพื่อให้เกิด Scrollbar เมื่อข้อมูลเกิน
          globalFilter={globalFilter}
          globalFilterFields={["title", "status", "date"]}
          emptyMessage="ไม่พบข้อมูลกิจกรรม"
        >
          <Column header="รูป" body={imageBody} style={{ minWidth: "100px" }} />
          <Column
            field="title"
            header="ชื่อกิจกรรม"
            body={titleBody}
            sortable
            style={{ minWidth: "260px" }}
          />
          <Column
            field="date"
            header="วันที่"
            sortable
            style={{ minWidth: "130px" }}
          />
          <Column
            field="username"
            header="สร้างโดย"
            sortable
            style={{ minWidth: "140px" }}
          />
          <Column
            header="สถานะ"
            body={statusBody}
            style={{ minWidth: "130px" }}
          />
          <Column
            header="ประเภทกิจกรรม"
            body={activityTypeBody}
            style={{ minWidth: "160px" }}
          />
          <Column
            header="จัดการ"
            body={actionBody}
            style={{ minWidth: "140px" }}
          />
        </DataTable>
      </div>

      {/* Dialog: ดูรายละเอียดกิจกรรม */}
      <Dialog
        visible={visibleView}
        onHide={() => setVisibleView(false)}
        style={{ width: "75vw" }}
        maximizable
        header={selectedActivity?.title}
      >
        <div className="space-y-6">
          <SecureImage
            url={`/activity/image/${selectedActivity?.images?.[0]?.id}`}
            className="w-full h-80 rounded-3xl object-cover"
          />

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {selectedActivity?.images?.map((img) => (
              <SecureImage
                key={img.id}
                url={`/activity/image/${img.id}`}
                className="w-full h-40 rounded-2xl object-cover"
              />
            ))}
          </div>

          <div className="grid md:grid-cols-3 gap-4">
            <div className="bg-slate-50 rounded-2xl p-4">
              <p className="text-slate-400">วันที่</p>
              <p className="font-bold">{selectedActivity?.date}</p>
            </div>

            <div className="bg-slate-50 rounded-2xl p-4">
              <p className="text-slate-400">สถานะ</p>
              <span
                className={`px-3 py-1 rounded-full text-sm font-medium ${
                  selectedActivity?.status === "เผยแพร่"
                    ? "bg-green-100 text-green-600"
                    : "bg-yellow-100 text-yellow-600"
                }`}
              >
                {selectedActivity?.status}
              </span>
            </div>

            <div className="bg-slate-50 rounded-2xl p-4">
              <p className="text-slate-400">จำนวนรูป</p>
              <p className="font-bold">
                {selectedActivity?.images?.length || 0} รูป
              </p>
            </div>
          </div>

          <div className="bg-slate-50 rounded-2xl p-5">
            <h3 className="font-bold text-xl mb-3">รายละเอียดกิจกรรม</h3>
            <p className="leading-8 text-slate-600">
              {selectedActivity?.detail}
            </p>
          </div>

          <div className="flex justify-end pt-4 border-t">
            <Button
              label="ปิด"
              icon="pi pi-times"
              severity="secondary"
              outlined
              onClick={() => setVisibleView(false)}
            />
          </div>
        </div>
      </Dialog>

      {/* Dialog: แก้ไขกิจกรรม */}
      <Dialog
        header="แก้ไขกิจกรรม"
        visible={visibleEdit}
        style={{ width: "60rem" }}
        onHide={() => {
          setVisibleEdit(false);
          resetForm();
        }}
      >
        <div className="flex flex-col gap-4">
          <div>
            <label className="font-bold">วันที่จัดกิจกรรม</label>
            <InputText
              type="date"
              className="w-full mt-2"
              value={formData.date}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, date: e.target.value }))
              }
            />
          </div>

          <div>
            <label className="font-bold">ชื่อกิจกรรม</label>
            <InputText
              className="w-full mt-2"
              value={formData.title}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, title: e.target.value }))
              }
            />
          </div>

          <div>
            <label className="font-bold">รายละเอียดกิจกรรม</label>
            <InputTextarea
              rows={5}
              className="w-full mt-2"
              value={formData.detail}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, detail: e.target.value }))
              }
            />
          </div>

          <div>
            <label className="font-bold">วันที่เพิ่ม</label>
            <InputText
              className="w-full mt-2"
              value={formData.createdAt || ""}
              disabled
            />
          </div>

          <div>
            <label className="font-bold">สถานะ</label>
            <Dropdown
              className="w-full mt-2"
              value={formData.status}
              options={STATUS_OPTIONS}
              optionLabel="label"
              optionValue="value"
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, status: e.value }))
              }
            />
          </div>

          <div>
            <label className="font-bold">ประเภทกิจกรรม</label>
            <Dropdown
              className="w-full mt-2"
              value={formData.activityTypeId}
              options={ACTIVITY_TYPES}
              optionLabel="label"
              optionValue="value"
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, activityTypeId: e.value }))
              }
            />
          </div>

          <div>
            <label className="font-bold block mb-2">
              เพิ่มรูปภาพใหม่ (รวมรูปเดิมต้องไม่เกิน {MAX_IMAGES} รูป)
            </label>
            <FileUpload
              mode="basic"
              chooseLabel="เลือกรูปภาพ"
              accept="image/*"
              multiple
              auto={false}
              customUpload
              maxFileSize={5000000}
              onSelect={(e) => handleSelectFiles(e, existingImages.length)}
            />
          </div>

          {/* รูปเดิม */}
          {existingImages.length > 0 && (
            <div>
              <h4 className="font-bold mb-3">
                รูปภาพเดิม ({existingImages.length})
              </h4>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                {existingImages.map((img) => (
                  <div key={img.id} className="relative">
                    {imageUrls[img.id] ? (
                      <img
                        src={imageUrls[img.id]}
                        alt="Existing"
                        className="w-full h-32 object-cover rounded-xl border"
                      />
                    ) : (
                      <div className="w-full h-32 bg-gray-100 rounded-xl flex items-center justify-center text-xs text-gray-400">
                        กำลังโหลด...
                      </div>
                    )}
                    <Button
                      icon="pi pi-times"
                      rounded
                      severity="danger"
                      size="small"
                      type="button"
                      className="absolute top-1 right-1"
                      onClick={() => handleRemoveExistingImage(img.id)}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* รูปใหม่ที่เลือก */}
          <ImagePreviewGrid
            files={imageFiles}
            onRemove={handleRemoveNewImage}
          />
        </div>

        <div className="flex justify-end gap-2 mt-5">
          <Button
            label="ยกเลิก"
            severity="secondary"
            onClick={() => {
              setVisibleEdit(false);
              resetForm();
            }}
          />
          <Button label="บันทึก" icon="pi pi-save" onClick={updateActivity} />
        </div>
      </Dialog>

      {/* Dialog: เพิ่มกิจกรรม */}
      <Dialog
        header="เพิ่มกิจกรรมที่ทำ"
        visible={visibleAdd}
        style={{ width: "60rem" }}
        onHide={() => {
          setVisibleAdd(false);
          resetForm();
        }}
      >
        <div className="flex flex-col gap-4">
          <div>
            <label className="font-bold">วันที่จัดกิจกรรม</label>
            <InputText
              type="date"
              className="w-full mt-2"
              value={formData.date}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, date: e.target.value }))
              }
            />
          </div>

          <div>
            <label className="font-bold">หัวข้อกิจกรรม</label>
            <InputText
              className="w-full mt-2"
              value={formData.title}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, title: e.target.value }))
              }
            />
          </div>

          <div>
            <label className="font-bold">รายละเอียดกิจกรรม</label>
            <InputTextarea
              rows={6}
              className="w-full mt-2"
              value={formData.detail}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, detail: e.target.value }))
              }
            />
          </div>

          <div>
            <label className="font-bold">สถานะ</label>
            <Dropdown
              className="w-full mt-2"
              value={formData.status}
              options={STATUS_OPTIONS}
              optionLabel="label"
              optionValue="value"
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, status: e.value }))
              }
            />
          </div>

          <div>
            <label className="font-bold">ประเภทกิจกรรม</label>
            <Dropdown
              className="w-full mt-2"
              value={formData.activityTypeId}
              options={ACTIVITY_TYPES}
              optionLabel="label"
              optionValue="value"
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, activityTypeId: e.value }))
              }
            />
          </div>

          <div>
            <label className="font-bold block mb-2">
              รูปภาพกิจกรรม (สูงสุด {MAX_IMAGES} รูป)
            </label>
            <FileUpload
              ref={fileUploadRef}
              mode="basic"
              chooseLabel="เลือกรูปภาพ"
              accept="image/*"
              multiple
              auto={false}
              customUpload
              maxFileSize={5000000}
              onSelect={(e) => handleSelectFiles(e)}
            />
          </div>

          {/* รูปใหม่ที่เลือก */}
          <ImagePreviewGrid
            files={imageFiles}
            onRemove={handleRemoveNewImage}
          />
        </div>

        <div className="flex justify-end gap-2 mt-5">
          <Button
            label="ยกเลิก"
            severity="secondary"
            onClick={() => {
              setVisibleAdd(false);
              resetForm();
            }}
          />
          <Button label="บันทึก" icon="pi pi-save" onClick={saveActivity} />
        </div>
      </Dialog>
    </div>
  );
}
