import os
import re

def translate_file(filepath, translations):
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    for en, th in translations.items():
        content = content.replace(en, th)

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)

html_translations = {
    # index.html
    ">Dashboard<": ">หน้าหลัก<",
    ">History<": ">ประวัติ<",
    ">API<": ">เชื่อมต่อ API<",
    ">Settings<": ">ตั้งค่า<",
    "AI Ready": "AI พร้อมใช้งาน",
    "Semantic Legal Auditor v2.1": "ระบบตรวจสอบข้อกฎหมายเชิงอรรถศาสตร์ v2.1",
    "Decode the fine print.": "ถอดรหัสสัญญาที่ซับซ้อน",
    "Know what you sign.": "รู้ก่อนตกลง",
    "Upload any Terms of Service or EULA. Our map-reduce pipeline shards the document, extracts risk vectors, and surfaces plain-language findings in seconds.": "อัปโหลดเงื่อนไขการให้บริการ (ToS) หรือ EULA ระบบจะประมวลผลเอกสาร วิเคราะห์ความเสี่ยง และสรุปผลเป็นภาษาทั่วไปที่เข้าใจง่ายชั่วพริบตา",
    "Docs Audited": "เอกสารที่วิเคราะห์แล้ว",
    "Avg. Latency": "เวลาประมวลผลเฉลี่ย",
    "Accuracy Rate": "อัตราความแม่นยำ",
    "Upload ToS / EULA": "อัปโหลด ToS / EULA",
    "Ingest digital agreements for semantic auditing.": "นำเข้าสัญญาเพื่อเริ่มการทำงาน",
    "Drag &amp; drop file here or": "ลาก &amp; วางไฟล์ที่นี่ หรือ",
    ">browse<": ">เลือกไฟล์<",
    "PDF, TXT, DOCX &mdash; max 10 MB": "รองรับ PDF, TXT, DOCX &mdash; ไม่เกิน 10 MB",
    "Document Stream Preview": "พรีวิวเอกสารแบบเรียลไทม์",
    "Awaiting Upload": "รอไฟล์อัปโหลด",
    "Risk Dashboard": "วิเคราะห์ความเสี่ยง",
    "Security auditing and academic clause reduction.": "ตรวจสอบสัญญาและสรุปข้อความ",
    "Initiate Scan": "เริ่มการสแกน",
    "Chunking document": "เตรียมเอกสารและแบ่งส่วน",
    "Running Map Phase": "กำลังรัน Map Phase",
    "Reduce Phase": "กำลังรัน Reduce Phase",
    "Rendering Report": "กำลังสร้างรายงาน",
    "Awaiting document...": "รอการอัปโหลดไฟล์...",
    "Complexity Index": "ดัชนีความซับซ้อน",
    "Est. Reading Time": "เวลาอ่านโดยประมาณ",
    "Risk Score": "คะแนนความเสี่ยง",
    "Clauses Identified": "ข้อที่ถูกระบุ",
    "Flagged Clauses": "ความเสี่ยงที่พบ",
    "Audit History": "ประวัติการใช้งาน",
    "Previously analyzed documents": "เอกสารที่วิเคราะห์ไปแล้ว",
    "No history available.": "ยังไม่มีประวัติการใช้งาน",
    "API Integration": "การเชื่อมต่อ API",
    "Embed The Digital Jurist engine in your own product": "เข้าถึงเอนจินการวิเคราะห์เพื่อนำไปใช้งานต่อ",
    "Submit a document URL or base64 payload for asynchronous risk analysis.": "ส่ง URL ของเอกสารหรือข้อมูล base64 เพื่อเริ่มวิเคราะห์",
    "Retrieve a completed risk report by job ID including all flagged clauses.": "ดึงรายงานความเสี่ยงและผลลัพธ์ด้วย Job ID",
    "List all past audit jobs with timestamps and summary risk scores.": "ดึงประวัติการสแกนความเสี่ยงทั้งหมด",
    "Your API Key": "ตั้งค่า API Key ทดสอบ",
    "Copy Key": "คัดลอก Key",
    "Scanning footer metadata…": "กำลังตรวจสอบ metadata ของเอกสาร…",
    "Not legal advice. For informational purposes only.": "ไม่ใช่คำแนะนำทางกฎหมาย ใช้เพื่อเป็นข้อมูลเบื้องต้นเท่านั้น"
}

app_translations = {
    # app.js
    "Unsupported file type. Please upload a PDF, TXT, or DOCX.": "ไฟล์ไม่รองรับ โปรดอัปโหลด PDF, TXT หรือ DOCX",
    "File is ' + mb + ' MB \\u2014 limit is 10 MB.": "ไฟล์มีขนาด ' + mb + ' MB \\u2014 รับได้สูงสุด 10 MB",
    "Drag &amp; drop file here or <span class=\"dropzone__browse\">browse</span>": "ลาก &amp; วางไฟล์ที่นี่ หรือ <span class=\"dropzone__browse\">เลือกไฟล์</span>",
    "PDF, TXT, DOCX \\u2014 max 10 MB": "รองรับ PDF, TXT, DOCX \\u2014 สูงสุด 10 MB",
    "\\u2713 Selected: <strong>": "\\u2713 เลือกไฟล์: <strong>",
    "Drop another file to replace": "ลากไฟล์มาอีกครั้งเพื่อแทนที่",
    "queued for analysis": "รอคิววิเคราะห์",
    "Live Preview": "พรีวิวสด",
    "Processing": "กำลังทำงาน",
    "File exceeds 10 MB limit.": "ขนาดไฟล์เกิน 10 MB",
    "ingested \\u2014 starting analysis\\u2026": "อยู่ในระบบแล้ว \\u2014 กำลังเริ่มวิเคราะห์\\u2026",
    "Analysing\\u2026": "กำลังวิเคราะห์\\u2026",
    "Preparing document...": "กำลังเตรียมเอกสาร...",
    "Extracting text...": "กำลังถอดข้อความ...",
    "Mapping risks...": "กำลังแสกนความเสี่ยง...",
    "chunks analysed": "ส่วน ที่วิเคราะห์แล้ว",
    "Reducing & formatting...": "สรุปข้อมูลผลลัพธ์...",
    "Analysis Complete": "วิเคราะห์สำเร็จ",
    "Semantic scan complete!": "แสกนเอกสารเรียบร้อย!",
    "No predatory clauses identified.": "ไม่พบความเสี่ยงหรือเงื่อนไขซ่อนเร้น",
    "Risk Identified": "พบความเสี่ยง",
    "Detected: Just now": "ตรวจพบ: เมื่อสักครู่",
    "Complexity: <strong>": "ความซับซ้อน: <strong>",
    "Unknown Clause": "เงื่อนไขไม่ทราบชื่อ",
    "Plain-Language Summary": "สรุปความเข้าใจง่าย",
    "Academic Analysis": "บทวิเคราะห์เชิงลึก",
    "Analysis powered by AI\\u2026": "วิเคราะห์โดยขุมพลัง AI\\u2026",
    "API key copied!": "คัดลอก API key แล้ว!",
    "Copied!": "คัดลอก!",
    "Updated ' + Math.floor(diff / 60) + 'm ago": "อัปเดต ' + Math.floor(diff / 60) + ' นาทีที่แล้ว",
    "Updated ' + diff + 's ago": "อัปเดต ' + diff + ' วินาทีที่แล้ว",
    "SAFE": "ปลอดภัย"
}

translate_file('c:/NLP Project/Web/index.html', html_translations)
translate_file('c:/NLP Project/Web/app.js', app_translations)

print("Web UI has been translated to Thai successfully.")
