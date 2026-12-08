"use client";

import { useState, useEffect } from "react";
import { DataTable } from "primereact/datatable";
import { Column } from "primereact/column";
import { Button } from "primereact/button";
import { InputText } from "primereact/inputtext";
import { Dialog } from "primereact/dialog";
import { InputTextarea } from "primereact/inputtextarea";
import { Dropdown } from "primereact/dropdown";
import { FileUpload } from "primereact/fileupload";
import axios from "../../../config/axiosCon";
import { useQuery } from "@tanstack/react-query";
import Swal from "sweetalert2";
import { decrypt, decryptBinary } from "@/app/lib/crypto";
import SecureImage from "@/app/components/SecureImage";

export default function Page() {
  const [globalFilter, setGlobalFilter] = useState("");
  const [visibleView, setVisibleView] = useState(false);
  const [visibleEdit, setVisibleEdit] = useState(false);
  const [visibleAdd, setVisibleAdd] = useState(false);
  const [selectedActivity, setSelectedActivity] = useState(null);
  const [existingImages, setExistingImages] = useState([]);
  const [imageFile, setImageFile] = useState([]);
  const [imageUrls, setImageUrls] = useState({});

  const MAX_IMAGES = 5;
  const [formData, setFormData] = useState({
    id: "",
    title: "",
    detail: "",
    date: new Date(),
    detail: "",
    image: "",
    createdAt: "",
    updatedAt: "",
    status: "",
    activityTypeId: "",
  });

  const fetchActivities = async () => {
    const res = await axios.get("/activity");
    const decrypted = await decrypt(res.data.data);
    return typeof decrypted === "string" ? JSON.parse(decrypted) : decrypted;
  };

  const {
    data: activities = [],
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["activities"],
    queryFn: fetchActivities,
  });

  const statusBody = (row) => (
    <span
      className={`px-3 py-1 rounded-full text-sm font-medium ${
        row.status === "เผยแพร่"
          ? "bg-green-100 text-green-600"
          : "bg-yellow-100 text-yellow-600"
      }`}
    >
      {row.status}
    </span>
  );

  const activityBody = (row) => (
    <span
      className={`px-3 py-1 rounded-full text-sm font-medium ${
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
      className="w-20 h-14 rounded-xl object-cover"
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
          setImageFile([]);
          setExistingImages(row.images || []);
          setFormData({
            id: row.id,
            title: row.title || "",
            detail: row.detail || "",
            date: row.date || "",
            createdAt: row.createdAt || "",
            status: row.status || "",
            activityTypeId: row.activityTypeId || "",
          });
          setVisibleEdit(true);
        }}
      />

      <Button
        icon="pi pi-trash"
        rounded
        text
        severity="danger"
        onClick={() => {
          handlleDelete(row.id);
        }}
      />
    </div>
  );

  const saveActivity = async () => {
    try {
      const formDataSend = new FormData();
      formDataSend.append("title", formData.title);
      formDataSend.append("detail", formData.detail);
      formDataSend.append("status", formData.status);
      formDataSend.append("activityTypeId", formData.activityTypeId);
      imageFile.forEach((file) => {
        formDataSend.append("images", file);
      });

      for (const [key, value] of formDataSend.entries()) {
        console.log(key, value);
      }

      await axios.post("/activity", formDataSend, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });
      Swal.fire({
        icon: "success",
        title: "บันทึกข้อมูลสำเร็จ",
        timer: 1500,
        showConfirmButton: false,
      });
      refetch();
      setVisibleAdd(false);
    } catch (error) {
      console.log(error);
      Swal.fire({
        icon: "error",
        title: "เกิดข้อผิดพลาด",
        text: "ไม่สามารถบันทึกข้อมูลได้",
      });
    }
  };

  const handlleDelete = async (id) => {
    try {
      await axios.delete(`/activity/${id}`);
      Swal.fire({
        icon: "success",
        title: "ลบข้อมูลสำเร็จ",
        text: "ข้อมูลถูกลบเรียบร้อยแล้ว",
        timer: 1500,
        showConfirmButton: false,

        showClass: {
          popup: "animate__animated animate__fadeInDown animate__faster",
        },
        hideClass: {
          popup: "animate__animated animate__fadeOutUp animate__faster",
        },
      });
      refetch();
    } catch (error) {
      console.log(error);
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

      // รูปเดิมที่ยังเหลืออยู่
      formDataSend.append(
        "keepImages",
        JSON.stringify(existingImages.map((img) => img.id)),
      );

      // รูปใหม่ที่เพิ่มเข้ามา
      imageFile.forEach((file) => {
        formDataSend.append("images", file);
      });

      await axios.put(`/activity/${formData.id}`, formDataSend, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });
      Swal.fire({
        icon: "success",
        title: "แก้ไขเรียบร้อยแล้ว",
        text: "ข้อมูลถูกแก้ไขเรียบร้อยแล้ว",
        timer: 1500,
        showConfirmButton: false,

        showClass: {
          popup: "animate__animated animate__fadeInDown animate__faster",
        },
        hideClass: {
          popup: "animate__animated animate__fadeOutUp animate__faster",
        },
      });
      refetch();
      setVisibleEdit(false);
      setImageFile([]);
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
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

          urls[img.id] = url;
        } catch (error) {
          console.error(`โหลดรูป ${img.id} ไม่สำเร็จ`, error);
        }
      }

      setImageUrls(urls);
    };

    if (existingImages.length > 0) {
      loadImages();
    } else {
      setImageUrls({});
    }
  }, [existingImages]);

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
            setFormData({
              title: "",
              detail: "",
              image: "",
              status: 1,
            });

            setImageFile(null);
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
          rowsPerPageOptions={[5, 10, 20, 50]}
          stripedRows
          scrollable
          scrollHeight="450px"
          globalFilter={globalFilter}
          globalFilterFields={["title", "status", "date"]}
          emptyMessage="ไม่พบข้อมูลกิจกรรม"
        >
          <Column header="รูป" body={imageBody} />
          <Column field="title" header="ชื่อกิจกรรม" sortable />
          <Column field="date" header="วันที่" sortable />
          <Column field="username" header="สร้างโดย" sortable />
          <Column header="สถานะ" body={statusBody} />
          <Column header="ประเภทกิจกรรม" body={activityBody} />
          <Column header="จัดการ" body={actionBody} />
        </DataTable>
      </div>

      {/*--------------------------------- start View Dialog ------------------------------------------------- */}
      <Dialog
        visible={visibleView}
        onHide={() => setVisibleView(false)}
        style={{ width: "75vw" }}
        maximizable
        header={selectedActivity?.title}
      >
        <div className="space-y-6">
          {/* Cover */}
          <SecureImage
            url={`/activity/image/${selectedActivity?.images?.[0]?.id}`}
            className="w-full h-80 rounded-3xl object-cover"
          />

          {/* Gallery */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {selectedActivity?.images?.map((img) => (
              <SecureImage
                key={img.id}
                url={`/activity/image/${img.id}`}
                className="w-full h-40 rounded-2xl object-cover"
              />
            ))}
          </div>

          {/* Info */}
          <div className="grid md:grid-cols-3 gap-4">
            <div className="bg-slate-50 rounded-2xl p-4">
              <p className="text-slate-400">วันที่</p>
              <p className="font-bold">{selectedActivity?.date}</p>
            </div>

            <div className="bg-slate-50 rounded-2xl p-4">
              <p className="text-slate-400">สถานะ</p>

              <span
                className={`px-3 py-1 rounded-full text-sm ${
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

          {/* Detail */}
          <div className="bg-slate-50 rounded-2xl p-5">
            <h3 className="font-bold text-xl mb-3">รายละเอียดกิจกรรม</h3>

            <p className="leading-8 text-slate-600">
              {selectedActivity?.detail}
            </p>
          </div>

          {/* Footer */}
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
      {/*--------------------------------- End View Dialog ------------------------------------- */}
      {/*---------------------------------- Start Edit Dialog ----------------------------------*/}
      <Dialog
        header="แก้ไขกิจกรรม"
        visible={visibleEdit}
        style={{ width: "60rem" }}
        onHide={() => setVisibleEdit(false)}
      >
        <div className="flex flex-col gap-4">
          {/* วันที่ */}
          <div>
            <label className="font-bold">วันที่จัดกิจกรรม</label>
            <InputText
              className="w-full mt-2"
              value={formData.date}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  date: e.target.value,
                })
              }
            />
          </div>

          {/* ชื่อกิจกรรม */}
          <div>
            <label className="font-bold">ชื่อกิจกรรม</label>
            <InputText
              className="w-full mt-2"
              value={formData.title}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  title: e.target.value,
                })
              }
            />
          </div>

          {/* รายละเอียด */}
          <div>
            <label className="font-bold">รายละเอียดกิจกรรม</label>
            <InputTextarea
              rows={5}
              className="w-full mt-2"
              value={formData.detail}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  detail: e.target.value,
                })
              }
            />
          </div>

          {/* วันที่สร้าง */}
          <div>
            <label className="font-bold">วันที่เพิ่ม</label>
            <InputText
              className="w-full mt-2"
              value={formData.createdAt || ""}
              disabled
            />
          </div>

          {/* สถานะ */}
          <div>
            <label className="font-bold">สถานะ</label>

            <Dropdown
              className="w-full mt-2"
              value={formData.status}
              options={[
                { label: "เผยแพร่", value: "เผยแพร่" },
                { label: "ไม่เผยแพร่", value: "ไม่เผยแพร่" },
              ]}
              optionLabel="label"
              optionValue="value"
              onChange={(e) =>
                setFormData({
                  ...formData,
                  status: e.value,
                })
              }
            />
          </div>

          {/* ประเภทกิจกรรม */}
          <div>
            <label className="font-bold">ประเภทกิจกรรม</label>

            <Dropdown
              className="w-full mt-2"
              value={formData.activityTypeId}
              options={[
                { label: "ปกติ", value: "1" },
                { label: "พิเศษ", value: "2" },
                { label: "วันสำคัญ", value: "3" },
              ]}
              optionLabel="label"
              optionValue="value"
              onChange={(e) =>
                setFormData({
                  ...formData,
                  activityTypeId: e.value,
                })
              }
            />
          </div>

          {/* Upload รูปใหม่ */}
          <div>
            <label className="font-bold">
              เพิ่มรูปภาพใหม่ (รวมไม่เกิน {MAX_IMAGES} รูป)
            </label>

            <FileUpload
              mode="basic"
              chooseLabel="เลือกรูปภาพ"
              accept="image/*"
              multiple
              auto={false}
              customUpload
              maxFileSize={5000000}
              onSelect={(e) => {
                const files = [...(imageFile || []), ...(e.files || [])];

                if (files.length + existingImages.length > MAX_IMAGES) {
                  alert(`อัปโหลดได้ไม่เกิน ${MAX_IMAGES} รูป`);
                  return;
                }

                setImageFile(files);
              }}
            />
          </div>

          {/* รูปเดิม */}
          <div>
            <h4 className="font-bold mb-3">
              รูปภาพเดิม ({existingImages.length})
            </h4>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              {existingImages.map((img) => (
                <div key={img.id} className="relative">
                  {imageUrls[img.id] && (
                    <img
                      src={imageUrls[img.id]}
                      alt=""
                      className="w-full h-32 object-cover rounded-xl border"
                    />
                  )}

                  <Button
                    icon="pi pi-times"
                    rounded
                    severity="danger"
                    size="small"
                    className="absolute top-1 right-1"
                    onClick={() => {
                      setExistingImages((prev) =>
                        prev.filter((item) => item.id !== img.id),
                      );
                    }}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* รูปใหม่ */}
          {imageFile?.length > 0 && (
            <div>
              <h4 className="font-bold mb-3">
                รูปใหม่ที่เลือก ({imageFile.length})
              </h4>

              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                {imageFile.map((file, index) => (
                  <div key={index} className="relative">
                    <img
                      src={URL.createObjectURL(file)}
                      alt=""
                      className="w-full h-32 object-cover rounded-xl border"
                    />

                    <Button
                      icon="pi pi-times"
                      rounded
                      severity="danger"
                      size="small"
                      className="absolute top-1 right-1"
                      onClick={() => {
                        setImageFile(imageFile.filter((_, i) => i !== index));
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 mt-5">
          <Button
            label="ยกเลิก"
            severity="secondary"
            onClick={() => {
              setVisibleEdit(false);
            }}
          />
          <Button label="บันทึก" icon="pi pi-save" onClick={updateActivity} />
        </div>
      </Dialog>
      {/*---------------------------------- End Edit Dialog ----------------------------------*/}

      {/*---------------------------------- Start Add Dialog ----------------------------------*/}
      <Dialog
        header="เพิ่มกิจกรรมที่ทำ"
        visible={visibleAdd}
        style={{ width: "60rem" }}
        onHide={() => setVisibleAdd(false)}
      >
        <div className="flex flex-col gap-4">
          <div>
            <label className="font-bold">วันที่จัดกิจกรรม</label>
            <InputText
              type="date"
              className="w-full mt-2"
              value={formData.date || ""}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  date: e.target.value,
                }))
              }
            />
          </div>

          <div>
            <label className="font-bold">หัวข้อกิจกรรม</label>
            <InputText
              className="w-full mt-2"
              value={formData.title}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  title: e.target.value,
                }))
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
                setFormData((prev) => ({
                  ...prev,
                  detail: e.target.value,
                }))
              }
            />
          </div>

          <div>
            <label className="font-bold">สถานะ</label>

            <Dropdown
              className="w-full mt-2"
              value={formData.status}
              options={[
                { label: "เผยแพร่", value: "เผยแพร่" },
                { label: "ไม่เผยแพร่", value: "ไม่เผยแพร่" },
              ]}
              optionLabel="label"
              optionValue="value"
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  status: e.value,
                }))
              }
            />
          </div>

          <div>
            <label className="font-bold">ประเภทกิจกรรม</label>

            <Dropdown
              className="w-full mt-2"
              value={formData.activityTypeId}
              options={[
                { label: "ปกติ", value: "1" },
                { label: "พิเศษ", value: "2" },
                { label: "วันสำคัญ", value: "3" },
              ]}
              optionLabel="label"
              optionValue="value"
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  activityTypeId: e.value,
                }))
              }
            />
          </div>

          <div>
            <label className="font-bold">
              รูปภาพกิจกรรม (สูงสุด {MAX_IMAGES} รูป)
            </label>

            <FileUpload
              mode="basic"
              chooseLabel="เลือกรูปภาพ"
              accept="image/*"
              multiple
              auto={false}
              customUpload
              maxFileSize={5000000}
              onSelect={(e) => {
                const files = [...(imageFile || []), ...(e.files || [])];

                if (files.length > MAX_IMAGES) {
                  alert(`อัปโหลดได้ไม่เกิน ${MAX_IMAGES} รูป`);
                  return;
                }

                setImageFile(files);
              }}
            />
          </div>

          {imageFile?.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4">
              {imageFile.map((file, index) => (
                <div key={index} className="relative">
                  <img
                    src={URL.createObjectURL(file)}
                    alt=""
                    className="w-full h-32 object-cover rounded-xl border"
                  />
                  <Button
                    icon="pi pi-times"
                    rounded
                    severity="danger"
                    size="small"
                    className="absolute top-1 right-1"
                    onClick={() => {
                      setImageFile(imageFile.filter((_, i) => i !== index));
                    }}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 mt-5">
          <Button
            label="ยกเลิก"
            severity="secondary"
            onClick={() => setVisibleAdd(false)}
          />

          <Button label="บันทึก" icon="pi pi-save" onClick={saveActivity} />
        </div>
      </Dialog>
      {/*---------------------------------- End Add Dialog ----------------------------------*/}
    </div>
  );
}
