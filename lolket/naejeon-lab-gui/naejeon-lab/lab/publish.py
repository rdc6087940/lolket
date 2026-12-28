"""학습 결과를 GitHub 저장소에 올림 → 룽잉닷컴이 raw URL로 읽음

방법 1) 로컬에 clone 해둔 저장소 폴더(github.repo_dir)에 복사 후 git commit/push  (권장, git 필요)
방법 2) GitHub API + 토큰(GITHUB_TOKEN)으로 파일 직접 업로드 (git 없어도 됨)
"""
import base64
import json
import os
import shutil
import subprocess
import time
from pathlib import Path

import requests
from dotenv import dotenv_values

def _files(src):
    """올릴 파일: model 폴더 안 전부 (latest.json · players.json · champions.json · communities/<ID>/players.json · tiers.json)"""
    return sorted(p.relative_to(src).as_posix() for p in src.rglob("*.json"))


def _req(method, url, log, tries=3, **kw):
    """연결 끊김 · GitHub 일시 오류(5xx)는 잠깐 쉬고 다시. 끝까지 연결이 안 되면 None"""
    r = None
    for k in range(tries):
        try:
            r = requests.request(method, url, **kw)
            if r.status_code < 500:
                return r
        except requests.RequestException as e:
            r = None
            log(f"  GitHub 연결 문제 ({type(e).__name__}) — 다시 시도 {k + 1}/{tries}")
        if k < tries - 1:
            time.sleep(3 * (k + 1))
    return r


def _fail(r, f, repo, branch, log):
    """업로드가 안 된 이유를 알아볼 수 있게 (토큰 값은 절대 찍지 않음)"""
    c = r.status_code if r is not None else 0
    try:
        msg = str(r.json().get("message", ""))[:160] if r is not None else ""
    except ValueError:
        msg = ""
    why = {0: "GitHub 에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.",
           401: "GitHub 토큰이 만료됐거나 잘못됐어요. 새 토큰을 만들어 설정 탭에 넣고 [설정 저장]을 눌러 주세요.",
           403: "토큰에 쓰기 권한이 없거나 요청이 너무 많아요. 토큰 권한(Contents: Read and write)을 확인해 주세요.",
           404: f"저장소({repo})나 브랜치({branch})를 찾을 수 없어요. 이름이 맞는지, 토큰에 이 저장소의 쓰기 권한이 있는지 확인해 주세요.",
           409: "그 사이 다른 커밋이 들어왔어요. [업로드만]을 다시 눌러 주세요.",
           422: "GitHub 이 요청을 거절했어요. 브랜치 이름을 확인해 주세요."}.get(c, "GitHub 쪽 오류예요. 잠시 뒤 [업로드만]을 다시 눌러 주세요.")
    log(f"❌ 업로드 실패 ({f} · {c or '연결 안 됨'}{' · ' + msg if msg else ''})")
    log("❌ " + why)
    return False


def publish(cfg, log=print):
    gh = cfg.get("github", {})
    src = Path(cfg.get("output_dir", "output")) / "model"
    if not (src / "latest.json").exists():
        log("output/model/latest.json 이 없습니다. 먼저 학습(cycle)을 실행하세요.")
        return False
    # 라인별 내전 티어를 최신 기록 · 최고티어로 다시 계산해서 같이 올림 (실패해도 나머지는 올림)
    try:
        from .db import DB
        from .tiers import build_tiers
        log("내전 티어 계산…")
        build_tiers(DB(cfg["db_path"]), cfg.get("output_dir", "output"), log=log)
    except Exception as e:
        log(f"⚠️ 내전 티어 계산 실패: {e} — 나머지 결과만 올려요")
    version = json.loads((src / "latest.json").read_text(encoding="utf-8"))["version"]
    sub = gh.get("path", "model")
    files = _files(src)
    # 저장소 폴더 방식은 그 폴더가 있을 때만 (서버로 옮긴 설정에 윈도우 경로가 남아 있으면 API 방식으로)
    if gh.get("repo_dir") and not Path(gh["repo_dir"]).is_dir():
        log(f"저장소 폴더({gh['repo_dir']})가 이 컴퓨터에 없어서 GitHub API 로 올려요")
    if gh.get("repo_dir") and Path(gh["repo_dir"]).is_dir():
        repo = Path(gh["repo_dir"])
        dst = repo / sub
        dst.mkdir(parents=True, exist_ok=True)
        for f in files:
            (dst / f).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src / f, dst / f)
        def git(*a):
            return subprocess.run(["git", "-C", str(repo), *a], capture_output=True, text=True)
        git("add", sub)
        r = git("commit", "-m", f"model {version}")
        if r.returncode != 0 and "nothing to commit" in (r.stdout + r.stderr):
            log("새로 커밋할 내용은 없어요 — 아직 안 올라간 커밋이 있으면 push 해요")   # 지난번 push 가 실패했을 수 있어서 push 는 항상 해요
        p = git("push")
        if p.returncode != 0:
            log("❌ push 실패 — GitHub Desktop 등에서 pull 한 뒤 다시 [업로드만]을 눌러 주세요\n" + p.stderr)
            return False
        log(f"GitHub 업로드 완료 (git): {sub}/ · 파일 {len(files)}개 · {version}")
        return True

    vals = dotenv_values(".env") if os.path.exists(".env") else {}
    token = vals.get("GITHUB_TOKEN") or os.environ.get("GITHUB_TOKEN")
    repo = gh.get("repo") or os.environ.get("LAB_GITHUB_REPO")  # "owner/name" (서버는 환경변수로도)
    branch = gh.get("branch", "main")
    if not (token and repo):
        log("❌ GitHub 설정이 비어 있어요: 설정 탭의 저장소 폴더(repo_dir) 또는 저장소 이름(owner/name) + GitHub 토큰")
        return False
    H = {"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"}
    # latest.json 은 마지막에 (룽잉닷컴이 새 버전을 보고 다른 파일을 읽을 때 이미 올라가 있게)
    order = [f for f in files if f != "latest.json"] + ["latest.json"]
    for i, f in enumerate(order, 1):
        url = f"https://api.github.com/repos/{repo}/contents/{sub}/{f}"
        cur = _req("GET", url, log, headers=H, params={"ref": branch}, timeout=30)
        if cur is None or cur.status_code not in (200, 404):
            return _fail(cur, f, repo, branch, log)
        sha = cur.json().get("sha") if cur.status_code == 200 else None
        body = {"message": f"model {version}", "branch": branch,
                "content": base64.b64encode((src / f).read_bytes()).decode()}
        if sha:
            body["sha"] = sha
        r = _req("PUT", url, log, headers=H, json=body, timeout=300)
        if r is not None and r.status_code == 409:   # 그 사이 다른 커밋이 들어옴 → 최신 상태로 다시
            cur = _req("GET", url, log, headers=H, params={"ref": branch}, timeout=30)
            if cur is not None and cur.status_code == 200:
                body["sha"] = cur.json().get("sha")
            r = _req("PUT", url, log, headers=H, json=body, timeout=300)
        if r is None or r.status_code not in (200, 201):
            return _fail(r, f, repo, branch, log)
        log(f"  업로드 {i}/{len(order)} {f}")
    log(f"✅ GitHub 업로드 완료 · 버전 {version} · 사이트에는 5분쯤 뒤에 보여요")
    log(f"  https://raw.githubusercontent.com/{repo}/{branch}/{sub}/latest.json")
    return True
