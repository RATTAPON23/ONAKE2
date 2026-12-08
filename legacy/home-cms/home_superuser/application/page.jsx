"use client";


import { useEffect, useState, useRef } from "react";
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

export default function ProgramPage() {
  const [globalFilter, setGlobalFilter] = useState("");
  const fileUploadRef = useRef(null);
  //ความุมการเปิดปิด Dialog
  const [visibleView, setVisibleView] = useState(false);
  const [visibleEdit, setVisibleEdit] = useState(false);
  const [visibleAdd, setVisibleAdd] = useState(false);
  const [imageFile, setImageFile] = useState(null);
  //ความคุมข้อมูล

  const [selectedProgram, setSelectedProgram] = useState(null);
  const [formData, setFormData] = useState({
    id: "",
    name: "",
    description: "",
    icon: "",
    route: "",
    version: "",
    status: "",
    type: "",
  });

  const handleRemoveImage = () => {
    setImageFile(null);
    if (fileUploadRef.current) {
      fileUploadRef.current.clear(); // สั่งให้ PrimeReact ล้างไฟล์ค้างใน Component
    }
  };

  const fetchprogram = async () => {
    try {
      const res = await axios.get("/applicationcon");

      // ถอดรหัสข้อมูล
      const decrypted = await decrypt(res.data?.data);

      let result = decrypted;

      // ถ้าเป็น string พยายาม parse เป็น JSON
      if (typeof decrypted === "string") {
        try {
          result = JSON.parse(decrypted);
        } catch (parseError) {
          console.error("JSON parse error:", parseError);
          return [];
        }
      }

      // 🟢 การันตีตัวสุดท้าย: ถ้าไม่ใช่ Array ให้ส่ง [] ออกไปเสมอ
      return Array.isArray(result) ? result : [];
    } catch (error) {
      console.error("Fetch program error:", error);
      return [];
    }
  };

  const {
    data: programs = [],
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["programs"],
    queryFn: fetchprogram,
  });

  const imageBody = (rowData) =>
    rowData.image ? (
      <img src={rowData.image} className="w-20 h-20 object-cover rounded" />
    ) : (
      <span>ไม่มีรูป</span>
    );

  const statusBody = (rowData) => (
    <span
      className={`px-3 py-1 rounded-full text-sm ${
        rowData.status === "ใช้งาน"
          ? "bg-green-100 text-green-600"
          : rowData.status === "กำลังพัฒนา"
            ? "bg-yellow-100 text-yellow-600"
            : "bg-red-100 text-red-600"
      }`}
    >
      {rowData.status}
    </span>
  );

  const actionBody = (rowData) => (
    <div className="flex gap-2">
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
            id: rowData.id,
            name: rowData.name || "",
            description: rowData.description || "",
            route: rowData.route || "",
            version: rowData.version || "",
            status: rowData.status || "",
            type: rowData.type || "",
            image: rowData.image || "",
          });

          setImageFile(null);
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
  );

  const saveNews = async () => {
    try {
      const missing = [];
      if (!formData.name.trim()) missing.push("ชื่อโปรแกรม");
      if (!formData.description.trim()) missing.push("คำอธิบายโปรแกรม");
      if (!formData.route.trim()) missing.push("ลิงค์ที่ใช้งาน");
      if (!formData.version.trim()) missing.push("เวอร์ชันที่ใช้งาน");
      if (!formData.type.trim()) missing.push("ประเภทของแอฟฟลิเคชัน");
      if (!imageFile) missing.push("รูปภาพ");

      if (missing.length > 0) {
        setVisibleAdd(false);
        Swal.fire({
          icon: "warning",
          title: "กรอกข้อมูลไม่ครบ",
          html: `กรุณากรอก:<br><b>${missing.join("<br>")}</b> `,
        });
        return;
      }

      const form = new FormData();
      form.append("name", formData.name);
      form.append("description", formData.description);
      form.append("route", formData.route);
      form.append("version", formData.version);
      form.append("status", formData.status);
      form.append("type", formData.type);

      if (imageFile) {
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
    } catch (err) {
      console.log(err);
    }
  };

  const handleDelete = async (id) => {
    const result = await Swal.fire({
      title: "ยืนยันการลบ",
      text: "เมื่อลบแล้วจะไม่สามารถกู้คืนข้อมูลได้",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "🗑️ ลบ",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#dc3545",
      cancelButtonColor: "#6c757d",
      reverseButtons: true,

      showClass: {
        popup: "animate__animated animate__zoomIn animate__faster",
      },
      hideClass: {
        popup: "animate__animated animate__zoomOut animate__faster",
      },
    });

    if (!result.isConfirmed) return;
    try {
      await axios.delete(`/applicationcon/${id}`);
      await refetch();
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
    } catch (err) {
      console.log(err);
    }
  };

  const updateNews = async () => {
    try {
      const form = new FormData();
      form.append("id", formData.id);
      form.append("name", formData.name);
      form.append("description", formData.description);
      form.append("version", formData.version);
      form.append("status", formData.status);
      form.append("type", formData.type);
      form.append("route", formData.route);
      if (imageFile) {
        form.append("icon", imageFile);
      }
      await axios.put(`/applicationcon/${formData.id}`, form);
      refetch();
      setVisibleEdit(false);
      setImageFile(null);

      Swal.fire({
        icon: "success",
        title: "แก้ไขข้อมูลสำเร็จ",
        text: "ข้อมูลโปรแกรมได้รับการอัปเดตเรียบร้อยแล้ว",
        confirmButtonText: "ตกลง",
        confirmButtonColor: "#16a34a",
        showClass: {
          popup: "animate__animated animate__zoomIn animate__faster",
        },
        hideClass: {
          popup: "animate__animated animate__zoomOut animate__faster",
        },
      });
    } catch (err) {
      console.log(err);

      Swal.fire({
        icon: "error",
        title: "แก้ไขข้อมูลไม่สำเร็จ",
        text: "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง",
        confirmButtonColor: "#dc2626",
      });
    }
  };

  const textTruncateBody = (rowData, field, maxWidth = "max-w-[200px]") => {
    return (
      <div
        className={`${maxWidth} truncate cursor-pointer`}
        title={rowData[field]} // เมื่อ Hover จะแสดงข้อความเต็ม
      >
        {rowData[field] || "-"}
      </div>
    );
  };

  return (
    <div className="space-y-6 mt-14">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">จัดการโปรแกรม</h1>

          <p className="text-slate-500">จัดการโปรแกรมที่แสดงบนเว็บไซต์</p>
        </div>
        <Button
          label="เพิ่มโปรแกรม"
          icon="pi pi-plus"
          className="border-0 rounded-2xl bg-gradient-to-r from-sky-500 to-pink-500"
          onClick={() => {
            setVisibleAdd(true);
            setFormData({
              name: "",
              description: "",
              route: "",
              version: "",
              status: "",
              type: "",
              image: "",
            });
          }}
        />
      </div>

      <div className="bg-white rounded-2xl p-3 shadow-sm flex gap-3">
        <InputText
          value={globalFilter}
          onChange={(e) => setGlobalFilter(e.target.value)}
          placeholder="🔍 ค้นหาโปรแกรม..."
          className="flex-1 rounded-2xl"
        />
        <Button
          label="ค้นหา"
          className="rounded-2xl border-0 bg-gradient-to-r from-sky-500 to-pink-500"
        />
      </div>

      {/* ตรงนี้เป็นตาราง */}
      <div className="bg-white rounded-2xl shadow-sm">
        <div className="w-full overflow-x-auto rounded-lg shadow-sm border border-slate-200 bg-white">
          <DataTable
            value={programs}
            paginator
            rows={10}
            rowsPerPageOptions={[5,10,20,50]}
            scrollHeight="450px"
            globalFilter={globalFilter}
            stripedRows
            scrollable // หรือไม่ต้องใส่ scrollable ก็ได้ถ้าใช้ overflow-x-auto ครอบ
            tableStyle={{ minWidth: "65rem" }} // กำหนดขนาดขั้นต่ำให้ตารางสมส่วน
          >
            <Column header="รูป" body={imageBody} style={{ width: "80px" }} />
            <Column
              field="name"
              header="ชื่อโปรแกรม"
              sortable
              headerClassName="whitespace-nowrap"
            />
            <Column
              field="description"
              header="คำอธิบายโปรแกรม"
              sortable
              headerClassName="whitespace-nowrap"
              body={(rowData) => (
                <div
                  className="max-w-[200px] truncate"
                  title={rowData.description}
                >
                  {rowData.description}
                </div>
              )}
            />
            <Column
              field="route"
              header="ลิงค์ของโปรแกรม"
              sortable
              headerClassName="whitespace-nowrap"
              body={(rowData) => (
                <div
                  className="max-w-[180px] truncate text-blue-600"
                  title={rowData.route}
                >
                  {rowData.route}
                </div>
              )}
            />
            <Column
              field="type"
              header="ประเภท"
              sortable
              headerClassName="whitespace-nowrap"
            />
            <Column
              field="version"
              header="เวอร์ชัน"
              sortable
              headerClassName="whitespace-nowrap"
            />
            <Column
              header="สถานะ"
              body={statusBody}
              headerClassName="whitespace-nowrap"
            />
            <Column
              header="จัดการ"
              body={actionBody}
              headerClassName="whitespace-nowrap"
            />
          </DataTable>
        </div>
        <Dialog
          header="รายละเอียดและข้อมูลของโปรแกรม"
          visible={visibleView}
          style={{ width: "40rem" }}
          onHide={() => setVisibleView(false)}
        >
          <div className="space-y-4">
            <div>
              <label className="font-bold">รูปภาพ</label>

              <img
                src={selectedProgram?.image}
                className="w-60 rounded border"
              />
            </div>
            <div>
              <label className="font-bold">ชื่อโปรแกรม</label>
              <p>{selectedProgram?.name}</p>
            </div>

            <div>
              <div className="flex">
                <label className="font-bold">รายละเอียดของโปรแกรม</label>
                <label className="font-bold mx-4">เวอร์ชันของโปรแกรม</label>
              </div>
              <p>{selectedProgram?.description}</p>
            </div>

            <div>
              <label className="font-bold">สถานะ</label>
              <p>{selectedProgram?.status}</p>
            </div>

            <div>
              <label className="font-bold">วันที่เพิ่ม</label>

              <p>{selectedProgram?.createdAt}</p>
            </div>
          </div>
        </Dialog>

        {/*/////////////// Dialog เพิ่ม application  ///////////////////////*/}
        <Dialog
          header="เพิ่มแอฟลิแคชัน"
          visible={visibleAdd}
          style={{ width: "60rem" }}
          onHide={() => setVisibleAdd(false)}
        >
          <div className="flex flex-col gap-4">
            <div>
              <label className="font-bold">ชื่อโปรแกรม</label>
              <InputText
                className="w-full mt-2"
                value={formData.name}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    name: e.target.value,
                  }))
                }
              />
            </div>

            <div>
              <label className="font-bold">รายละเอียดเพิ่มเติมโปรแกรม</label>

              <InputTextarea
                rows={6}
                className="w-full mt-2"
                value={formData.description}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    description: e.target.value,
                  }))
                }
              />
            </div>

            <div>
              <label className="font-bold">เวอร์ชันปัจุบันของโปรแกรม</label>
              <InputText
                className="w-full mt-2"
                value={formData.version}
                onChange={(e) => {
                  // เอาเฉพาะตัวเลข 0-9 เท่านั้น (ถ้าพิมพ์อักษรจะไม่ขึ้น)
                  const onlyNums = e.target.value.replace(/[^0-9]/g, "");

                  setFormData((prev) => ({
                    ...prev,
                    version: onlyNums,
                  }));
                }}
              />
            </div>
            <div>
              <label className="font-bold">ประเภทของโปรแกนม</label>
              <select
                className="w-full mt-2 p-2.5 bg-white border border-gray-300 rounded-lg text-slate-700 shadow-sm focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
                value={formData.type}
                onChange={(e) => {
                  const selectedValue = e.target.value;
                  // console.log("ค่าที่เลือกคือ:", selectedValue); // 👈 ลองดูว่ามีค่าขึ้นไหม หรือขึ้น undefined ตั้งแต่ตรงนี้
                  setFormData({
                    ...formData,
                    type: selectedValue,
                  });
                }}
              >
                <option value="" disabled>
                  -- เลือกประเภทโปรแกรม --
                </option>
                <option value="โปรแกรมภายใน">โปรแกรมภายใน</option>
                <option value="โปรแกรมภายนอก">โปรแกรมภายนอก</option>
                <option value="ศูนย์ดำรงธรรม">ศูนย์ดำรงธรรม</option>
              </select>
            </div>
            <div>
              <label className="font-bold">ลิงค์ที่ใช้งาน</label>

              <InputText
                rows={6}
                className="w-full mt-2"
                placeholder="เช่น www.google.com"
                value={formData.route}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    route: e.target.value,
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
                  { label: "ใช้งาน", value: "ใช้งาน" },
                  { label: "ไม่ได้ใช้งาน", value: "ไม่ได้ใช้งาน" },
                  { label: "กำลังพัฒนา", value: "กำลังพัฒนา" },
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
            <div className="space-y-3">
              <label className="font-bold block">รูปภาพข่าว</label>

              <FileUpload
                ref={fileUploadRef} // 2. ผูก ref ไว้ที่นี่
                mode="basic"
                chooseLabel={imageFile ? "เปลี่ยนรูปภาพใหม่" : "เลือกรูปภาพ"} // เปลี่ยนข้อความปุ่มตามสถานะ
                accept="image/*"
                auto={false}
                customUpload
                maxFileSize={5000000}
                onSelect={(e) => {
                  if (e.files && e.files[0]) {
                    setImageFile(e.files[0]);
                  }
                }}
              />
              {/* ส่วนแสดงภาพตัวอย่าง (Preview) */}
              {imageFile && (
                <div className="mt-3 relative inline-block group">
                  <img
                    src={URL.createObjectURL(imageFile)}
                    alt="preview"
                    className="w-52 h-36 object-cover rounded-lg border shadow-sm"
                  />

                  {/* ปุ่มยกเลิก/เปลี่ยนรูปใหม่ */}
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    className="mt-2 text-xs text-red-500 hover:text-red-700 font-medium flex items-center gap-1"
                  >
                    ✕ ยกเลิกรูปนี้ / เลือกใหม่
                  </button>
                </div>
              )}
            </div>
          </div>
          <div className="flex justify-end gap-2 mt-5">
            <Button
              label="ยกเลิก"
              severity="secondary"
              onClick={() => {
                setFormData({
                  id: "",
                  name: "",
                  description: "",
                  route: "",
                  version: "",
                  status: "",
                  type: "",
                });

                setImageFile(null);
                setVisibleAdd(false);
              }}
            />

            <Button label="บันทึก" icon="pi pi-save" onClick={saveNews} />
          </div>
        </Dialog>
        {/*/////////////// Dialog แก้ไข application  ///////////////////////*/}
        <Dialog
          header="แก้ชื่อแอพพลิแคชัน"
          visible={visibleEdit}
          style={{ width: "60rem" }}
          onHide={() => setVisibleEdit(false)}
        >
          <div className="flex flex-col gap-4">
            <div>
              <label className="font-bold">ชื่อโปรแกรม</label>

              <InputText
                className="w-full mt-2"
                value={formData.name}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    name: e.target.value,
                  })
                }
              />
            </div>

            <div>
              <label className="font-bold">แก้ไขรายละเอียดโปรแกรม</label>
              <InputTextarea
                rows={5}
                className="w-full mt-2"
                value={formData.description}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    description: e.target.value,
                  })
                }
              />
            </div>
            <div>
              <label className="font-bold">ลิงค์ที่ใช้งาน</label>

              <InputText
                className="w-full mt-2"
                value={formData.route}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    route: e.target.value,
                  })
                }
              />
            </div>
            <div>
              <label className="font-bold">เวอร์ชันของโปรแกรม</label>

              <InputText
                className="w-full mt-2"
                value={formData.version}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    version: e.target.value,
                  })
                }
              />
            </div>
            <div>
              <label className="font-bold">ประเภทของโปรแกรม</label>

              <InputText
                className="w-full mt-2"
                value={formData.type}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    type: e.target.value,
                  })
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
                  setFormData({
                    ...formData,
                    status: e.value,
                  })
                }
              />
            </div>

            <div>
              <label className="font-bold">รูปภาพ</label>

              {formData.image && (
                <img
                  src={formData.image}
                  className="w-40 rounded-lg border mt-2"
                  alt="preview"
                />
              )}

              <FileUpload
                mode="basic"
                chooseLabel="เลือกรูปใหม่"
                accept="image/*"
                customUpload
                auto={false}
                onSelect={(e) => {
                  setImageFile(e.files[0]);
                }}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 mt-5">
            <Button
              label="ยกเลิก"
              severity="secondary"
              onClick={() => setVisibleEdit(false)}
            />

            <Button
              label="บันทึก"
              icon="pi pi-save"
              onClick={updateNews}
              disabled={!formData.name.trim()}
            />
          </div>
        </Dialog>
      </div>
    </div>
  );
}
