# ข้อกำหนดทางวิศวกรรมและขอบเขตข้อมูล

## ข้อกำหนดจากเจ้าของงาน

- เปลี่ยนแปลงได้เฉพาะภายใน workspace ที่ได้รับอนุญาต
- ห้ามแก้พฤติกรรมแอป, system configuration หรือฐานข้อมูล เว้นแต่ได้รับมอบหมายแยก
- ห้ามบันทึก passwords, tokens, API keys หรือข้อมูลส่วนบุคคลลงเอกสาร/skills
- ให้ระบุข้อเท็จจริงจากหลักฐานและแยกสิ่งที่ยังไม่ยืนยันออกจากข้อเสนอ

## ขอบเขตฐานข้อมูลจาก source

- HOSxP เป็นแหล่งข้อมูลคลินิกเดิม; app-owned tables ต้องอยู่ใน database แยก (`APP_DB_NAME`, ค่าเริ่มต้นตามตัวอย่างคือ `onakae_app`)
- `schema.sql` ระบุชัดว่าไม่ให้รันกับ HOSxP `hos`; `create_app_database.sql` สร้าง database แยก
- จาก route ที่ตรวจพบ การเขียน HOSxP โดยตรงอยู่ที่ `/api/prescriptions/usage` ซึ่ง update `opitemrece`; การบันทึกคิว/เวลาจ่าย/Med Error ใช้ app database
- SQL ที่รับค่าจาก request ส่วนใหญ่ใช้ placeholders/parameters; คงรูปแบบนี้เมื่อแก้ route
- ระบบจัดการข้อมูลผู้ป่วยและยา จึงห้ามนำข้อมูลจริงลงตัวอย่าง, logs, skills, test fixtures หรือรายงาน

## Auth และการเปิดเผยข้อมูลที่พบ

- Protected queue/patient API ใช้ session และ `requireAuth`; application accounts มี role `admin`/`staff`. Settings และ `/api/admin/users` ใช้ `requireRole('admin')`.
- Legacy HOSxP account login ยังคงตรวจ `opduser.passweb` และผูกเป็น role `staff`; app-account login ตรวจ scrypt password hash จาก app-owned `users`.
- Login เทียบค่า legacy `opduser.passweb` กับ MD5 digest ตาม implementation ปัจจุบัน; เป็น dependency ของระบบเดิม ไม่ใช่คำแนะนำให้นำไปใช้กับระบบใหม่
- session ใช้ in-memory store ตาม README; cookie ตั้ง `httpOnly`, `sameSite: strict` และ `secure` เมื่อ production
- `GET /api/display` และ `GET /api/display/stream` ไม่ใช้ `requireAuth` เพื่อให้หน้าจอแสดงผลอ่านคิวได้; Backend ต้องใช้ `services/nameMasker.js` และ allowlist ฟิลด์สำหรับจอ โดยห้ามส่ง HN, VN, เบอร์โทร หรือข้อมูลยา/วินิจฉัย
- `GET /api/display/settings` เปิดเผยความเร็วเสียงพูดคงที่ 1.20x และสถานะเสียง TV; `PUT /api/settings/voice-rate` คงไว้เพื่อรองรับโปรแกรมรุ่นเดิม แต่ไม่สามารถเปลี่ยนความเร็วจริงได้. การเปลี่ยนสถานะเสียงใช้ `PUT /api/settings` ที่รับเฉพาะ `{ voiceEnabled }` และต้องมี session login. Migrations `003_display_announcements_and_voice_rate.sql` และ `004_display_audio_enabled.sql` ใช้กับฐานข้อมูลแอปเท่านั้น.
- `DELETE /api/display/:channel` ยังคงต้อง login. ห้ามยกระดับ endpoint เปลี่ยนแปลงข้อมูลให้ public.
- ตาราง `users` ต้องอยู่ใน app database แยก; migration/seed ยังต้องรันโดยผู้ดูแลที่ยืนยัน target และ credentials ตามขั้นตอนที่ปลอดภัย.
- ไม่ได้ตรวจนโยบายคุ้มครองข้อมูลของหน่วยงานหรือยืนยันการตั้งค่า production

## หลักการเปลี่ยนแปลงในอนาคต

ก่อนแก้ route/schema ให้ตรวจหลักฐานที่เกี่ยวข้องใน `server.js`, `schema.sql`, `.env.example`, migration และ README; แยกผลกระทบต่อ HOSxP กับ app database; ขออนุมัติก่อนเปลี่ยน schema, สิทธิ์ DB, authentication behavior หรือการเผยแพร่ข้อมูล. อย่าอ้างว่าผ่าน test จนกว่าจะรันคำสั่งที่มีจริงและเก็บผลได้.
