"""🖥️ 서버 무인 실행 (Oracle 서버의 systemd 타이머가 불러요)

  python -m lab auto   매일 새벽: 수집 → 정리 → 학습 → 사이트에 올라간 결과와 비교 → 업로드 또는 보류
  python -m lab poll   10분마다: 살아 있다고 알리고, 마스터가 남긴 명령(보류 결과 올리기 · 지금 실행)을 처리

· 진행 · 결과 · 실패는 룽잉닷컴에 보고해요 → 관리자 페이지 '서버 상태' · 메인 앱 마스터 메뉴 · 문제면 푸시 + 디스코드 DM
· 보류 기준(config.yaml 의 publish_guard 로 바꿀 수 있어요): 전체 경기 수가 3% 넘게 줄거나, 100경기 이상이던 커뮤니티가
  10% 넘게 줄거나 빠지거나, 정확도가 2%p 넘게 떨어지거나, 예측 오차(logloss)가 0.01 넘게 늘면 올리지 않고 보류
· 새 경기가 하나도 없으면 올리지 않아요 (같은 내용을 매일 올리면 저장소만 커져요)
· 같은 컴퓨터에서 두 번 겹쳐 돌지 않게 잠가요 (data/.autorun.lock)
"""
import collections
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

import requests

from . import monitor

GUARD = {"min_games_ratio": 0.97, "community_min_ratio": 0.9, "community_min_games": 100,
         "max_acc_drop": 0.02, "max_logloss_rise": 0.01}
LOCK = Path("data/.autorun.lock")


def _lock():
    """잠금 파일 → 잡으면 열린 파일 · 다른 실행이 잡고 있으면 None"""
    try:
        import fcntl
    except ImportError:          # 윈도우 (서버용 기능이라 잠그지 않아요)
        return open(os.devnull, "w")
    LOCK.parent.mkdir(parents=True, exist_ok=True)
    f = open(LOCK, "w")
    try:
        fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        f.close()
        return None
    f.write(str(os.getpid()))
    f.flush()
    return f


def busy():
    f = _lock()
    if f is None:
        return True
    f.close()
    return False


def _out(cfg):
    p = Path(cfg.get("output_dir", "output"))
    p.mkdir(parents=True, exist_ok=True)
    return p


def stats(m):
    met = ((m or {}).get("metrics") or {}).get("holdout_linear") or {}
    return {"version": (m or {}).get("version"), "games": int((m or {}).get("games") or 0),
            "acc": met.get("acc"), "logloss": met.get("logloss"),
            "communities": {c.get("cid"): {"name": c.get("name") or c.get("cid"), "games": int(c.get("games") or 0)}
                            for c in ((m or {}).get("communities") or []) if c.get("cid")}}


def published_latest(cfg):
    """사이트가 지금 읽는 latest.json · 없으면 None (처음 올리는 것) · 못 읽으면 예외"""
    gh = cfg.get("github", {}) or {}
    repo = gh.get("repo") or os.environ.get("LAB_GITHUB_REPO") or "rdc6087940/lolket"
    url = f"https://raw.githubusercontent.com/{repo}/{gh.get('branch') or 'main'}/{gh.get('path') or 'model'}/latest.json"
    r = requests.get(url, params={"t": int(time.time())}, timeout=30)
    if r.status_code == 404:
        return None
    r.raise_for_status()
    return r.json()


def check(new, old, guard=None):
    """새 결과 vs 올라간 결과 → (보류 이유 목록, 건너뛸 이유)"""
    g = dict(GUARD, **(guard or {}))
    if not old:
        return [], ""
    n, o = stats(new), stats(old)
    why = []
    if o["games"] and n["games"] < o["games"] * g["min_games_ratio"]:
        why.append(f"전체 경기 수 {o['games']:,} → {n['games']:,} ({(1 - n['games'] / o['games']) * 100:.0f}% 줄어듦)")
    for cid, c in o["communities"].items():
        if c["games"] < g["community_min_games"]:
            continue
        nc = n["communities"].get(cid)
        if not nc:
            why.append(f"{c['name']} 커뮤니티가 결과에서 빠짐")
        elif nc["games"] < c["games"] * g["community_min_ratio"]:
            why.append(f"{c['name']} 경기 수 {c['games']:,} → {nc['games']:,}")
    if o["acc"] is not None and n["acc"] is not None and n["acc"] < o["acc"] - g["max_acc_drop"]:
        why.append(f"정확도 {o['acc'] * 100:.1f}% → {n['acc'] * 100:.1f}%")
    if o["logloss"] is not None and n["logloss"] is not None and n["logloss"] > o["logloss"] + g["max_logloss_rise"]:
        why.append(f"예측 오차(logloss) {o['logloss']:.3f} → {n['logloss']:.3f}")
    same = n["games"] == o["games"] and set(n["communities"]) == set(o["communities"]) and \
        all(n["communities"][k]["games"] == o["communities"][k]["games"] for k in n["communities"])
    return why, ("새 경기가 없어요" if not why and same else "")


def _brief(st):
    """보고용 요약 (커뮤니티는 이름 · 경기 수만)"""
    return {"version": st["version"], "games": st["games"], "acc": st["acc"], "logloss": st["logloss"],
            "communities": [{"name": c["name"], "games": c["games"]} for c in st["communities"].values()][:12]}


def riot_problem(cfg):
    """Riot 키를 미리 확인 → 문제면 이유 (네트워크 문제는 수집 단계에서 다시 봐요)"""
    from .riot import Riot
    k = Riot(cfg.get("env_path", ".env")).key()
    if not k:
        return "RIOT_API_KEY 가 비어 있어요 (.env)"
    try:
        r = requests.get("https://kr.api.riotgames.com/lol/status/v4/platform-data", headers={"X-Riot-Token": k}, timeout=20)
    except requests.RequestException:
        return ""
    if r.status_code in (401, 403):
        return f"Riot API 키가 만료됐거나 거부됐어요 ({r.status_code}) · 개발용 키는 24시간마다 만료되니 개인용(Personal) 키를 받아 .env 에 넣어 주세요"
    return ""


class _Log:
    """화면 · 파일(output/autorun.log) · 최근 60줄 · 단계 보고"""

    def __init__(self, cfg, log):
        self.tail = collections.deque(maxlen=60)
        self.log = log
        self.f = open(_out(cfg) / "autorun.log", "a", encoding="utf-8")

    def __call__(self, *a):
        line = " ".join(str(x) for x in a)
        if line.startswith("@@STEP"):
            m = re.match(r"@@STEP (\d+)/(\d+) (.*)", line)
            if m:
                monitor.report("step", log=self.log, name=f"{m.group(1)}/{m.group(2)} {m.group(3)}")
            return
        if line.startswith("@@"):
            return
        self.log(line)
        self.tail.append(line[:200])
        self.f.write(time.strftime("%m-%d %H:%M:%S ") + line + "\n")
        self.f.flush()

    def close(self):
        self.f.close()


def finish(cfg, new, L, t0, force=False):
    """학습이 끝난 결과 → 비교 → 업로드 · 보류 · 건너뜀 (보고까지)"""
    out = _out(cfg)
    st, secs = stats(new), lambda: int(time.time() - t0)
    why, skip = [], ""
    if not force:
        try:
            why, skip = check(new, published_latest(cfg), cfg.get("publish_guard"))
        except Exception as e:
            why = [f"사이트에 올라간 결과를 읽지 못해 비교할 수 없어요 ({str(e)[:80]})"]
    if why:
        (out / "held.json").write_text(json.dumps({"version": new.get("version"), "reasons": why, "at": time.time()}, ensure_ascii=False), encoding="utf-8")
        L("⏸ 업로드 보류: " + " / ".join(why))
        monitor.report("held", log=L.log, version=new.get("version"), reasons=why, stats=_brief(st), secs=secs())
        return True
    if skip:
        L(f"⏭ {skip} · 업로드하지 않았어요")
        monitor.report("done", log=L.log, published=False, why=skip, version=new.get("version"), stats=_brief(st), secs=secs())
        return True
    from .publish import publish
    if not publish(cfg, log=L):
        raise RuntimeError("GitHub 업로드에 실패했어요 · 위 기록의 이유를 확인해 주세요")
    (out / "held.json").unlink(missing_ok=True)
    monitor.report("done", log=L.log, published=True, version=new.get("version"), stats=_brief(st), secs=secs())
    return True


def run_daily(cfg, why="예약", log=print):
    os.environ["LAB_UNATTENDED"] = "1"      # Riot 키가 막히면 기다리지 말고 실패로
    lk = _lock()
    if lk is None:
        log("이미 분석이 돌고 있어요 · 이번 실행은 건너뛰어요")
        return True
    L, t0 = _Log(cfg, log), time.time()
    try:
        L(f"━━ 무인 실행 시작 ({why}) ━━")
        monitor.report("start", log=log, why=why)
        from .pipeline import run_all, run_options
        opts = run_options(cfg)
        opts["publish"] = False                # 비교한 뒤에 직접 올려요
        if os.environ.get("LAB_LLM") == "0":
            opts["llm"] = False
        if opts.get("collect", True) and (cfg.get("collect") or {}).get("use_riot", True):
            bad = riot_problem(cfg)
            if bad:
                raise RuntimeError(bad)
        latest = _out(cfg) / "model" / "latest.json"
        before = latest.stat().st_mtime if latest.exists() else 0
        ok = run_all(cfg, opts, log=L)
        if ok is False or not latest.exists() or latest.stat().st_mtime == before:
            raise RuntimeError("학습 결과가 새로 만들어지지 않았어요 (경기 수 부족 등) · 기록을 확인해 주세요")
        return finish(cfg, json.loads(latest.read_text(encoding="utf-8")), L, t0)
    except BaseException as e:               # 중지(Stop) · Ctrl+C 도 실패로 알려요
        msg = str(e) or type(e).__name__
        L(f"❌ {msg}")
        monitor.report("fail", log=log, err=msg[:300], tail=list(L.tail), secs=int(time.time() - t0))
        if isinstance(e, KeyboardInterrupt):
            raise
        return False
    finally:
        L.close()
        lk.close()


def poll(cfg, log=print):
    running = busy()
    monitor.report("beat", log=log, running=running, sys=monitor.sysinfo())
    cmd = monitor.get_cmd(log=log)
    if not cmd:
        return True
    op, cid = cmd.get("op"), cmd.get("id")
    if running:
        log("분석이 돌고 있어서 명령은 끝난 뒤에 처리해요")
        return True
    out = _out(cfg)
    if op == "publish":
        held = json.loads((out / "held.json").read_text(encoding="utf-8")) if (out / "held.json").exists() else None
        latest_p = out / "model" / "latest.json"
        latest = json.loads(latest_p.read_text(encoding="utf-8")) if latest_p.exists() else None
        if not held or held.get("version") != cmd.get("version") or (latest or {}).get("version") != held.get("version"):
            monitor.report("cmd-ack", log=log, id=cid, op=op, ok=False, msg="보류된 결과가 바뀌었어요 · 화면을 새로고침한 뒤 다시 눌러 주세요")
            return True
        lk = _lock()
        if lk is None:
            return True
        L = _Log(cfg, log)
        try:
            L(f"━━ 마스터 승인으로 보류 결과 올리기 ({held['version']} · {cmd.get('by', '')}) ━━")
            from .publish import publish
            ok = publish(cfg, log=L)
        finally:
            L.close()
            lk.close()
        if ok:
            (out / "held.json").unlink(missing_ok=True)
        monitor.report("cmd-ack", log=log, id=cid, op=op, ok=ok, version=held["version"], msg="" if ok else "GitHub 업로드 실패 · 서버의 output/autorun.log 를 확인해 주세요")
        return True
    if op == "run":
        subprocess.Popen([sys.executable, "-m", "lab", "auto", "--why", "마스터 요청"], cwd=os.getcwd(), start_new_session=True,
                         stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        monitor.report("cmd-ack", log=log, id=cid, op=op, ok=True, msg="실행을 시작했어요")
        return True
    monitor.report("cmd-ack", log=log, id=cid, op=op, ok=False, msg="알 수 없는 명령이에요")
    return True
