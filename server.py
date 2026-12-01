import os
import json
import logging
import asyncio

logging.basicConfig(level=logging.INFO)

# ── Load .env file manually — no external packages needed ──────────────────
def _load_env(path: str = ".env") -> None:
    try:
        with open(path, encoding="utf-8") as _f:
            for _line in _f:
                _line = _line.strip()
                if not _line or _line.startswith("#") or "=" not in _line:
                    continue
                _key, _, _val = _line.partition("=")
                _key = _key.strip()
                _val = _val.strip().strip('"').strip("'")
                if _key and _key not in os.environ:   # don't override real env vars
                    os.environ[_key] = _val
        logging.info(".env loaded successfully")
    except FileNotFoundError:
        logging.warning(".env file not found — using system environment variables only")

_load_env()
from typing import List, Dict, Literal, Type
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, TypeAdapter, field_validator
from pypdf import PdfReader
from docx import Document
import openai

# --- Configuration ---
# Set LLM_PROVIDER env var to: "mock" | "groq" | "openai" | "typhoon"
# Set API_KEY env var to your key for the chosen provider.
# Groq is recommended: free tier at https://console.groq.com
LLM_PROVIDER = os.environ.get("LLM_PROVIDER", "mock")
API_KEY       = os.environ.get("API_KEY", "")

PROVIDER_CONFIG = {
    "groq": {
        "base_url": "https://api.groq.com/openai/v1",
        "model":    "llama-3.3-70b-versatile",
        "label":    "Llama-3.3-70B via Groq"
    },
    "openai": {
        "base_url": "https://api.openai.com/v1",
        "model":    "gpt-4o-mini",
        "label":    "GPT-4o-mini (OpenAI)"
    },
    "typhoon": {
        "base_url": "https://api.opentyphoon.ai/v1",
        "model":    "typhoon-v2.5-30b-a3b-instruct",
        "label":    "Typhoon-v2.5-30B-A3B (SCB 10X)"
    },
}

USE_MOCK_LLM = (LLM_PROVIDER == "mock")

client = None
if not USE_MOCK_LLM:
    cfg = PROVIDER_CONFIG.get(LLM_PROVIDER)
    if not cfg:
        logging.warning(f"Unknown LLM_PROVIDER '{LLM_PROVIDER}', falling back to mock.")
        USE_MOCK_LLM = True
    elif not API_KEY:
        logging.warning(f"LLM_PROVIDER='{LLM_PROVIDER}' but API_KEY is not set. Falling back to mock.")
        USE_MOCK_LLM = True
    else:
        client = openai.OpenAI(api_key=API_KEY, base_url=cfg["base_url"], timeout=180.0)
        logging.info(f"LLM backend: {cfg['label']}, model: {cfg['model']}")

app = FastAPI(title="ToS Translator API")

from fastapi.middleware.cors import CORSMiddleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Allow any frontend like Live Server
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Setup logging
logging.basicConfig(level=logging.INFO)

MAP_PROMPT = """
Act as an Expert Legal Auditor and Consumer Protection Advocate.
I will provide you with a chunk of text from a Digital Terms of Service (ToS) or EULA. 

Your task is to extract predatory clauses and potential risks to the user.
Apply the following NLP Ambiguity resolution rules:
1. Lexical Ambiguity: Interpret words like "สงวนสิทธิ์" (reserve the right) not as protection, but as the company claiming unilateral power.
2. Attachment Ambiguity: Always evaluate vague scope using the "Worst-case scenario" for the user to maximize warning effectiveness.

Extract the risks and output ONLY in the following strict JSON array format. If no risks are found in this chunk, output an empty array [].

JSON Structure:
[
  {
    "category_en": "Account Ban / IP Loss / Privacy Risk / Arbitration / Other",
    "severity": "CRITICAL" | "HIGH" | "MEDIUM" | "LOW",
    "clause_section": "Reference the section number or snippet (e.g., ข้อ 12.4)",
    "extracted_risk_th": "สรุปความเสี่ยงสั้นๆ เป็นภาษาไทย",
    "complexity": "High" | "Medium" | "Low",
    "original_text_quote": "The exact verbatim original text from the document that caused this risk"
  }
]

Document Chunk to Analyze:
"""

REDUCE_PROMPT = """
Act as a UX Copywriter and Consumer Rights Advocate.
I will provide you with a combined JSON list of extracted legal risks from a ToS/EULA document.

Your task is to perform Deduplication (remove repetitive risks) and Style Transfer (translate complex Legalese into "Plain Thai" conversational language). 
Select only the top 3 to 5 most dangerous points to form a "Grand Summary".

Output ONLY in the following strict JSON array format so it can be parsed directly into a Web Dashboard UI.

JSON Structure:
[
  {
    "ui_tag": "CRITICAL" | "HIGH" | "MEDIUM",
    "section_ref": "e.g., ข้อ 12.4",
    "title_en": "Short English Title (e.g., Account Ban & No Refund)",
    "description_th": "คำอธิบายภาษาพูดแบบ Plain Thai ที่อ่านแล้วเข้าใจทันทีว่าเสียเปรียบอย่างไร",
    "complexity_label": "High" | "Critical" | "Medium",
    "original_text_quote": "Preserve the exact original_text_quote from the map data"
  }
]

Combined Map Data:
"""

# --- Output schemas: every LLM reply is checked before it is used ---
Severity = Literal["CRITICAL", "HIGH", "MEDIUM", "LOW"]

def _upper(value):
    return value.strip().upper() if isinstance(value, str) else value

class MapRisk(BaseModel):
    category_en: str = Field(min_length=1)
    severity: Severity
    clause_section: str = ""
    extracted_risk_th: str = Field(min_length=1)
    complexity: str = "Medium"
    original_text_quote: str = Field(min_length=1)

    _normalise = field_validator("severity", mode="before")(_upper)

class SummaryRisk(BaseModel):
    ui_tag: Severity
    section_ref: str = ""
    title_en: str = Field(min_length=1)
    description_th: str = Field(min_length=1)
    complexity_label: str = "Medium"
    original_text_quote: str = ""

    _normalise = field_validator("ui_tag", mode="before")(_upper)

def parse_risks(raw: str, schema: Type[BaseModel]) -> List[Dict]:
    """Parse an LLM reply. Raises ValueError if it is not a valid list of risks."""
    data = json.loads(raw)
    return [item.model_dump() for item in TypeAdapter(List[schema]).validate_python(data)]

def ask_for_risks(prompt: str, schema: Type[BaseModel], attempts: int = 2) -> List[Dict]:
    """Call the LLM and ask again if the reply fails validation."""
    for attempt in range(1, attempts + 1):
        raw = run_llm(prompt)
        try:
            return parse_risks(raw, schema)
        except ValueError as e:  # covers bad JSON and Pydantic errors
            logging.warning(f"Invalid LLM output (attempt {attempt}/{attempts}): {e}")
            if attempt == attempts:
                raise

def extract_text(file: UploadFile) -> str:
    content = ""
    try:
        if file.filename.lower().endswith(".pdf"):
            pdf = PdfReader(file.file)
            for page in pdf.pages:
                text = page.extract_text()
                if text:
                    content += text + "\n"
        elif file.filename.lower().endswith(".docx"):
            doc = Document(file.file)
            for para in doc.paragraphs:
                content += para.text + "\n"
        else:
            # Assume txt
            content = file.file.read().decode("utf-8")
    except Exception as e:
        logging.error(f"Error extracting text: {e}")
        raise HTTPException(status_code=400, detail="Could not read file contents.")
    finally:
        file.file.seek(0)
    return content

def chunk_text(text: str, chunk_size: int = 2500, overlap: int = 200) -> List[str]:
    chunks = []
    start = 0
    num_chars = len(text)
    while start < num_chars:
        end = min(start + chunk_size, num_chars)
        chunks.append(text[start:end])
        if end >= num_chars:
            break
        start += (chunk_size - overlap)
    return chunks

def run_llm(prompt: str, json_mode: bool = True) -> str:
    if USE_MOCK_LLM:
        return "[]"

    cfg   = PROVIDER_CONFIG.get(LLM_PROVIDER, {})
    model = cfg.get("model", "gpt-4o-mini")

    try:
        response = client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": "You are a helpful assistant that outputs only valid JSON arrays. Do not wrap in markdown code blocks."},
                {"role": "user",   "content": prompt}
            ],
            temperature=0.1,
            max_tokens=8192,
        )

        content = response.choices[0].message.content.strip()

        # Strip potential markdown fences
        for fence in ("```json", "```"):
            if content.startswith(fence):
                content = content[len(fence):]
        if content.endswith("```"):
            content = content[:-3]

        return content.strip()
    except Exception as e:
        logging.error(f"LLM API Error ({LLM_PROVIDER}): {e}")
        raise Exception(f"LLM API Error ({LLM_PROVIDER}): {e}")

@app.post("/v1/analyze")
async def analyze_document(file: UploadFile = File(...)):
    logging.info(f"Received file for analysis: {file.filename}")
    
    async def process_stream():
        if USE_MOCK_LLM:
            yield json.dumps({"action": "status", "stage": "chunking", "message": "Extracting text from mock document..."}) + "\n"
            await asyncio.sleep(0.3)
            mock_preview = [
                {"index": 0, "text": "ข้อ 12.4: We reserve the right to modify, suspend, or discontinue the Service (or any part or content thereof) at any time with or without notice to you. You agree that we will not be liable to you or to any third party for any modification, suspension, or discontinuance of the Service."},
                {"index": 1, "text": "ข้อ 15.1 (IP): By using the Services, you grant us a worldwide, non-exclusive, royalty-free, sublicensable and transferable license to use, reproduce, distribute, prepare derivative works of, display, and perform the User Content in connection with the Service and our business."},
                {"index": 2, "text": "ข้อ 22.7 (ARB): Any dispute, claim or controversy arising out of or relating to this Agreement shall be determined by binding arbitration before one arbitrator. You agree to give up your right to go to court to assert or defend your rights under this contract."}
            ]
            yield json.dumps({"action": "preview", "chunks": mock_preview}) + "\n"
            yield json.dumps({"action": "status", "stage": "map", "message": "0 / 4 chunks completed", "completed": 0, "total": 4}) + "\n"
            
            for i in range(1, 5):
                await asyncio.sleep(0.2)
                yield json.dumps({"action": "status", "stage": "map", "message": f"{i} / 4 chunks completed", "completed": i, "total": 4, "mapped_items": i}) + "\n"
            
            yield json.dumps({"action": "status", "stage": "reduce", "message": "Aggregating mock risk vectors..."}) + "\n"
            await asyncio.sleep(0.3)
            
            mock_response = [
                {
                    "title_en": "Account Ban & No Refund",
                    "ui_tag": "CRITICAL",
                    "section_ref": "ข้อ 12.4",
                    "description_th": "บริษัทสามารถระงับบัญชีของคุณและยกเลิกบริการได้ทุกเมื่อโดยไม่ต้องแจ้งล่วงหน้า และคุณจะเสียสิทธิ์ในการขอคืนเงินใดๆ ที่เหลืออยู่",
                    "complexity_label": "High"
                },
                {
                    "title_en": "IP Loss",
                    "ui_tag": "HIGH",
                    "section_ref": "ข้อ 15.1",
                    "description_th": "เนื้อหาทั้งหมดที่คุณสร้างขึ้นจะตกเป็นกรรมสิทธิ์ของบริษัท รวมถึงบริษัทสามารถนำผลงานของคุณไปใช้กับระบบ AI ได้ตลอดไปโดยไม่ต้องจ่ายค่าลิขสิทธิ์",
                    "complexity_label": "High"
                },
                {
                    "title_en": "Privacy Risk",
                    "ui_tag": "MEDIUM",
                    "section_ref": "ข้อ 8.2",
                    "description_th": "แอปพลิเคชันจะสแกนไฟล์ส่วนตัวของคุณที่อยู่นอกโฟลเดอร์ติดตั้ง เพื่อ 'ตรวจสอบความเข้ากันได้' ซึ่งทำให้แอปเข้าถึงข้อมูลเมตาของระบบได้",
                    "complexity_label": "Medium"
                },
                {
                    "title_en": "Mandatory Arbitration",
                    "ui_tag": "LOW",
                    "section_ref": "ข้อ 22.7",
                    "description_th": "คุณยอมสละสิทธิ์ในการฟ้องร้องแบบกลุ่มและต้องใช้วิธีการอนุญาโตตุลาการในการระงับข้อพิพาทเท่านั้น",
                    "complexity_label": "Low"
                }
            ]
            yield json.dumps({"action": "complete", "data": mock_response}) + "\n"
            return

        # REAL EXECUTION PIPELINE
        try:
            yield json.dumps({"action": "status", "stage": "chunking", "message": f"Extracting text from {file.filename}..."}) + "\n"
            text = extract_text(file)
            if not text.strip():
                yield json.dumps({"action": "error", "message": "Document contains no text."}) + "\n"
                return
                
            chunks = chunk_text(text, 2500, 200)
            logging.info(f"Chunked document into {len(chunks)} parts.")

            # Send raw-text preview to the frontend Document Stream panel
            preview_segs = [{"index": i, "text": ch[:400].strip()} for i, ch in enumerate(chunks)]
            yield json.dumps({"action": "preview", "chunks": preview_segs}) + "\n"
            
            yield json.dumps({"action": "status", "stage": "map", "message": f"0 / {len(chunks)} chunks completed", "completed": 0, "total": len(chunks)}) + "\n"
            
            # 1. MAP PHASE
            all_mapped_risks = []
            
            async def process_map_chunk(idx, chunk_text):
                logging.info(f"Processing chunk {idx+1}/{len(chunks)}")
                full_prompt = f"{MAP_PROMPT}\\n{chunk_text}"
                try:
                    return await asyncio.to_thread(ask_for_risks, full_prompt, MapRisk)
                except Exception as e:
                    logging.error(f"Error in Map phase for chunk {idx}: {e}")
                    raise Exception(f"Analysis failed during processing: {str(e)}")

            map_tasks = [process_map_chunk(i, ch) for i, ch in enumerate(chunks)]
            completed = 0
            
            for coro in asyncio.as_completed(map_tasks):
                mapped_risks = await coro
                if mapped_risks:
                    all_mapped_risks.extend(mapped_risks)
                
                completed += 1
                yield json.dumps({
                    "action": "status", 
                    "stage": "map", 
                    "message": f"{completed} / {len(chunks)} chunks completed", 
                    "completed": completed, 
                    "total": len(chunks),
                    "mapped_items": len(all_mapped_risks)
                }) + "\n"
                
            if not all_mapped_risks:
                yield json.dumps({"action": "complete", "data": []}) + "\n"
                return

            # 2. REDUCE PHASE
            severity_order = {"CRITICAL": 0, "HIGH": 1, "MEDIUM": 2, "LOW": 3}
            filtered_risks = sorted(all_mapped_risks, key=lambda x: severity_order.get(str(x.get("severity", "")).upper(), 4))
            filtered_risks = filtered_risks[:25] # Limit to top 25 risks to prevent context overflow

            yield json.dumps({"action": "status", "stage": "reduce", "message": "Aggregating risk vectors..."}) + "\n"
            logging.info("Starting Reduce phase...")
            
            aggregated_str = json.dumps(filtered_risks, ensure_ascii=False, indent=2)
            reduce_prompt_full = f"{REDUCE_PROMPT}\n{aggregated_str}"
            
            try:
                import time
                start_t = time.time()
                reduce_task = asyncio.create_task(
                    asyncio.to_thread(ask_for_risks, reduce_prompt_full, SummaryRisk)
                )
                
                while not reduce_task.done():
                    elapsed = int(time.time() - start_t)
                    # For Thai UI consistency 
                    yield json.dumps({
                        "action": "status", 
                        "stage": "reduce", 
                        "message": f"Summarizing risks... ({elapsed}s elapsed)"
                    }) + "\n"
                    await asyncio.sleep(1)
                    
                final_risks = reduce_task.result()
            except Exception as e:
                logging.error(f"Error in Reduce phase: {e}")
                final_risks = []
                for r in filtered_risks[:5]:
                    final_risks.append({
                        "ui_tag": r.get("severity", "MEDIUM").upper() if r.get("severity") else "MEDIUM",
                        "section_ref": r.get("clause_section", "Unknown"),
                        "title_en": r.get("category_en", "Risk Identified"),
                        "description_th": r.get("extracted_risk_th", "พบความเสี่ยงในสัญญา (Fallback)"),
                        "complexity_label": r.get("complexity", "Medium").title() if r.get("complexity") else "Medium",
                        "original_text_quote": r.get("original_text_quote", "ไม่มีข้อความต้นฉบับ")
                    })

            import math
            yield json.dumps({
                "action": "complete", 
                "data": final_risks,
                "raw_risks": all_mapped_risks,
                "stats": {
                    "complexity_score": min(100, 40 + len(chunks) * 2 + len(all_mapped_risks) * 2),
                    "read_time_min": max(1, math.ceil((len(chunks) * 500) / 200)),
                    "clauses": len(all_mapped_risks),
                    "risks": len(final_risks),
                    "level": final_risks[0]["ui_tag"].upper() if len(final_risks) > 0 and final_risks[0].get("ui_tag") else "INFO"
                }
            }) + "\n"
            
        except Exception as err:
            logging.error(f"Pipeline error: {str(err)}")
            yield json.dumps({"action": "error", "message": str(err)}) + "\n"

    return StreamingResponse(process_stream(), media_type="application/x-ndjson")

app.mount("/", StaticFiles(directory=".", html=True), name="static")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000)
