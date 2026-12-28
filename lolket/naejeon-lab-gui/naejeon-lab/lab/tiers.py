"""라인별 내전 티어 — AI 분석 점수(라인별 전력)를 아이언~챌린저 티어로 바꿈

  model/communities/<커뮤니티ID>/tiers.json   (룽잉닷컴이 읽음 · 업로드할 때마다 새로 계산)

계산 (커뮤니티마다 따로)
  1) 라인별 AI 점수  players.json 의 roles[라인].score (라인 퍼포먼스 · 승률 · Elo · 숙련도 등 학습된 수식 점수)
  2) 그 라인을 하는 사람들 사이의 위치(백분위)를 구하고
  3) 그 커뮤니티 멤버들의 최고티어 분포에서 같은 위치의 티어로 바꿈 (상위 10% 실력 = 최고티어 상위 10%)
  4) 판수가 적은 라인은 표본이 부족하므로 본인 최고티어 쪽으로 당김: (판수 × 계산값 + K × 최고티어) / (판수 + K)
  · 판수가 0인 라인 = 언랭(null) · 판수가 가장 많은 라인 = 대표 내전 티어

티어 값(v): 아이언4 = 0, 한 단계(디비전)마다 +100, 다이아1 = 2700, 마스터 이상 = 2800 + LP
파일 모양: players[딥롤 puuid] = { n: [닉네임#태그 소문자, ...], m: 대표 라인 번호, p: 본인 최고티어 값(모르면 없음),
           l: [[v, 판, 승, 아래 비율(‰), 당기기 전 값] 또는 null × 5(탑·정글·미드·원딜·서폿)] }
  · 맨 위 k = 당기는 강도(판) · rn = 라인마다 순위를 매긴 사람 수 → 룽잉닷컴이 '왜 이 티어인지' 계산 근거로 보여줘요
  · 예전 파일(tiers@1)은 l 이 [v, 판, 승] 뿐이에요
"""
import json
import time
from pathlib import Path

import requests

from .features import ROLES

ROONG_API = "https://api.roonging.com"
SCHEMA = "naejeon-lab/tiers@2"
PULL_K = 5          # 판수가 적을 때 본인 최고티어 쪽으로 당기는 강도 (판)
MIN_PEAKS = 20      # 최고티어를 아는 사람이 이보다 적으면 기준을 세울 수 없음
BASES = ["IRON", "BRONZE", "SILVER", "GOLD", "PLATINUM", "EMERALD", "DIAMOND"]
HIGH = ["MASTER", "GRANDMASTER", "CHALLENGER"]
DIVS = {"I": 1, "II": 2, "III": 3, "IV": 4, "1": 1, "2": 2, "3": 3, "4": 4}


def tier_value(tier, lp=0):
    """'DIAMOND II' · 'MASTER' + lp → 티어 값. 모르는 티어 · 언랭은 None"""
    p = str(tier or "").upper().split()
    if not p:
        return None
    if p[0] in HIGH:
        try:
            n = int(float(lp or 0))
        except (TypeError, ValueError):
            n = 0
        if len(p) > 1 and p[1].replace("LP", "").isdigit():
            n = int(p[1].replace("LP", ""))
        return 2800 + max(0, n)
    if p[0] not in BASES:
        return None
    return BASES.index(p[0]) * 400 + (4 - (DIVS.get(p[1], 4) if len(p) > 1 else 4)) * 100


def value_label(v):
    if v >= 2800:
        return f"MASTER+ {int(v - 2800)}LP"
    i = max(0, min(27, int(v / 100 + 0.5)))
    return f"{BASES[i // 4]} {4 - i % 4}"


def _quantile(sorted_vals, q):
    x = max(0.0, min(1.0, q)) * (len(sorted_vals) - 1)
    i = int(x)
    j = min(i + 1, len(sorted_vals) - 1)
    return sorted_vals[i] + (sorted_vals[j] - sorted_vals[i]) * (x - i)


def _percentile(sorted_vals, s):
    """s 보다 낮은 사람 비율 (동점은 절반)"""
    from bisect import bisect_left, bisect_right
    return (bisect_left(sorted_vals, s) + bisect_right(sorted_vals, s)) / 2 / len(sorted_vals)


def lane_tiers(players, games, peaks, info=None):
    """players: {puuid: {라인: 점수}} · games: {puuid: {라인: (판, 승)}} · peaks: {puuid: 티어 값}
    → {puuid: [대표 라인 번호, [[v, 판, 승, 아래 비율‰, 당기기 전 값] | None × 5]]}   기준을 세울 수 없으면 None
    info(dict) 를 주면 rn(라인마다 순위를 매긴 사람 수) · k 를 채워요"""
    dist = sorted(peaks[p] for p in games if p in peaks and p in players)
    if len(dist) < MIN_PEAKS:
        return None
    ref = {}
    for r in ROLES:
        for need in (10, 3, 1):       # 표본이 충분한 사람들로 기준을 세움 (모자라면 완화)
            v = sorted(players[p][r] for p, g in games.items() if p in players and g.get(r, (0, 0))[0] >= need)
            if len(v) >= MIN_PEAKS or need == 1:
                ref[r] = v
                break
    if info is not None:
        info["rn"] = [len(ref[r]) for r in ROLES]
        info["k"] = PULL_K
    out = {}
    for p, g in games.items():
        if p not in players:
            continue
        lanes = []
        for r in ROLES:
            n, w = g.get(r, (0, 0))
            if not n or not ref[r]:
                lanes.append(None)
                continue
            q = _percentile(ref[r], players[p][r])
            v0 = _quantile(dist, q)
            v = (n * v0 + PULL_K * peaks[p]) / (n + PULL_K) if p in peaks else v0
            lanes.append([round(v), n, w, round(q * 1000), round(v0)])
        if any(lanes):
            m = max((i for i in range(5) if lanes[i]), key=lambda i: (lanes[i][1], players[p][ROLES[i]]))
            out[p] = [m, lanes]
    return out


def fetch_peaks(cid):
    """룽잉닷컴에 저장된 멤버 최고티어 → {딥롤 puuid: 티어 값} (딥롤에는 요청하지 않음)"""
    r = requests.post(ROONG_API + "/peak-tiers-read", json={"communityId": cid},
                      headers={"Origin": "https://roonging.com", "Referer": "https://roonging.com/"}, timeout=60)
    r.raise_for_status()
    j = r.json()
    if not j.get("ok"):
        raise RuntimeError(j.get("error") or "응답 오류")
    out = {}
    for pu, x in (j.get("data") or {}).items():
        v = tier_value(x.get("tier"), x.get("lp")) if isinstance(x, dict) else tier_value(x)
        if v is not None:
            out[pu] = v
    return out


def build_tiers(db, out_dir="output", log=print, fetch=fetch_peaks):
    """output/model 의 커뮤니티별 players.json + 내전 기록 → tiers.json (학습을 다시 하지 않아도 됨)"""
    base = Path(out_dir) / "model" / "communities"
    if not base.exists():
        return 0
    cur = {r["puuid"]: f"{r['game_name']}#{r['tag_line']}".lower() for r in db.q(
        "SELECT puuid, game_name, tag_line FROM members WHERE game_name IS NOT NULL")}
    done = 0
    for f in sorted(base.glob("*/players.json")):
        src = json.loads(f.read_text(encoding="utf-8"))
        cid = (src.get("community") or {}).get("cid") or f.parent.name
        name = (src.get("community") or {}).get("name") or cid
        scores, names = {}, {}
        for key, p in (src.get("players") or {}).items():
            scores[p["puuid"]] = {r: float(p["roles"][r]["score"]) for r in ROLES}
            names[p["puuid"]] = list(dict.fromkeys([key] + ([cur[p["puuid"]]] if p["puuid"] in cur else [])))
        games = {}
        for r in db.q("SELECT p.puuid pu, p.role ro, COUNT(*) n, SUM(p.win) w FROM game_players p JOIN games g ON g.match_id=p.match_id "
                      "WHERE COALESCE(g.cid, '_all')=? AND p.duration > 300 GROUP BY p.puuid, p.role", (cid,)):
            if r["ro"] in ROLES:
                games.setdefault(r["pu"], {})[r["ro"]] = (int(r["n"]), int(r["w"] or 0))
        try:
            peaks = fetch(cid)
        except Exception as e:
            log(f"  ⚠️ {name}: 최고티어를 불러오지 못해 내전 티어를 새로 계산하지 못했어요 ({e}) — 지난번 결과를 그대로 써요")
            continue
        info = {}
        res = lane_tiers(scores, games, peaks, info)
        if res is None:
            log(f"  ⚠️ {name}: 최고티어를 아는 멤버가 {MIN_PEAKS}명보다 적어 내전 티어를 계산하지 못했어요 (전적 페이지 → 전체 최고티어 업데이트)")
            continue
        data = {"schema": SCHEMA, "version": src.get("version"), "at": int(time.time() * 1000), "cid": cid, "name": name,
                "peaks": len(peaks), "k": info.get("k", PULL_K), "rn": info.get("rn"),
                "players": {pu: dict({"n": names[pu], "m": m, "l": ls}, **({"p": round(peaks[pu])} if pu in peaks else {})) for pu, (m, ls) in res.items()}}
        (f.parent / "tiers.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        log(f"  내전 티어 {name}: {len(res)}명 (최고티어 기준 {len(peaks)}명)")
        done += 1
    return done
