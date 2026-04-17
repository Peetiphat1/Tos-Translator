# ⚖️ ToS Translator – The Digital Jurist

**ToS Translator** is an AI-powered legal auditor that instantly decodes complex, jargon-heavy Terms of Service (ToS) and End User License Agreements (EULAs). By uploading a contract, users receive a real-time, plain-language breakdown of predatory clauses, privacy risks, and hidden traps—translated into easy-to-understand conversational Thai.

![UI Concept](https://img.shields.io/badge/Status-Beta-blue)
![Python Backend](https://img.shields.io/badge/Backend-FastAPI-009688?logo=fastapi)
![Frontend](https://img.shields.io/badge/Frontend-Vanilla_JS_&_CSS-f7df1e?logo=javascript)

🌐 **Live Demo:** [https://tos-translator.onrender.com/](https://tos-translator.onrender.com/)

---

## 🌟 Key Features

* **Instant Document Streaming:** Upload PDF, DOCX, or TXT formats (up to 10MB) and watch as the system parses the text in real-time.
* **Map-Reduce Risk Pipeline:** Utilizes targeted NLP processing chunks to scan for Lexical and Attachment ambiguities.
* **Plain Thai "Grand Summary":** Automatically converts legalese into conversational, actionable warnings.
* **Granular Risk Categorization:** Categorizes severity (CRITICAL, HIGH, MEDIUM, LOW) based on factors like IP Loss, Account Ban potential, and Forced Arbitration.
* **Model Agnostic:** Backend natively supports multiple LLM providers: **OpenTyphoon (SCB 10X)**, **Groq (Llama-3)**, and **OpenAI (GPT-4o)**.

---

## 🛠️ Technology Stack

* **Frontend:** Vanilla HTML, CSS, JavaScript (No modern heavy frameworks, highly optimized and responsive).
* **Backend:** Python + FastAPI for asynchronous LLM orchestration.
* **Parsers:** `pypdf` for PDF extraction, `python-docx` for word documents.
* **LLM Integrations:** `openai` SDK compatible integrations.

---

## 🚀 Quick Start (Local Setup)

### Prerequisites
* Python 3.9+
* Node.js (Optional, but useful for tunneling tools)

### 1. Clone the repository
```bash
git clone https://github.com/Peetiphat1/Tos-Translator.git
cd Tos-Translator
```

### 2. Install Dependencies
```bash
pip install -r requirements.txt
```

### 3. Configure the Environment
Create a `.env` file in the root directory (the backend will automatically load it) and configure your chosen LLM. We recommend Groq or Typhoon for testing.

```env
# Choose: "typhoon", "groq", or "openai"
LLM_PROVIDER=typhoon
API_KEY=your_actual_api_key_here
```

### 4. Run the Local Server
```bash
uvicorn server:app --host 127.0.0.1 --port 8000
```
Then visit `http://127.0.0.1:8000` in your browser. The frontend files (HTML/CSS/JS) are served statically over the same port as the API!

---

## ☁️ Live Testing

If you prefer not to set up the local server, you can test the application live right here:  
**[https://tos-translator.onrender.com/](https://tos-translator.onrender.com/)**

> **⏳ Note on the Live Server:** 
> The live server runs on a free instance that will "go to sleep" after **15 minutes of inactivity**. If you load the site after it has gone to sleep, it will take about **50 seconds** to wake back up. Once awake, the app will run normally and instantly.

---

## 🛡️ Important Disclaimer

The Digital Jurist System is an **academic/portfolio project** and **is not legal advice**. The AI may occasionally miss nuanced legal context or hallucinate clauses. It is designed to act as an educational early-warning system for consumer empowerment, not a replacement for a qualified attorney.

---

*Built for academic submission and legal-tech innovation.*
