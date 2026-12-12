"""학습 결과 → 룽잉닷컴이 읽을 수 있는 JSON

  공용 (모든 커뮤니티 기록으로 학습)
    model/latest.json         수식(가중치) · 진영 보정 · 커뮤니티 목록
    model/champions.json      라인별 챔피언 성적 · 챔피언 상성(맞라인) · 라인별 지표 평균
  커뮤니티별 (그 커뮤니티 내전만으로 계산 — 멤버 간 궁합 · 상대전적 · Elo 섞이지 않음)
    model/communities/<커뮤니티ID>/players.json
  호환용
    model/players.json        모든 커뮤니티 선수를 합친 것 (같은 사람이 여러 곳이면 판수 많은 커뮤니티 기준)

선수 전력 점수(score)는 선형 모델을 선수 단위로 쪼갠 값이라 그대로 더하고 뺄 수 있다.

    승률(A팀) = sigmoid( bias + (ΣA팀 score − ΣB팀 score) / 5 )

bias 는 기본 0(진영 모를 때). 블루/레드를 알면 side_bias 를 더한다.
"""
import json
import math
import re
from pathlib import Path

import numpy as np

from .features import ROLES, FEATURE_NAMES, PLAYER_FEATURES, current_profiles

SCHEMA = "naejeon-lab/model@2"


def _norm_id(name, tag):
    return f"{(name or '').strip()}#{(tag or '').strip()}".lower()


def _safe(cid):
    return re.sub(r"[^A-Za-z0-9_-]", "_", str(cid))[:80] or "_"


def _accounts(db, cid):
    """그 커뮤니티 내전 기록이 있는 선수 (닉네임은 그 커뮤니티에서 가장 최근 내전 기록의 닉네임)"""
    return [dict(a) for a in db.q(
        "SELECT p.puuid, p.name game_name, p.tag tag_line, COALESCE(m.source, 'member') source FROM game_players p "
        "JOIN games g ON g.match_id=p.match_id AND COALESCE(g.cid, '_all')=? "
        "JOIN (SELECT p2.puuid, MAX(p2.game_start) t FROM game_players p2 JOIN games g2 ON g2.match_id=p2.match_id "
        "      AND COALESCE(g2.cid, '_all')=? GROUP BY p2.puuid) l ON l.puuid=p.puuid AND l.t=p.game_start "
        "LEFT JOIN members m ON m.puuid=p.puuid GROUP BY p.puuid", (cid, cid))]


# 웹 레이더(라인별 핵심 지표 그래프)용 실제 지표 값 — 모델 변수 선택과 상관없이 항상 내보내요
#   (예: lane_ai · obj 가 모델에서 빠져도 그래프에는 실제 라인전 AI 점수 · 오브젝트 관여 수로 보여줄 수 있게)
#   값은 features.player_features 의 '표본 보정된 가중 평균' (그 라인 판수가 적으면 라인 평균 쪽으로 당겨진 값)
RADAR_STATS = ["ai", "lane_ai", "kda", "kp", "cspm", "dpm", "gpm", "dtpm", "vision", "vspm", "dmg_share", "gold_share",
               "early_death", "solo_kill", "obj", "ccpm", "dead_pct", "gd15", "csd15"]


def _community_players(db, cid, feats, P, hist, state):
    accounts = _accounts(db, cid)
    if not accounts:
        return {}
    profiles = current_profiles(db, hist, state, P, accounts)
    # 결측 보정 · 0점 기준: 이 커뮤니티 현재 선수들 평균 (평균 선수 = 0점)
    pop = {}
    for ft in feats:
        vals = [profiles[a["puuid"]][r][ft["name"]] for a in accounts for r in ROLES
                if not _nan(profiles[a["puuid"]][r][ft["name"]])]
        pop[ft["name"]] = float(np.mean(vals)) if vals else 0.0

    def score(feat_row):
        s, parts = 0.0, {}
        for ft in feats:
            v = feat_row.get(ft["name"])
            v = pop[ft["name"]] if _nan(v) else v
            c = ft["weight"] * (v - pop[ft["name"]]) / ft["std"]
            parts[ft["name"]] = round(c, 4)
            s += c
        return s, parts

    extra = _custom_extras(db, accounts, cid)
    players = {}
    for a in accounts:
        pr = profiles[a["puuid"]]
        roles = {}
        for r in ROLES:
            s, parts = score(pr[r])
            roles[r] = {"score": round(s, 4), "role_share": _r(pr[r].get("role_share")),
                        "role_wr": _r(pr[r].get("role_wr")), "parts": parts}
            if (pr[r].get("role_share") or 0) > 0:   # 그 라인을 한 판이라도 했으면 실제 지표 값도
                st = {k: _r(pr[r].get(k)) for k in RADAR_STATS if not _nan(pr[r].get(k))}
                if st:
                    roles[r]["stats"] = st
        main = max(ROLES, key=lambda r: (pr[r].get("role_share") or 0))
        cs = state.get(a["puuid"], {"elo": 1500.0, "g": 0, "w": 0})
        key = _norm_id(a["game_name"], a["tag_line"])
        players[key] = {
            "name": f"{a['game_name']}#{a['tag_line']}", "puuid": a["puuid"], "puuid_source": "deeplol", "source": a["source"],
            "main_role": main, "best_role": max(ROLES, key=lambda r: roles[r]["score"]),
            "tier": _r(pr[main].get("tier")), "custom_elo": round(cs["elo"], 1), "custom_games": cs["g"],
            "custom_wins": cs["w"], "roles": roles,
        }
        ex = extra.get(a["puuid"])
        if ex:
            players[key].update(ex)
    return players


def export(db, report, P, hist, state, run_id, out_dir="output", log=print):
    """hist · state: 커뮤니티별 {cid: History} · {cid: state} (features.build_dataset 결과)"""
    out = Path(out_dir) / "model"
    out.mkdir(parents=True, exist_ok=True)
    f = report["formula"]
    feats = f["features"]
    names = {r["cid"]: r["name"] for r in db.q("SELECT cid, name FROM communities")}
    games_by = {r["c"]: r["n"] for r in db.q("SELECT COALESCE(cid, '_all') c, COUNT(*) n FROM games GROUP BY c")}

    comm_info, merged = [], {}
    for cid in sorted(hist):
        if cid == "_other":     # 어느 커뮤니티 명단에도 맞지 않는 경기 → 공용 학습에만 사용
            continue
        players = _community_players(db, cid, feats, P, hist[cid], state.get(cid, {}))
        if not players:
            continue
        rel = f"communities/{_safe(cid)}/players.json"
        (out / rel).parent.mkdir(parents=True, exist_ok=True)
        nm = names.get(cid, "전체" if cid == "_all" else cid)
        (out / rel).write_text(json.dumps({"schema": SCHEMA, "version": run_id, "community": {"cid": cid, "name": nm},
                                           "players": players}, ensure_ascii=False), encoding="utf-8")
        comm_info.append({"cid": cid, "name": nm, "games": games_by.get(cid, 0), "players": len(players), "file": rel})
        for k, pl in players.items():
            if k not in merged or pl["custom_games"] > merged[k]["custom_games"]:
                merged[k] = dict(pl, community=cid)
        log(f"  커뮤니티 {nm}: 선수 {len(players)}명 · 내전 {games_by.get(cid, 0)}경기")

    champ = champion_stats(db, run_id)
    (out / "champions.json").write_text(json.dumps(champ, ensure_ascii=False), encoding="utf-8")

    # 진영 보정: 학습 데이터 평균 차이가 0이 아닐 수 있어 절편에 흡수된 부분 분리
    side_bias = f["intercept"] - sum(ft["weight"] * ft["mean"] / ft["std"] for ft in feats)
    model = {
        "schema": SCHEMA,
        "version": run_id,
        "trained_at": report["trained_at"],
        "games": report["n_games"],
        "how_to_use": "A팀 승률 = 1/(1+exp(-(bias + (sum(A팀 선수 roles[라인].score) - sum(B팀 ...)) / 5))). "
                      "bias: 진영 모르면 0, A팀이 블루면 side_bias, 레드면 -side_bias. 명단에 없는 선수는 score 0. "
                      "선수 점수는 그 커뮤니티 파일(communities[].file)을 먼저 쓰고, 없으면 players.json.",
        "side_bias": round(side_bias, 4),
        "players_per_team": 5,
        "formula": f,
        "feature_params": P.to_dict(),
        "feature_docs": {k: v for k, v in PLAYER_FEATURES},
        "metrics": {k: report.get(k) for k in ("cv_linear", "cv_score", "holdout_linear", "holdout_score", "holdout_gbm",
                                               "series_linear", "series_score", "best_cv_logloss")},
        "players_file": "players.json",
        "players_count": len(merged),
        "communities": comm_info,
        "champions_file": "champions.json",
    }
    (out / "latest.json").write_text(json.dumps(model, ensure_ascii=False, indent=1), encoding="utf-8")
    (out / "players.json").write_text(json.dumps({"schema": SCHEMA, "version": run_id, "players": merged},
                                                 ensure_ascii=False), encoding="utf-8")
    log(f"내보내기 완료: {out / 'latest.json'} · 공용 수식 + 커뮤니티 {len(comm_info)}곳 · 선수 {len(merged)}명 · "
        f"챔피언 상성 {sum(len(v) for v in champ['vs'].values())}쌍")
    return model


# ── 공용: 라인별 챔피언 성적 · 챔피언 상성 · 라인별 지표 평균 (모든 커뮤니티 내전) ──
#   champs[라인]: [[챔피언, 판, 승, 평균킬, 평균데스, 평균어시, 분당CS, 분당딜, 15분골드차], ...]  판수 많은 순
#   vs[라인]:     [[챔피언, 상대 챔피언, 판, 승], ...]   CHAMP_VS_MIN 판 이상
#   lanes[라인]:  {지표: 평균}
CHAMP_VS_MIN = 3
_LANE_METRICS = ["kda", "kill_part", "cspm", "dpm", "gpm", "dtpm", "vision", "vspm", "gd10", "gd15", "csd15", "ai_score"]


def champion_stats(db, run_id=None):
    rows = db.q("SELECT match_id, team, role, champion, win, kills, deaths, assists, " + ", ".join(_LANE_METRICS) +
                " FROM game_players WHERE duration > 300 AND role IS NOT NULL AND role != ''")
    ch, by_m, lanes = {}, {}, {}
    for r in rows:
        role, c = r["role"], r["champion"] or "?"
        x = ch.setdefault(role, {}).setdefault(c, [0, 0, 0, 0, 0, [0.0, 0], [0.0, 0], [0.0, 0]])
        x[0] += 1; x[1] += 1 if r["win"] else 0
        x[2] += r["kills"] or 0; x[3] += r["deaths"] or 0; x[4] += r["assists"] or 0
        for i, k in ((5, "cspm"), (6, "dpm"), (7, "gd15")):
            if r[k] is not None:
                x[i][0] += float(r[k]); x[i][1] += 1
        by_m.setdefault(r["match_id"], []).append(r)
        L = lanes.setdefault(role, {})
        for k in _LANE_METRICS:
            if r[k] is not None:
                v = L.setdefault(k, [0.0, 0]); v[0] += float(r[k]); v[1] += 1
    vs = {}
    for ps in by_m.values():
        for p in ps:
            o = next((q for q in ps if q["team"] != p["team"] and q["role"] == p["role"]), None)
            if o is None or not p["champion"] or not o["champion"]:
                continue
            v = vs.setdefault(p["role"], {}).setdefault((p["champion"], o["champion"]), [0, 0])
            v[0] += 1; v[1] += 1 if p["win"] else 0
    avg = lambda a: round(a[0] / a[1], 3) if a[1] else None
    out = {"schema": "naejeon-lab/champions@1", "version": run_id, "champs": {}, "vs": {}, "lanes": {}}
    for role, cm in ch.items():
        out["champs"][role] = [[c, x[0], x[1], round(x[2] / x[0], 2), round(x[3] / x[0], 2), round(x[4] / x[0], 2),
                                avg(x[5]), avg(x[6]), avg(x[7])] for c, x in sorted(cm.items(), key=lambda kv: -kv[1][0])]
    for role, vm in vs.items():
        out["vs"][role] = [[a, b, g, w] for (a, b), (g, w) in sorted(vm.items(), key=lambda kv: -kv[1][0]) if g >= CHAMP_VS_MIN][:3000]
    for role, L in lanes.items():
        out["lanes"][role] = {k: avg(v) for k, v in L.items()}
    return out


# ── 룽잉닷컴 표시용: 챔피언 내전 성적 · 팀원 궁합 · 맞라인 상대전적 (전체 내전 기록) ──
#   champs: [[챔피언, 판, 승, 킬합, 데스합, 어시합, 주 라인], ...]  판수 많은 순 최대 CHAMP_MAX 개
#   duo:    [[팀원 키(닉네임#태그 소문자), 같이 한 판, 승], ...]     DUO_MIN 판 이상, 승률 높은/낮은 순 각 DUO_MAX 개
#   vs:     [[맞라인 상대 키, 판, 승], ...]                          VS_MIN 판 이상, 판수 많은 순 VS_MAX 개
#   vs_champ: [[맞라인 상대 챔피언, 판, 승], ...]                    VS_MIN 판 이상, 판수 많은 순 VS_MAX 개
#   recent: [[시각(ms), 라인, 챔피언, 승(1/0), 킬, 데스, 어시], ...]  최근 RECENT_MAX 판
CHAMP_MAX, DUO_MIN, DUO_MAX, VS_MIN, VS_MAX, RECENT_MAX = 15, 3, 6, 2, 10, 10
ACT_BASE = 18262   # 1970-01-01부터 2020-01-01까지 날 수 (act 날짜 기준점)


def _custom_extras(db, accounts, cid=None):
    """그 커뮤니티 내전만으로 (팀원 궁합 · 맞라인 상대전적이 다른 커뮤니티와 섞이지 않게)"""
    want = {a["puuid"] for a in accounts}
    keyof = {a["puuid"]: _norm_id(a["game_name"], a["tag_line"]) for a in accounts}
    rows = db.q("SELECT p.match_id, p.puuid, p.game_start, p.team, p.role, p.win, p.champion, p.kills, p.deaths, p.assists "
                "FROM game_players p JOIN games g ON g.match_id=p.match_id "
                + ("WHERE COALESCE(g.cid, '_all')=? " if cid is not None else "") + "ORDER BY p.game_start",
                (cid,) if cid is not None else ())
    by_match = {}
    for r in rows:
        by_match.setdefault(r[0], []).append(r)
    champ, duo, vs, vsc, recent = {}, {}, {}, {}, {}
    act = {}   # 내전 참여 잔디용: 날짜(한국 시간)별 판수 · 승수 — 전체 기간
    for mid, ps in by_match.items():
        for (_, pu, t, team, role, win, ch, k, d, a) in ps:
            if pu not in want:
                continue
            w = 1 if win else 0
            c = champ.setdefault(pu, {}).setdefault(ch or "?", [0, 0, 0, 0, 0, {}])
            c[0] += 1; c[1] += w; c[2] += k or 0; c[3] += d or 0; c[4] += a or 0
            c[5][role] = c[5].get(role, 0) + 1
            recent.setdefault(pu, []).append([int(t or 0), role, ch, w, k or 0, d or 0, a or 0])
            if t:
                dk = int((int(t) // 1000 + 9 * 3600) // 86400) - ACT_BASE   # 2020-01-01(KST)부터 며칠째
                x = act.setdefault(pu, {}).setdefault(dk, [0, 0]); x[0] += 1; x[1] += w
            for (_, pu2, _t, team2, role2, _w, ch2, *_r) in ps:
                if pu2 == pu or not pu2:
                    continue
                if team2 == team:
                    x = duo.setdefault(pu, {}).setdefault(pu2, [0, 0]); x[0] += 1; x[1] += w
                elif role and role2 == role:
                    x = vs.setdefault(pu, {}).setdefault(pu2, [0, 0]); x[0] += 1; x[1] += w
                    if ch2:
                        x = vsc.setdefault(pu, {}).setdefault(ch2, [0, 0]); x[0] += 1; x[1] += w
    # 상대 키: 명단에 있으면 닉네임#태그, 없으면 그 경기 기록의 닉네임
    names = {r[0]: _norm_id(r[1], r[2]) for r in db.q(
        "SELECT p.puuid, p.name, p.tag FROM game_players p JOIN (SELECT puuid, MAX(game_start) t FROM game_players GROUP BY puuid) l "
        "ON l.puuid=p.puuid AND l.t=p.game_start GROUP BY p.puuid")}
    names.update(keyof)
    out = {}
    for pu in want:
        e = {}
        cm = champ.get(pu)
        if cm:
            lst = sorted(cm.items(), key=lambda kv: (-kv[1][0], -kv[1][1]))[:CHAMP_MAX]
            e["champs"] = [[ch, v[0], v[1], v[2], v[3], v[4], max(v[5], key=v[5].get) if v[5] else None] for ch, v in lst]
        dm = duo.get(pu)
        if dm:
            ok = [(names.get(p2, p2), g, w) for p2, (g, w) in dm.items() if g >= DUO_MIN]
            best = sorted(ok, key=lambda x: (-(x[2] / x[1]), -x[1]))[:DUO_MAX]
            worst = sorted(ok, key=lambda x: ((x[2] / x[1]), -x[1]))[:DUO_MAX]
            seen, lst = set(), []
            for x in best + worst:
                if x[0] not in seen:
                    seen.add(x[0]); lst.append(list(x))
            if lst:
                e["duo"] = lst
        vm = vs.get(pu)
        if vm:
            lst = sorted(((names.get(p2, p2), g, w) for p2, (g, w) in vm.items() if g >= VS_MIN), key=lambda x: -x[1])[:VS_MAX]
            if lst:
                e["vs"] = [list(x) for x in lst]
        vc = vsc.get(pu)
        if vc:
            lst = sorted(((c2, g, w) for c2, (g, w) in vc.items() if g >= VS_MIN), key=lambda x: -x[1])[:VS_MAX]
            if lst:
                e["vs_champ"] = [list(x) for x in lst]
        rc = recent.get(pu)
        if rc:
            e["recent"] = rc[-RECENT_MAX:][::-1]
        ac = act.get(pu)
        if ac:   # "며칠째:판수:승수,…" (짧게) — 웹 stats 상세의 🌱 내전 참여 기록에서 씀
            e["act"] = ",".join(f"{dk}:{v[0]}:{v[1]}" for dk, v in sorted(ac.items()))
        if e:
            out[pu] = e
    return out


def _nan(v):
    return v is None or (isinstance(v, float) and math.isnan(v))


def _r(v, d=4):
    return None if _nan(v) else round(float(v), d)
