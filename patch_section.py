import os

files_to_patch = [
    r"c:\NLP Project\Web\server.py",
    r"c:\NLP Project\Web\app.js",
    r"c:\NLP Project\Web\index.html"
]

for filepath in files_to_patch:
    if not os.path.exists(filepath):
        continue
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # Replace prompt examples, mock data, and any static text
    content = content.replace("§ ", "ข้อ ")
    content = content.replace("§", "ข้อ ")
    content = content.replace("SECTION ", "ข้อ ")
    content = content.replace("Section ", "ข้อ ")

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)
print("Replaced section symbols with understandable Thai words.")
