import requests

try:
    files = {"file": ("empty.txt", b"   ", "text/plain")}
    response = requests.post("http://127.0.0.1:8000/v1/analyze", files=files, stream=True)
    
    print(f"Status: {response.status_code}")
    for str_line in response.text.split('\n'):
        print(f"Split Recv: {str_line!r}")
        
except Exception as e:
    print(f"Error: {e}")
