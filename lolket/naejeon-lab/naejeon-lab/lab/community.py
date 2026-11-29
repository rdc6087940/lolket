"""학습 대상 커뮤니티 · 멤버 (룽잉닷컴에 등록된 커뮤니티 → deeplol 멤버 명단 → 최근 게임 필터)

  1) 룽잉닷컴 커뮤니티 목록 불러오기 (api.roonging.com 공개 읽기 · deeplol 커뮤니티 번호 포함)
  2) 학습 대상 커뮤니티 고르기
  3) 멤버 동기화: 커뮤니티마다 deeplol 멤버 명단을 받아 community_members 에 저장하고,
     최근 게임 필터(최근 N일 안에 내전 · 내전 M판 이상)를 통과한 멤버만 수집 대상(members.active=1)으로 둬요.
     필터를 통과하지 못한 멤버도 명단에는 남겨서 "10명 전원 멤버" 내전 판정에는 그대로 써요.
  4) members.txt 도 같이 써 둬요 (예전 방식 · 참고용)
"""
import time

import requests

from .db import now_ms
from .deeplol import DeepLol

ROONG_API = "https://api.roonging.com"
DAY = 86400 * 1000


def fetch_roonging_communities(log=print):
    """룽잉닷컴 커뮤니티 목록 → [{cid, name, dl_server_id, official}] (deeplol 커뮤니티 번호 없는 곳도 포함)"""
    r = requests.post(ROONG_API + "/db-public-read", json={"path": "communities_info"},
                      headers={"Origin": "https://roonging.com", "Referer": "https://roonging.com/"}, timeout=30)
    r.raise_for_status()
    j = r.json()
    if not j.get("ok"):
        raise RuntimeError(j.get("error") or "룽잉닷컴 커뮤니티 목록을 받지 못했어요")
    out = []
    for cid, c in (j.get("data") or {}).items():
        if not isinstance(c, dict):
            continue
        sid = c.get("deeplolServerId")
        out.append({"cid": cid, "name": str(c.get("name") or cid), "dl_server_id": str(sid) if sid else None,
                    "official": bool(c.get("official"))})
    out.sort(key=lambda x: (not x["official"], x["dl_server_id"] is None, x["name"]))
    log(f"룽잉닷컴 커뮤니티 {len(out)}곳 (deeplol 연결 {sum(1 for x in out if x['dl_server_id'])}곳)")
    return out


def save_communities(db, lst):
    """불러온 목록 저장 (이미 고른 학습 대상 표시는 그대로)"""
    for c in lst:
        db.x("INSERT INTO communities(cid, name, dl_server_id) VALUES(?,?,?) "
             "ON CONFLICT(cid) DO UPDATE SET name=excluded.name, dl_server_id=excluded.dl_server_id",
             (c["cid"], c["name"], c["dl_server_id"]))
    db.commit()


def list_communities(db):
    return [dict(r) for r in db.q("SELECT * FROM communities ORDER BY selected DESC, name")]


def set_selected(db, cids):
    cids = set(cids)
    for r in db.q("SELECT cid FROM communities"):
        db.x("UPDATE communities SET selected=? WHERE cid=?", (1 if r["cid"] in cids else 0, r["cid"]))
    db.commit()


def selected(db):
    return [dict(r) for r in db.q("SELECT * FROM communities WHERE selected=1 AND dl_server_id IS NOT NULL ORDER BY name")]


def passes(m, flt, now=None):
    """최근 게임 필터: recent_days 안에 마지막 내전 (0 = 기간 제한 없음) · min_games 판 이상"""
    now = now or now_ms()
    days = int(flt.get("recent_days") or 0)
    mg = int(flt.get("min_games") or 0)
    if (m.get("games") or 0) < mg:
        return False
    if days > 0 and (m.get("last_ms") or 0) < now - days * DAY:
        return False
    return True


def fetch_roster(dl, server_id, log=print):
    """deeplol 커뮤니티 멤버 명단 → [{puuid, name, tag, games, last_ms}]"""
    st, mem = dl.server_members(server_id)
    out = []
    for m in mem or []:
        pu = m.get("puu_id")
        if not pu:
            continue
        ts = m.get("creation_timestamp") or 0
        try:
            ts = float(ts)
        except (TypeError, ValueError):
            ts = 0
        out.append({"puuid": pu, "name": m.get("riot_name"), "tag": m.get("riot_tag"),
                    "games": int(m.get("cnt") or 0), "last_ms": int(ts * 1000) if ts < 1e11 else int(ts)})
    return st, out


def preview(dl, comms, flt, log=print):
    """동기화 전에 필터를 바꿔 보며 인원만 확인 → {cid: (전체, 통과)}"""
    res, now = {}, now_ms()
    for c in comms:
        st, ro = fetch_roster(dl, c["dl_server_id"], log)
        res[c["cid"]] = (len(ro), sum(1 for m in ro if passes(m, flt, now)), st)
    return res


def sync_members(db, flt, log=print, dl=None, members_file="members.txt"):
    """학습 대상 커뮤니티 멤버 명단 동기화 + 최근 게임 필터 → members(수집 대상)"""
    dl = dl or DeepLol(log=log)
    comms = selected(db)
    if not comms:
        log("학습 대상 커뮤니티가 없어요. 커뮤니티를 먼저 골라 주세요.")
        return {}
    now = now_ms()
    summary = {}
    for c in comms:
        st, ro = fetch_roster(dl, c["dl_server_id"], log)
        if st != 200 or not ro:
            log(f"  ⚠️ {c['name']}: deeplol 멤버 명단을 받지 못했어요 (상태 {st}) — 지난번 명단을 그대로 써요")
            continue
        db.x("DELETE FROM community_members WHERE cid=?", (c["cid"],))
        act = 0
        rows = []
        for m in ro:
            a = 1 if passes(m, flt, now) else 0
            act += a
            rows.append((c["cid"], m["puuid"], m["name"], m["tag"], m["games"], m["last_ms"], a))
        db.many("INSERT OR REPLACE INTO community_members VALUES(?,?,?,?,?,?,?)", rows)
        db.x("UPDATE communities SET synced_at=?, roster_count=?, active_count=? WHERE cid=?", (now, len(ro), act, c["cid"]))
        summary[c["cid"]] = (len(ro), act)
        log(f"  {c['name']}: 멤버 {len(ro)}명 중 필터 통과 {act}명")
    db.commit()

    # members = 고른 커뮤니티 명단 전체(내전 판정용) · active = 어느 커뮤니티에서든 필터 통과(수집 대상)
    cids = [c["cid"] for c in comms]
    qm = ",".join("?" * len(cids))
    rows = db.q(f"SELECT puuid, MAX(active) a, MAX(name) name, MAX(tag) tag, GROUP_CONCAT(cid) cs, MAX(games) g "
                f"FROM community_members WHERE cid IN ({qm}) GROUP BY puuid", cids)
    db.x("UPDATE members SET active=0")
    for r in rows:
        db.x("INSERT INTO members(puuid, game_name, tag_line, note, source, added_at, active) VALUES(?,?,?,?,?,?,?) "
             "ON CONFLICT(puuid) DO UPDATE SET game_name=COALESCE(excluded.game_name, members.game_name), "
             "tag_line=COALESCE(excluded.tag_line, members.tag_line), active=excluded.active, "
             "riot_status=CASE WHEN members.riot_status=404 AND (members.game_name IS NOT excluded.game_name "
             "OR members.tag_line IS NOT excluded.tag_line) THEN 0 ELSE members.riot_status END",
             (r["puuid"], r["name"], r["tag"], f"커뮤니티 {r['cs']} · 내전 {r['g']}판", "community", now, r["a"]))
    db.commit()
    n_all = len(rows)
    n_act = sum(1 for r in rows if r["a"])
    log(f"수집 대상: {n_act}명 (고른 커뮤니티 멤버 {n_all}명 · 나머지는 내전 판정에만 사용)")

    # members.txt (참고용 · 예전 방식과 호환)
    if members_file:
        act_rows = db.q(f"SELECT m.puuid, m.game_name, m.tag_line, MAX(cm.games) g FROM members m JOIN community_members cm "
                        f"ON cm.puuid=m.puuid AND cm.cid IN ({qm}) WHERE m.active=1 GROUP BY m.puuid ORDER BY g DESC", cids)
        with open(members_file, "w", encoding="utf-8") as f:
            f.write("# 응용프로그램이 룽잉닷컴 학습 대상 커뮤니티 + 최근 게임 필터로 만든 명단 (직접 고치지 않아도 돼요)\n")
            f.write("# deeplol puuid<탭>닉네임#태그 (메모)\n")
            for r in act_rows:
                f.write(f"{r['puuid']}\t{r['game_name']}#{r['tag_line']} (내전 {r['g']}판)\n")
    db.set_meta("member_filter", flt)
    db.set_meta("member_synced_at", now)
    return summary


def community_of_games(db, min_members=8, log=print):
    """build 뒤: 경기마다 어느 커뮤니티 내전인지 정함 (그 커뮤니티 명단에 있는 사람이 가장 많은 곳 · min_members 명 이상)
    명단이 하나도 없으면(예전 데이터 · 데모) 모두 '_all' 한 커뮤니티"""
    roster = {}
    for r in db.q("SELECT cid, puuid FROM community_members"):
        roster.setdefault(r["puuid"], set()).add(r["cid"])
    names = {r["cid"]: r["name"] for r in db.q("SELECT cid, name FROM communities")}
    if not roster:
        db.x("UPDATE games SET cid='_all'")
        db.commit()
        return {"_all": db.one("SELECT COUNT(*) c FROM games")["c"]}
    by_match = {}
    for r in db.q("SELECT match_id, puuid FROM game_players"):
        by_match.setdefault(r["match_id"], []).append(r["puuid"])
    cnt = {}
    for mid, ps in by_match.items():
        tally = {}
        for pu in ps:
            for c in roster.get(pu, ()):
                tally[c] = tally.get(c, 0) + 1
        cid = None
        if tally:
            best = max(tally.values())
            if best >= min_members:
                cid = sorted(c for c, v in tally.items() if v == best)[0]
        cid = cid or "_other"
        db.x("UPDATE games SET cid=? WHERE match_id=?", (cid, mid))
        cnt[cid] = cnt.get(cid, 0) + 1
    db.commit()
    log("커뮤니티별 내전: " + ", ".join(f"{names.get(c, c)} {n}경기" for c, n in sorted(cnt.items(), key=lambda kv: -kv[1])))
    return cnt
