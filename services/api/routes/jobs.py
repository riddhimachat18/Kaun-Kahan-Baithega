"""Route 39: GET /jobs/{jobId}"""
from __future__ import annotations
import json
import os
import boto3
from services.api.router import Request, Response
from services.api.routes._base import get_sub, get_item, KkbError, Code, BUCKET, REGION


def get_job(req: Request) -> Response:
    get_sub(req)   # must be authenticated
    job_id = req.path_params["jobId"]
    item   = get_item(f"JOB#{job_id}", "META")
    if not item:
        raise KkbError(Code.NOT_FOUND)
    out = {k: v for k, v in item.items() if k not in ("PK","SK","ttl")}

    # While solving, supplement with live progress from S3
    if item.get("stage") == "solving":
        try:
            s3  = boto3.client("s3", region_name=REGION)
            obj = s3.get_object(Bucket=BUCKET, Key=f"jobs/{job_id}/progress.json")
            prog = json.loads(obj["Body"].read())
            out["progress"] = prog.get("progress", out.get("progress", 25))
        except Exception:
            pass

    return Response(200, {"job": out})
