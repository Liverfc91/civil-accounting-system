# ระบบบัญชีแผนกวิชาช่างโยธา (Civil Department Accounting System)

ระบบบริหารจัดการบัญชี รายรับ-รายจ่าย งบประมาณ และการกระทบยอดธนาคาร สำหรับแผนกวิชาช่างโยธา (รองรับทั้งคอมพิวเตอร์และมือถือ/PWA โดยคงโครงสร้าง Google Sheets Schema v2 เดิมไว้ 100%)

## โครงสร้างโปรเจกต์
- `index.html`: เว็บแอปพลิเคชัน Frontend **ไฟล์หลักไฟล์เดียว — แก้ไขที่ไฟล์นี้เท่านั้น** (Optimistic UI, Sync Queue, Inline Calculator `+ - × ÷ =`, Quick Edit, Mobile Bottom Nav, PWA)
- `index_บัญชีแผนก_Dev..html`: หน้าพาไป `index.html` อัตโนมัติ (เก็บไว้ให้ลิงก์/บุ๊กมาร์กเดิมยังใช้ได้)
- `archive/`: ไฟล์เวอร์ชันเก่า เก็บไว้อ้างอิง ไม่ได้ใช้งาน
- `manifest.webmanifest` และ `sw.js`: ไฟล์ตั้งค่า PWA สำหรับปักหมุดลงหน้าจอมือถือ
- `google_apps_script_v2.gs`: Google Apps Script Backend (API เชื่อมต่อกับ Google Sheets Schema v2)
- `LOGO-web.png`: โลโก้แผนก/ระบบ
- `docs/superpowers/specs/`: เอกสารออกแบบระบบ
- `instructions_*.txt`: เอกสารคำแนะนำและสเปกระบบแต่ละเฟส

## วิธีเปิดใช้งานบนมือถือ (GitHub Pages ฟรี)
1. Push โค้ดในโฟลเดอร์นี้ขึ้น GitHub Repository
2. ไปที่ **Settings > Pages > Build and deployment** เลือก Source เป็น `Deploy from a branch` และเลือก Branch `main` / `/ (root)` แล้วกด Save
3. เปิดลิงก์ `https://<username>.github.io/<repo>/` บนคอมพิวเตอร์แล้วเข้าสู่ระบบ
4. ไปที่ **ตั้งค่าระบบ > ส่งการตั้งค่าไปมือถือ (QR Code / ลิงก์)** แล้วใช้มือถือสแกน QR Code เพื่อเปิดใช้งานพร้อมเชื่อมต่อ Google Sheets ทันที (สามารถกด "เพิ่มลงหน้าจอหลัก" เพื่อใช้เหมือนแอปได้)

## เปลี่ยน Security Token (ทำตามลำดับ ไม่ให้ข้อมูลหาย)
1. **อัปเดตหน้าเว็บก่อน** (push `index.html` ขึ้น GitHub Pages) แล้วเปิดแอปบนทุกเครื่องหนึ่งครั้ง และรอให้ซิงค์จนไม่มีรายการค้าง
2. ใน Google Apps Script: วางโค้ดจาก `google_apps_script_v2.gs` แทนของเดิม → **Deploy > Manage deployments > แก้ไข (✏️) > Version: New version > Deploy** (ใช้ deployment เดิม URL จะไม่เปลี่ยน) — ถึงขั้นนี้ Token เดิมยังใช้ได้ ทุกเครื่องยังซิงค์ตามปกติ
3. ใน Editor เลือกฟังก์ชัน `setNewSecretToken` → **Run** → เปิด **Execution log** คัดลอก Token ใหม่ (ตั้งแต่นี้ Token เดิมใช้ไม่ได้)
4. บนคอมพิวเตอร์: **ตั้งค่าระบบ > Security Token** วาง Token ใหม่ → บันทึก → ทดสอบการเชื่อมต่อ
5. ส่งต่อมือถือด้วย **ส่งการตั้งค่าไปมือถือ (QR Code)** — รายการที่บันทึกระหว่างนี้จะค้างในคิวและส่งขึ้นเองเมื่อใส่ Token ถูกต้อง ไม่หาย
6. ถ้า Cloudflare Worker (`*.workers.dev`) มีการเก็บ/ใส่ Token ไว้ในโค้ด Worker ให้แก้เป็น Token ใหม่ด้วย

## PIN เข้าสู่ระบบ
- PIN เริ่มต้นคือ `1234` เปลี่ยนได้ที่ **ตั้งค่าระบบ > เปลี่ยน PIN** (แยกแต่ละเครื่อง/เบราว์เซอร์)
- ถ้าลืม PIN: ข้อมูลที่ซิงค์ขึ้น Google Sheets แล้วไม่หาย แต่ข้อมูลในเครื่องที่ยังไม่ซิงค์จะเปิดไม่ได้
