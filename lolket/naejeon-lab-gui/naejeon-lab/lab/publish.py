"""학습 결과를 GitHub 저장소에 올림 → 룽잉닷컴이 raw URL로 읽음

방법 1) 로컬에 clone 해둔 저장소 폴더(github.repo_dir)에 복사 후 git commit/push  (권장, git 필요)
방법 2) GitHub API + 토큰(GITHUB_TOKEN)으로 파일 직접 업로드 (git 없어도 됨)
"""
import base64
import json
import os
import shutil
import subprocess
from pathlib import Path

import requests
from dotenv import dotenv_values

def _files(src):
    """올릴 파일: model 폴더 안 전부 (latest.json · players.json · champions.json · communities/<ID>/players.json · tiers.json)"""
    return sorted(p.relative_to(src).as_posix() for p in src.rglob("*.json"))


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
    if gh.get("repo_dir"):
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
        if "nothing to commit" in (r.stdout + r.stderr):
            log("변경 사항 없음 (이미 최신)")
            return True
        p = git("push")
        if p.returncode != 0:
            log("push 실패:\n" + p.stderr)
            return False
        log(f"GitHub 업로드 완료 (git): {sub}/ · 파일 {len(files)}개 · {version}")
        return True

    vals = dotenv_values(".env") if os.path.exists(".env") else {}
    token = vals.get("GITHUB_TOKEN") or os.environ.get("GITHUB_TOKEN")
    repo = gh.get("repo")  # "owner/name"
    branch = gh.get("branch", "main")
    if not (token and repo):
        log("GitHub 설정이 필요해요: 설정 탭의 저장소 폴더(repo_dir) 또는 저장소 이름(owner/name) + GitHub 토큰")
        return False
    H = {"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"}
    # latest.json 은 마지막에 (룽잉닷컴이 새 버전을 보고 다른 파일을 읽을 때 이미 올라가 있게)
    order = [f for f in files if f != "latest.json"] + ["latest.json"]
    for i, f in enumerate(order, 1):
        url = f"https://api.github.com/repos/{repo}/contents/{sub}/{f}"
        cur = requests.get(url, headers=H, params={"ref": branch}, timeout=30)
        sha = cur.json().get("sha") if cur.status_code == 200 else None
        body = {"message": f"model {version}", "branch": branch,
                "content": base64.b64encode((src / f).read_bytes()).decode()}
        if sha:
            body["sha"] = sha
        r = requests.put(url, headers=H, json=body, timeout=120)
        if r.status_code not in (200, 201):
            log(f"{f} 업로드 실패: {r.status_code} {r.text[:200]}")
            return False
        log(f"  업로드 {i}/{len(order)} {f}")
    log(f"GitHub 업로드 완료 (API): https://raw.githubusercontent.com/{repo}/{branch}/{sub}/latest.json")
    return True
