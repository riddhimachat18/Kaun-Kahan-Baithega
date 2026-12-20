"""Pre-build Lambda zip asset directories so CDK fromAsset can skip bundling."""
import subprocess, shutil, sys, os
from pathlib import Path

ROOT    = Path(__file__).parents[1]
ASSETS  = Path(__file__).parent / "lambda-assets"
SERVICES = ["api", "gossip", "solver"]

for svc in SERVICES:
    out = ASSETS / svc
    out.mkdir(parents=True, exist_ok=True)
    req = ROOT / "services" / svc / "requirements.txt"
    print(f"pip install {svc}...", flush=True)
    r = subprocess.run(
        [sys.executable, "-m", "pip", "install", "-r", str(req), "-t", str(out), "-q"],
        capture_output=False
    )
    if r.returncode != 0:
        print(f"  pip failed for {svc}", flush=True)
        sys.exit(1)

    # Copy service source
    src_svc = ROOT / "services" / svc
    dst_svc = out / svc
    if dst_svc.exists():
        shutil.rmtree(dst_svc)
    shutil.copytree(str(src_svc), str(dst_svc))

    # Copy common
    dst_common = out / "services" / "common"
    dst_common.mkdir(parents=True, exist_ok=True)
    for f in (ROOT / "services" / "common").iterdir():
        if f.is_file():  # skip __pycache__ dirs
            shutil.copy2(str(f), str(dst_common / f.name))

    # Copy constants.json
    shutil.copy2(
        str(ROOT / "packages" / "contract" / "constants.json"),
        str(dst_common / "constants.json")
    )
    n = sum(1 for _ in out.rglob("*") if _.is_file())
    print(f"  {svc}: {n} files in {out}", flush=True)

print("Pre-build complete.", flush=True)
