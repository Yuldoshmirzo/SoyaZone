#!/usr/bin/env python3
"""Start the RiskCulture AI platform."""
import subprocess
import sys
import os

os.chdir(os.path.dirname(os.path.abspath(__file__)))

cmd = [
    sys.executable, "-m", "uvicorn",
    "main:app",
    "--host", "0.0.0.0",
    "--port", "8000",
    "--reload"
]

print("=" * 60)
print("  🚀 RiskCulture AI Platform")
print("  Open: http://localhost:8000")
print("=" * 60)

subprocess.run(cmd)
