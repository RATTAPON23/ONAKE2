# ทะเบียนประเด็นคงค้าง

รายการนี้เป็นประเด็นที่ยังต้องยืนยันหลังเพิ่ม account roles ไม่ใช่ข้อสรุปว่าเป็น defect และไม่ใช่ changelog.

| ID | ประเด็น/หลักฐาน | สิ่งที่ยังไม่ยืนยัน / คำถาม |
|---|---|---|
| ONA-01 | ไฟล์ CMS React/Next ถูกเก็บใน `legacy/home-cms/`; active UI เป็น `public/` และ `frontend/` | ไม่มีประเด็นค้างในการ serve CMS; การนำ CMS กลับมาใช้ต้องเป็นงานแยก |
| ONA-02 | `public/app.js` ส่ง `channel` ให้ `/api/queue/opd`; handler ใน `server.js` ไม่อ่าน query นี้ | คิว OPD ควรกรองตาม channel หรือ channel มีไว้กับการเรียกคิวเท่านั้น? |
| ONA-03 | `server.js` ใช้ตารางและฟังก์ชัน HOSxP รวม `DoctorName`; schema ภายนอกไม่อยู่ใน workspace | รุ่น HOSxP/ฟังก์ชัน/permissions ที่ production ต้องมีคืออะไร? |
| ONA-04 | `admin`/`staff` app roles เพิ่มผ่าน `users`; settings และ `/api/admin/users` ใช้ `requireRole('admin')`; legacy HOSxP login ถูกกำหนดเป็น `staff` | ต้องยืนยันนโยบาย mapping ของบัญชี HOSxP และการจัดสรร admin กับผู้ดูแลระบบของหน่วยงานก่อนใช้งานจริง |
| ONA-05 | `GET /api/display` และ `/api/display/stream` เป็น public; Backend ปกปิดชื่อด้วย grapheme cluster และคืนเฉพาะฟิลด์สำหรับจอ | ยังต้องยืนยันนโยบาย privacy/PDPA และระดับการปกปิดที่โรงพยาบาลอนุมัติ |
| ONA-06 | `schema.sql` มี `rx_disp_report`; ไม่พบการใช้ใน `server.js`; `GET /api/youtube` ไม่พบ consumer ในหน้า UI หลัก | เป็น compatibility สำหรับระบบเดิมหรือฟังก์ชันที่ยังไม่เชื่อมต่อ? |
| ONA-07 | `README.md` กล่าวถึงการเลือกเครื่องพิมพ์ แต่ยังไม่มีการ submit งาน sticker แบบ legacy; README ระบุ endpoint เก่าไม่อยู่ใน source | ต้องรองรับการพิมพ์ sticker ใน scope ของระบบนี้หรือไม่? |
| ONA-08 | มี `npm test` และ unit tests สำหรับ password hashing, session guards และ page-role policy; ยังไม่มี automated browser/E2E suite | ต้องกำหนดชุด E2E และ environment สำหรับตรวจ API/DB ก่อน production |
| ONA-09 | มี `.env` อยู่ แต่ไม่ได้อ่าน; ไม่มีการเชื่อม DB ในการสำรวจ | ค่า environment ปัจจุบันใช้ staging/production หรือไม่ และอนุญาตให้ทดสอบกับระบบใด? |
| ONA-10 | ไม่พบ `.git` ใน workspace ที่กำหนด | ต้องตรวจสอบ repository/history จาก workspace อื่นหรือไม่? งานนี้ไม่เข้าถึงพื้นที่อื่นตามข้อจำกัด |
| ONA-11 | `migrations/001_create_users.sql` เพิ่ม `users` ใน app database แยก; ยังไม่มีการรัน migration ในงานนี้ | ผู้ดูแลฐานข้อมูลต้องยืนยัน target `APP_DB_NAME` และดำเนิน migration ก่อนใช้ app-account login |
| ONA-12 | `scripts/seed-admin.js` ใช้ `ADMIN_USER`/`ADMIN_PASSWORD`/`ADMIN_FULL_NAME` ผ่านคำสั่งที่เรียกโดยชัดแจ้ง; ยังไม่ได้ provision บัญชีจริง | ผู้ดูแลต้องจัดเก็บ environment variables อย่างปลอดภัยและรัน seed หลัง migration; ห้ามส่ง credential ผ่านรายงาน |
| ONA-13 | คิวตัวอักษรใช้ Google Translate TTS ก่อน และเมื่อ TTS ใช้ไม่ได้จะประกาศเฉพาะตัวเลขในคิวด้วยคลิป Offline; `DISABLE_TTS=true` ปิดการเชื่อมต่อ TTS ภายนอก | ต้องยืนยันการอนุญาต outbound TTS ตามนโยบายหน่วยงานและการตั้งค่า autoplay ของ browser kiosk; ห้ามส่งชื่อผู้ป่วยหรือข้อมูลคลินิกไปกับข้อความ TTS |

