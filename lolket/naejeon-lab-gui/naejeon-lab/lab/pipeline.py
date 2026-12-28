"""응용프로그램 · `python -m lab all` 이 같이 쓰는 실행 순서

  ① 멤버 동기화   룽잉닷컴 학습 대상 커뮤니티 → deeplol 멤버 명단 → 최근 게임 필터 → 수집 대상 (members.txt 도 저장)
  ② 수집          커뮤니티 내전 목록 · 상세 · 타임라인 (언제 끊어도 이어서)
  ③ 정리          원본 → 분석 표 + 경기마다 어느 커뮤니티 내전인지
  ④ 사이클        (학습 → Ollama LLM 조언) × N  → 공용 수식 + 커뮤니티별 선수 · 공용 챔피언 상성 내보내기
  ⑤ 업로드        GitHub (룽잉닷컴이 읽음)
"""
import time
from pathlib import Path

import yaml

from .db import DB

DEFAULT_FILTER = {"recent_days": 90, "min_games": 5}
DEFAULT_RUN = {"loops": 2, "trials": 80, "llm": True, "publish": True, "sync": True, "collect": True}


class Stop(BaseException):   # except Exception 에 잡히지 않게
    """응용프로그램에서 '중지'를 눌렀을 때"""


def member_filter(cfg):
    return dict(DEFAULT_FILTER, **(cfg.get("members_filter") or {}))


def run_options(cfg):
    return dict(DEFAULT_RUN, **(cfg.get("run") or {}))


def save_cfg(cfg, path="config.yaml"):
    data = {k: v for k, v in cfg.items() if not str(k).startswith("_")}
    p = Path(path)
    if p.exists():
        bak = p.with_suffix(".yaml.bak")
        try:
            bak.write_text(p.read_text(encoding="utf-8"), encoding="utf-8")
        except Exception:
            pass
    p.write_text("# 내전 분석 랩 설정 (응용프로그램에서 저장)\n" + yaml.safe_dump(data, allow_unicode=True, sort_keys=False),
                 encoding="utf-8")


def save_filter(cfg, flt, path="config.yaml"):
    cfg["members_filter"] = {"recent_days": int(flt.get("recent_days") or 0), "min_games": int(flt.get("min_games") or 0)}
    save_cfg(cfg, path)


def refresh_communities(cfg, log=print, show=False):
    from .community import fetch_roonging_communities, save_communities, list_communities
    db = DB(cfg["db_path"])
    save_communities(db, fetch_roonging_communities(log=log))
    rows = list_communities(db)
    if show:
        for r in rows:
            mark = "✔" if r["selected"] else " "
            dl = r["dl_server_id"] or "(deeplol 연결 없음)"
            log(f"  [{mark}] {r['cid']:<28} {r['name']:<20} deeplol {dl}" +
                (f" · 멤버 {r['roster_count']} · 수집 대상 {r['active_count']}" if r["synced_at"] else ""))
        log("학습 대상 고르기: python -m lab select 커뮤니티ID ...")
    return rows


def select(cfg, cids, log=print):
    from .community import set_selected, selected
    db = DB(cfg["db_path"])
    set_selected(db, cids)
    sel = selected(db)
    log("학습 대상: " + (", ".join(c["name"] for c in sel) if sel else "없음"))
    return sel


def sync(cfg, log=print):
    from .community import sync_members
    db = DB(cfg["db_path"])
    return sync_members(db, member_filter(cfg), log=log)


def run_all(cfg, opts=None, log=print):
    """전체 실행. 단계마다 진행 표시를 log 로 알림 (중지는 log 가 Stop 을 던지면 그 자리에서 멈춤 · 다음에 이어서)"""
    from .community import selected
    from .collect import Collector
    from .build import build
    from .cli import cmd_train
    from .publish import publish

    opts = dict(DEFAULT_RUN, **(opts or {}))
    t0 = time.time()
    up_ok = True
    db = DB(cfg["db_path"])
    steps = []
    if opts["sync"] and selected(db):
        steps.append("sync")
    if opts["collect"]:
        steps.append("collect")
    steps += ["build", "train"]
    if opts["publish"]:
        steps.append("publish")
    N = len(steps)
    label = {"sync": "멤버 동기화 (룽잉닷컴 커뮤니티 → 최근 게임 필터)", "collect": "내전 수집",
             "build": "정리 (커뮤니티별 경기 나누기)", "train": f"사이클 (학습 {opts['loops']}회" + (" + LLM 조언)" if opts["llm"] else ")"),
             "publish": "GitHub 업로드"}
    for i, st in enumerate(steps, 1):
        log(f"@@STEP {i}/{N} {label[st]}")
        log(f"━━ {i}/{N} {label[st]} ━━")
        if st == "sync":
            sync(cfg, log=log)
        elif st == "collect":
            Collector(cfg, log=log).run()
        elif st == "build":
            build(DB(cfg["db_path"]), log=log, series_gap_h=cfg.get("series_gap_hours", 3))
        elif st == "train":
            n = DB(cfg["db_path"]).one("SELECT COUNT(*) c FROM games")["c"]
            if n < 50:
                log(f"⚠️ 커뮤니티 내전이 {n}경기라 학습하기엔 적어요 (50경기 이상 필요). 수집을 더 한 뒤 다시 실행해 주세요.")
                return False
            for k in range(int(opts["loops"])):
                log(f"=== 학습 루프 {k + 1}/{opts['loops']} ===")
                cmd_train(cfg, int(opts["trials"]), advise=bool(opts["llm"]), log=log)
        elif st == "publish":
            if not publish(cfg, log=log):
                up_ok = False
                log("⚠️ 업로드는 실패했지만 학습 결과는 output/model 에 저장돼 있어요.")
    m, s = divmod(int(time.time() - t0), 60)
    log(f"@@DONE 전체 완료 ({m}분 {s}초)")
    if not up_ok:
        log(f"❌ 분석은 끝났지만 GitHub 에 못 올렸어요 · {m}분 {s}초 — 위의 이유를 해결한 뒤 [업로드만]을 누르면 돼요 (다시 분석하지 않아도 돼요)")
        return False
    log(f"✅ 전체 완료 · {m}분 {s}초")
    return True
