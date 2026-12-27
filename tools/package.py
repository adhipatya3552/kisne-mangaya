"""Build a self-contained source and dist bundle, excluding local runtime state."""
import json,zipfile,hashlib
from pathlib import Path
root=Path(__file__).resolve().parents[1]
deps=root/'node_modules'
licenses=[]
for name in ('@fontsource-variable/noto-sans-devanagari','@fontsource-variable/plus-jakarta-sans','@tesseract.js-data/eng','@tesseract.js-data/hin','@zxing/library','@zxing/text-encoding','bmp-js','idb-keyval','is-url','lucide-react','react','react-dom','regenerator-runtime','scheduler','tesseract.js','tesseract.js-core','ts-custom-error','wasm-feature-detect','zlibjs'):
    prefix=deps/name
    package=json.loads((prefix/'package.json').read_text(encoding='utf8'))
    licenses.append(f"{name} {package['version']} — {package.get('license','See terms below')}")
    for path in prefix.iterdir():
        if path.name.lower().startswith(('license','notice','copying','licence','ofl.')) and path.is_file():
            licenses.append(path.read_text(encoding='utf8',errors='replace'))
(root/'THIRD_PARTY.txt').write_text('\n\n'.join(licenses),encoding='utf8')
out=root/'Kisne-Mangaya.zip'
files=['README.md','THIRD_PARTY.txt','package.json','package-lock.json','tsconfig.json','vite.config.ts','server.mjs','index.html','.gitignore','Dockerfile','.dockerignore']
for folder in ['test','src','tools','public','dist','evidence']:
    for p in (root/folder).rglob('*'):
        if not p.is_file() or p.is_symlink() or '__pycache__' in p.parts or p.name.startswith('.') or (root/'public/ocr') in p.parents:continue
        assert p.suffix.lower() in {'.ts','.tsx','.js','.mjs','.css','.html','.svg','.png','.pdf','.woff2','.gz','.wav','.txt','.md','.py','.json','.ps1','.mp4','.srt'},p
        files.append(p.relative_to(root).as_posix())
with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as archive:
    for name in sorted(files):
        archive.write(root/name,'Kisne-Mangaya/'+name)
with zipfile.ZipFile(out) as archive:
    assert archive.testzip() is None
print(len(files),'files, SHA256',hashlib.sha256(out.read_bytes()).hexdigest())
