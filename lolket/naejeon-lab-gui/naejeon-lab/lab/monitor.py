"""🖥️ 룽잉닷컴 서버 모니터링 보고 (서버 무인 실행용)

VOICE_SECRET 으로 서명해서 /monitor-report · /monitor-cmd 로 보내요 (룽봇 보이스와 같은 비밀키 · 같은 서명 방법).
비밀키는 환경변수 또는 .env 의 VOICE_SECRET · 끄려면 MONITOR=0 · 보내는 곳은 ROONG_API (기본 https://api.roonging.com)
보고가 실패해도 분석은 멈추지 않아요.
"""
import hashlib
import hmac
import json
import os
import shutil
import socket
import time

import requests
from dotenv import dotenv_values

API_DEFAULT = "https://api.roonging.com"
VER = "lab-2026.12.28"


def _env(k, d=""):
    v = os.environ.get(k)
    if v is None:
        vals = dotenv_values(".env") if os.path.exists(".env") else {}
        v = vals.get(k)
    return str(v if v is not None else d).strip()


def enabled():
    return len(_env("VOICE_SECRET")) >= 16 and _env("MONITOR", "1") != "0"


def sysinfo():
    out = {}
    try:
        du = shutil.disk_usage(".")
        out["diskFreePct"] = round(du.free / du.total * 100, 1)
        out["diskFreeGb"] = round(du.free / 1e9, 1)
    except Exception:
        pass
    try:
        mem = {}
        with open("/proc/meminfo") as f:
            for line in f:
                k, v = line.split(":", 1)
                mem[k] = int(v.split()[0])
        out["memFreePct"] = round(mem["MemAvailable"] / mem["MemTotal"] * 100, 1)
    except Exception:
        pass
    try:
        out["load"] = round(os.getloadavg()[0], 2)
        out["cpus"] = os.cpu_count()
    except Exception:
        pass
    return out


def _post(path, obj, timeout=20):
    secret = _env("VOICE_SECRET")
    body = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    ts = str(int(time.time() * 1000))
    sig = hmac.new(secret.encode("utf-8"), (ts + "." + body).encode("utf-8"), hashlib.sha256).hexdigest()
    return requests.post(_env("ROONG_API", API_DEFAULT).rstrip("/") + path, data=body.encode("utf-8"), timeout=timeout,
                         headers={"Content-Type": "application/json", "X-RB-Ts": ts, "X-RB-Sig": sig})


def report(ev, log=None, **data):
    """상태 보고 → 성공하면 True (끄여 있거나 실패하면 False · 분석은 계속)"""
    if not enabled():
        return False
    try:
        r = _post("/monitor-report", {"svc": "lab", "ev": ev, "host": socket.gethostname(), "ver": VER, "data": data})
        if r.status_code != 200 and log:
            log(f"⚠️ 상태 보고 실패 ({ev}) · HTTP {r.status_code} {r.text[:120]}")
        return r.status_code == 200
    except Exception as e:
        if log:
            log(f"⚠️ 상태 보고 실패 ({ev}) · {e}")
        return False


def get_cmd(log=None):
    """마스터가 남긴 명령 (없으면 None)"""
    if not enabled():
        return None
    try:
        r = _post("/monitor-cmd", {"svc": "lab"})
        return (r.json() or {}).get("cmd") if r.status_code == 200 else None
    except Exception as e:
        if log:
            log(f"⚠️ 명령 확인 실패 · {e}")
        return None
