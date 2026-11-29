# Prints the latest published versions so you can confirm the "Range" rows in tech_stack.md.
# Run from the repo root:  powershell -ExecutionPolicy Bypass -File scripts\check_versions.ps1
$pip = 'fastapi','sentence-transformers','scikit-learn','networkx','pymupdf','python-telegram-bot','sqlalchemy','httpx','google-genai','groq'
foreach ($p in $pip) {
  Write-Host "== pip: $p"
  pip index versions $p 2>$null | Select-Object -First 1
}
$npm = '@xyflow/react','react','vite','tailwindcss','@tailwindcss/vite','@vitejs/plugin-react','zustand','typescript','three','@react-three/fiber'
foreach ($p in $npm) {
  "{0}: {1}" -f $p, (npm view $p version)
}
Write-Host "`nPython:" (python --version)
Write-Host "Node:" (node --version)
