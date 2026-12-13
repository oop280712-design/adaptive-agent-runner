# Adaptive Agent Runner

ระบบตัวอย่าง AI coding assistant ที่รับงานจากเว็บมือถือหรือ API, ตรวจจับรูปแบบแอป, สร้าง/แก้ไฟล์ใน workspace ที่กำหนด และตรวจสอบไฟล์ก่อนรายงานผล

## เริ่มใช้งาน

ต้องใช้ Node.js 20 ขึ้นไป

```sh
npm install
cp .env.example .env
```

แก้ `.env` ให้ `ACCESS_TOKEN` เป็น secret สุ่มยาวอย่างน้อย 32 ตัวอักษร (ห้าม commit ไฟล์ `.env`) และตั้ง `AI_API_KEY` หากต้องการใช้โมเดล OpenAI-compatible หากไม่ตั้ง API key ระบบจะสร้าง starter scaffold ตามชนิดแอปโดยไม่เรียกบริการภายนอก

```sh
npm test
npm run check
npm start
```

เปิด `http://localhost:3000` แล้ววาง `ACCESS_TOKEN` ในหน้าจอเพื่อส่งงาน สำหรับมือถือให้เผยแพร่ผ่าน HTTPS/reverse proxy ที่เชื่อถือได้ และตั้ง `HOST=0.0.0.0` เฉพาะเมื่อจำเป็น อย่าเปิด port สู่สาธารณะโดยไม่มี TLS และ firewall

## รูปแบบแอป

เลือก `auto`, `pwa`, `script`, `game` หรือ `tool` ในหน้าเว็บ/API โหมด `auto` ดู marker ใน workspace เช่น `manifest.webmanifest`, `package.json`, `pyproject.toml`, `project.godot` และโฟลเดอร์ `scripts/` ก่อนใช้ชนิดทั่วไป ระบบที่ยังไม่มีไฟล์จะสร้าง starter ที่เหมาะกับชนิดแอป

## API สำหรับแอปภายนอก / webhook

ทุก API ยกเว้น `GET /api/health` ต้องส่ง `Authorization: Bearer <ACCESS_TOKEN>`:

```sh
curl -X POST http://localhost:3000/api/tasks \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"prompt":"สร้างหน้าเริ่มต้นสำหรับแอป","appType":"auto"}'
```

การตอบกลับมี `id` สำหรับติดตามด้วย `GET /api/tasks/:id` (ส่ง authorization header เช่นเดิม) งานและคิวเก็บในหน่วยความจำ จึงหายเมื่อ process restart และเหมาะกับการรัน instance เดียว

## ความปลอดภัยและขอบเขต

- Agent แก้ไขได้เฉพาะไฟล์ใต้ `WORKSPACE_ROOT`; ไม่มี shell tool ที่โมเดลเรียกได้ และไม่มีคำสั่งลบไฟล์
- API ใช้ bearer token และจำกัดอัตราเรียก คำสั่งตรวจสอบที่อาจรันโค้ดในโปรเจกต์ (เช่น `npm test`) จำกัดไว้ในรายการคงที่ และต้องกดยืนยันอย่างชัดเจนทุกครั้งในหน้าจอหรือส่ง `{"confirm":true}` ผ่าน API
- แนะนำให้รันใน container/VM แบบสิทธิ์ต่ำและ workspace แยก อย่ารันบนเครื่องที่มีข้อมูลสำคัญหากไม่ได้แยก sandbox
- เนื้อหา prompt และไฟล์ที่ส่งให้โมเดลอาจถูกส่งไปยังผู้ให้บริการตาม `AI_BASE_URL`; ตรวจนโยบายข้อมูลก่อนใช้งาน
- คิวเป็น in-memory; ให้ใช้ private network หรือ reverse proxy ที่ทำ authentication เพิ่มเมื่อต้องเชื่อมจากมือถือผ่านอินเทอร์เน็ต

## โครงสร้าง

| Path | หน้าที่ |
| --- | --- |
| `src/server.js` | โหลด environment และเริ่ม HTTP server |
| `src/app.js` | API, authentication, rate limiting และ static UI |
| `src/agent/adaptive-builder.js` | ตรวจจับชนิดแอปและสร้างแผน/ไฟล์จาก AI หรือ starter |
| `src/agent/job-runner.js` | คิวงาน Plan → Create/Edit → Verify และสถานะ |
| `src/agent/workspace.js` | ตรวจ path และเขียน/ตรวจไฟล์ใน workspace |
| `src/agent/command-runner.js` | รายการคำสั่งคงที่ที่ต้องยืนยันก่อนรัน |
| `public/` | UI responsive สำหรับมือถือ |
| `test/` | การทดสอบ unit ด้วย Node test runner |
| `.env.example` | ตัวอย่างค่าตั้งต้นโดยไม่มี credentials |
