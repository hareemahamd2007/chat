 import os, re, json
from pathlib import Path
from flask import Flask, render_template, request, jsonify
from werkzeug.utils import secure_filename
from pypdf import PdfReader
from openai import OpenAI

BASE_DIR = Path(__file__).resolve().parent
UPLOAD_DIR = BASE_DIR / "uploads"
DATA_FILE = BASE_DIR / "library.json"
UPLOAD_DIR.mkdir(exist_ok=True)

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 20 * 1024 * 1024  # 20 MB per upload
app.config["UPLOAD_FOLDER"] = str(UPLOAD_DIR)
ALLOWED_CLASSES = [f"Class {i}" for i in range(1, 9)]
ALLOWED_EXTENSIONS = {"pdf"}

def load_library():
    if DATA_FILE.exists():
        try:
            return json.loads(DATA_FILE.read_text(encoding="utf-8"))
        except Exception:
            return []
    return []

def save_library(items):
    DATA_FILE.write_text(json.dumps(items, ensure_ascii=False, indent=2), encoding="utf-8")

def allowed_file(name):
    return "." in name and name.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS

def split_text(text, size=1100, overlap=160):
    text = re.sub(r"\s+", " ", text).strip()
    if not text:
        return []
    chunks, start = [], 0
    while start < len(text):
        end = min(len(text), start + size)
        chunks.append(text[start:end])
        if end == len(text):
            break
        start = end - overlap
    return chunks

@app.get("/")
def home():
    return render_template("index.html", classes=ALLOWED_CLASSES)

@app.get("/api/library")
def library():
    items = load_library()
    return jsonify([{"class_name": x["class_name"], "subject": x["subject"], "filename": x["filename"]} for x in items])

@app.post("/api/upload")
def upload_pdf():
    class_name = request.form.get("class_name", "")
    subject = request.form.get("subject", "").strip()
    file = request.files.get("pdf")
    if class_name not in ALLOWED_CLASSES:
        return jsonify(error="Please select a valid class (1–8)."), 400
    if not subject:
        return jsonify(error="Please enter the subject name."), 400
    if not file or not file.filename:
        return jsonify(error="Please choose a PDF file."), 400
    if not allowed_file(file.filename):
        return jsonify(error="Only PDF files are supported."), 400

    safe_name = secure_filename(file.filename)
    stored_name = f"{class_name.replace(' ', '')}_{secure_filename(subject)}_{safe_name}"
    path = UPLOAD_DIR / stored_name
    file.save(path)

    try:
        reader = PdfReader(str(path))
        pages = []
        for page_num, page in enumerate(reader.pages, start=1):
            pages.append({"page": page_num, "text": page.extract_text() or ""})
        full_text = "\n".join(p["text"] for p in pages)
        if not full_text.strip():
            path.unlink(missing_ok=True)
            return jsonify(error="This PDF has no selectable text. It may be scanned; please upload a text-based PDF."), 400
        chunks = []
        for p in pages:
            for chunk in split_text(p["text"]):
                chunks.append({"page": p["page"], "text": chunk})
        items = load_library()
        items = [x for x in items if not (x["class_name"] == class_name and x["subject"].lower() == subject.lower() and x["filename"] == safe_name)]
        items.append({
            "class_name": class_name, "subject": subject, "filename": safe_name,
            "stored_name": stored_name, "chunks": chunks
        })
        save_library(items)
        return jsonify(message=f"Uploaded {safe_name} successfully. {len(pages)} pages processed.")
    except Exception as e:
        path.unlink(missing_ok=True)
        return jsonify(error=f"Could not read this PDF: {str(e)}"), 400

def relevant_chunks(class_name, subject, question, limit=7):
    words = set(re.findall(r"[a-zA-Z0-9ء-ی]+", question.lower()))
    found = []
    for book in load_library():
        if book["class_name"] != class_name:
            continue
        if subject and book["subject"].lower() != subject.lower():
            continue
        for chunk in book["chunks"]:
            chunk_words = set(re.findall(r"[a-zA-Z0-9ء-ی]+", chunk["text"].lower()))
            score = len(words & chunk_words)
            if score:
                found.append((score, book["subject"], book["filename"], chunk["page"], chunk["text"]))
    found.sort(key=lambda x: x[0], reverse=True)
    return found[:limit]

@app.post("/api/chat")
def chat():
    data = request.get_json(force=True)
    class_name = data.get("class_name", "")
    subject = data.get("subject", "").strip()
    question = data.get("question", "").strip()
    language = data.get("language", "Both")
    if class_name not in ALLOWED_CLASSES or not question:
        return jsonify(error="Please select a class and type or speak a question."), 400
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        return jsonify(error="AI is not connected yet. Add your API key to the .env file and restart the app."), 503

    matches = relevant_chunks(class_name, subject, question)
    if not matches:
        return jsonify(answer=f"I could not find a matching passage in the uploaded {class_name} {subject or 'textbook'} PDFs. Please upload the correct Punjab textbook PDF or check the selected class and subject.", sources=[])

    context_parts = []
    sources = []
    for score, book_subject, filename, page, text in matches:
        context_parts.append(f"[{filename} | {book_subject} | page {page}]\n{text}")
        source = {"book": filename, "subject": book_subject, "page": page}
        if source not in sources:
            sources.append(source)
    context = "\n\n".join(context_parts)

    try:
        client = OpenAI(api_key=api_key)
        response = client.responses.create(
            model=os.getenv("OPENAI_MODEL", "gpt-5.5"),
            instructions=(
                "You are Punjab Education AI, a kind school tutor for students in Classes 1 to 8. "
                "Answer using ONLY the supplied textbook extracts. Do not invent textbook facts, "
                "page numbers, or syllabus claims. If the extracts do not contain enough information, "
                "say clearly that the uploaded book extract does not contain the answer. "
                "Explain in age-appropriate simple language. Give a short answer first, then explain "
                "in steps when useful. Do not complete dangerous or inappropriate requests. "
                f"Preferred answer language: {language}. If Both, answer in simple English and Urdu when practical."
            ),
            input=f"Student class: {class_name}\nSubject: {subject or 'Not specified'}\nQuestion: {question}\n\nRelevant uploaded textbook extracts:\n{context}"
        )
        answer = response.output_text.strip()
        return jsonify(answer=answer, sources=sources)
    except Exception as e:
        return jsonify(error=f"AI request failed. Check your API key, internet connection, and API account. Details: {str(e)}"), 502

@app.errorhandler(413)
def too_large(_):
    return jsonify(error="The PDF is too large. Please upload a file under 20 MB."), 413

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)
