"""최적화용 빠른 특징 계산 — features.build_dataset 의 X, y 와 같은 값을 한꺼번에(벡터로) 계산

build_dataset 은 시도(trial)마다 전체 경기 × 10명을 한 명씩 계산해서 느리다. 최적화에는 X, y 만 필요하므로
  - DB 읽기 · 티어 · 궁합/상대전적/상성 판수처럼 파라미터와 무관한 것은 처음 한 번만 준비하고
  - 시간 가중 평균은 '누적합의 차이'로 (선수별 기록을 비슷한 길이끼리 묶어서) 한 번에 구하고
  - Elo 만 경기 순서대로 다시 계산한다.
최종 학습 · 내보내기는 그대로 build_dataset 을 쓴다. 수식을 바꿀 때는 features.py 와 여기를 같이 고칠 것
(같은 값인지 확인: python -m lab.fast [config.yaml])
"""
import math

import numpy as np

from .features import (DAY, FEATURE_NAMES, FeatureParams, _HIST_SQL, _STAT_COLS, _STAT_FEAT, History, build_dataset)

_SHIFT = 1 << 42        # 시각(ms) < 2^42 → (묶음 번호, 시각)을 정수 하나로


class _Series:
    """(묶음, 시각) 순으로 정렬된 기록. 묶음 = 선수 · 선수+라인 · 선수+챔피언"""

    def __init__(self, sid, t, cols):
        o = np.lexsort((np.arange(len(t)), t, sid))
        self.t, self.cols = t[o].astype(float), cols[o]
        self.key = sid[o].astype(np.int64) * _SHIFT + t[o].astype(np.int64)
        s = sid[o]
        n = len(s)
        start = np.flatnonzero(np.r_[True, s[1:] != s[:-1]]) if n else np.zeros(0, int)
        length = np.diff(np.r_[start, n])
        self.start_of = {}
        self.first = np.zeros(int(sid.max()) + 1 if n else 1, int)
        self.first[s[start]] = start
        last_t = np.repeat(self.t[start + length - 1], length) if n else self.t
        self.age = (last_t - self.t) / DAY                    # 묶음의 마지막 기록 기준 경과일
        self.last_t = np.zeros(len(self.first))
        self.last_t[s[start]] = self.t[start + length - 1]
        # 길이가 비슷한 묶음끼리 (묶음 수 × 길이) 표로
        self.batches = []
        order = np.argsort(length, kind="stable")
        i = 0
        while i < len(order):
            L0 = length[order[i]]
            j = int(np.searchsorted(length[order], max(L0 * 1.25, L0 + 2), side="right"))
            L = int(length[order[j - 1]])
            step = max(1, 400000 // L)
            for a in range(i, j, step):
                g = order[a:min(j, a + step)]
                pos = np.arange(L)[None, :]
                ok = pos < length[g][:, None]
                self.batches.append((np.where(ok, start[g][:, None] + pos, 0), ok))
            i = j

    def bounds(self, sid, t):
        return np.searchsorted(self.key, sid * _SHIFT + t.astype(np.int64), side="left")

    def cumsum(self, half_life):
        """묶음 안에서 '그 기록 직전까지'의 가중합 표 (n × 열), 그리고 끝 포함 합을 구하기 위한 마지막 행 처리"""
        w = np.power(0.5, self.age / half_life)
        v = self.cols * w[:, None]
        out = np.empty_like(v)
        for idx, ok in self.batches:
            c = np.cumsum(np.where(ok[:, :, None], v[idx], 0.0), axis=1)
            out[idx[ok]] = c[ok]
        return out                                            # out[i] = 묶음 시작 ~ i (i 포함)

    @staticmethod
    def between(cum, first, lo, hi):
        """[lo, hi) 구간 합"""
        a = np.where((hi > first)[:, None], cum[np.maximum(hi - 1, 0)], 0.0)
        b = np.where((lo > first)[:, None], cum[np.maximum(lo - 1, 0)], 0.0)
        return a - b


class FastData:
    def __init__(self, db):
        rows = db.q(_HIST_SQL)
        shared = History(rows=rows)
        ids = {}
        gid = lambda *k: ids.setdefault(k, len(ids))          # (종류, 커뮤니티, 선수, …) → 번호
        n = len(rows)
        t = np.array([int(r["game_start"] or 0) for r in rows], dtype=np.int64)
        win = np.array([float(r["win"] or 0) for r in rows])
        S = np.array([[np.nan if r[c] is None else float(r[c]) for c in _STAT_COLS] for r in rows], dtype=float).reshape(n, len(_STAT_COLS))
        K = ~np.isnan(S)
        base = np.column_stack([np.ones(n), win, np.where(K, S, 0.0), K.astype(float)])
        s_all = np.array([gid("p", r["cid"], r["puuid"]) for r in rows], dtype=np.int64)
        s_role = np.array([gid("r", r["cid"], r["puuid"], r["role"] or "") for r in rows], dtype=np.int64)
        s_ch = np.array([gid("c", r["cid"], r["puuid"], r["champion"] or "") for r in rows], dtype=np.int64)
        self.all, self.role = _Series(s_all, t, base), _Series(s_role, t, base)
        self.champ = _Series(s_ch, t, base[:, :2])
        # 판수 · 승 · 값이 있는 판수 (가중치 없는 누적: 반감기와 무관)
        self.cnt_all, self.cnt_role = self.all.cumsum(1e18), self.role.cumsum(1e18)

        games = db.q("SELECT match_id, game_start, blue_win, COALESCE(cid, '_all') cid FROM games "
                     "WHERE blue_win IS NOT NULL AND duration > 300 ORDER BY game_start")
        gp = {}
        for r in db.q("SELECT match_id, puuid, team, role, champion, win, tier_score FROM game_players"):
            gp.setdefault(r["match_id"], []).append(r)
        y, qt, q_all, q_role, q_ch, has_r, has_c, team, tier, prior = [], [], [], [], [], [], [], [], [], []
        duo, vs, cv = [], [], []
        self.elo_games = []
        last_tier, pairs, lanevs, champvs, sidx, ridx = {}, {}, {}, {}, {}, {}
        pv_cache = {}

        def pv(role):
            if role not in pv_cache:
                src = shared.role_mean.get(role, shared.global_mean) if role else shared.global_mean
                pv_cache[role] = [src.get(c, shared.global_mean.get(c, 0.0)) for c in _STAT_COLS]
            return pv_cache[role]
        for g in games:
            ps = gp.get(g["match_id"], [])
            if len(ps) != 10:
                continue
            cid, gt = g["cid"], int(g["game_start"] or 0)
            blue, red = [p for p in ps if p["team"] == 100], [p for p in ps if p["team"] == 200]
            opp = {}
            for p in blue:
                o = next((q for q in red if q["role"] and q["role"] == p["role"]), None)
                if o:
                    opp[p["puuid"]], opp[o["puuid"]] = o["puuid"], p["puuid"]
            by = {p["puuid"]: p for p in ps}
            el = []
            for p in ps:
                pu, role, ch = p["puuid"], p["role"] or "", p["champion"] or ""
                ts = p["tier_score"] if p["tier_score"] is not None else last_tier.get((cid, pu))
                mates = [q["puuid"] for q in (blue if p["team"] == 100 else red) if q["puuid"] != pu]
                d = [pairs.get((cid,) + tuple(sorted((pu, m))), (0, 0)) for m in mates]
                duo.append((d + [(np.nan, np.nan)] * 9)[:9])
                vs.append(lanevs.get((cid, pu, opp[pu]), (0, 0)) if opp.get(pu) else (np.nan, np.nan))
                o = by.get(opp.get(pu))
                cv.append(champvs.get((p["role"], p["champion"], o["champion"]), (0, 0))
                          if o is not None and p["champion"] and o["champion"] else (np.nan, np.nan))
                qt.append(gt); team.append(p["team"]); tier.append(np.nan if ts is None else float(ts))
                q_all.append(ids.get(("p", cid, pu), -1)); q_role.append(ids.get(("r", cid, pu, role), -1))
                q_ch.append(ids.get(("c", cid, pu, ch), -1))
                has_r.append(bool(role)); has_c.append(bool(ch)); prior.append(pv(role))
                si = sidx.setdefault((cid, pu), len(sidx))
                ri = ridx.setdefault((cid, pu, role), len(ridx)) if role else -1
                el.append((si, ri, 1 if p["team"] == 100 else (2 if p["team"] == 200 else 0), None if ts is None else float(ts)))
            y.append(g["blue_win"])
            self.elo_games.append((el, float(g["blue_win"])))
            for p, e in zip(ps, el):
                if e[3] is not None:
                    last_tier[(cid, p["puuid"])] = e[3]
            for tm in (blue, red):
                for i in range(len(tm)):
                    for j in range(i + 1, len(tm)):
                        k = (cid,) + tuple(sorted((tm[i]["puuid"], tm[j]["puuid"])))
                        a = pairs.get(k, (0, 0)); pairs[k] = (a[0] + tm[i]["win"], a[1] + 1)
            for a, b in opp.items():
                x = lanevs.get((cid, a, b), (0, 0)); lanevs[(cid, a, b)] = (x[0] + by[a]["win"], x[1] + 1)
                pa, pb = by[a], by[b]
                if pa["champion"] and pb["champion"]:
                    k = (pa["role"], pa["champion"], pb["champion"])
                    x = champvs.get(k, (0, 0)); champvs[k] = (x[0] + pa["win"], x[1] + 1)
        self.y = np.array(y, dtype=float)
        self.n_state, self.n_role = len(sidx), len(ridx)
        ar = lambda v, dt=float: np.array(v, dtype=dt)
        self.qt, self.team, self.tier = ar(qt, np.int64), ar(team, int), ar(tier)
        self.q = {"all": ar(q_all, np.int64), "role": ar(q_role, np.int64), "champ": ar(q_ch, np.int64)}
        self.has_r, self.has_c = ar(has_r, bool), ar(has_c, bool)
        self.prior = ar(prior).reshape(len(qt), len(_STAT_COLS))
        self.duo, self.vs, self.cv = ar(duo).reshape(len(qt), 9, 2), ar(vs).reshape(-1, 2), ar(cv).reshape(-1, 2)
        self.hi = {k: getattr(self, k).bounds(np.maximum(v, 0), self.qt) for k, v in self.q.items()}

    def _elo(self, P):
        n = len(self.qt)
        elo, relo = [0.0] * n, [0.0] * n
        S, R, RG = [None] * self.n_state, [None] * self.n_role, [0] * self.n_role
        i = 0
        for el, res in self.elo_games:
            eb = er = rb = rr = 0.0
            nb = nr = 0
            for si, ri, tm, ts in el:
                s = S[si]
                if s is None:
                    s = S[si] = 1500.0 if ts is None else 1500.0 + P.elo_tier_scale * (ts - 20.0)
                r = s
                if ri >= 0:
                    r = R[ri]
                    if r is None:
                        r = R[ri] = s
                elo[i], relo[i] = s, r
                i += 1
                if tm == 1:
                    eb += s; rb += r; nb += 1
                elif tm == 2:
                    er += s; rr += r; nr += 1
            if not nb or not nr:
                raise ValueError("한쪽 팀이 비어 있는 경기")
            d = P.elo_k * (res - 1 / (1 + 10 ** ((er / nr - eb / nb) / 400)))
            rd = P.elo_k * (res - 1 / (1 + 10 ** ((rr / nr - rb / nb) / 400)))
            for si, ri, tm, ts in el:
                sg = 1 if tm == 1 else -1
                S[si] += sg * d
                if ri >= 0:
                    R[ri] += sg * rd * (1 + 2.0 / (1 + RG[ri]))
                    RG[ri] += 1
        return np.array(elo), np.array(relo)

    def matrix(self, P: FeatureParams):
        """→ (X, y)  build_dataset(db, P) 의 앞 두 값과 같음"""
        N, m, pr = len(self.qt), len(_STAT_COLS), P.prior_games
        F = {fn: np.full(N, np.nan) for fn in FEATURE_NAMES}
        F["elo"], F["role_elo"] = self._elo(P)
        if P.use_snapshot_tier:
            F["tier"] = self.tier
        rate = lambda a: (a[..., 0] + 0.5 * pr) / (a[..., 1] + pr) - 0.5
        d = rate(self.duo)
        F["duo"] = np.nansum(d, axis=1) / np.maximum(1, (~np.isnan(d)).sum(axis=1))
        F["lane_vs"], F["champ_vs"] = rate(self.vs), rate(self.cv)
        t_lo = self.qt - int(P.window_days) * DAY

        def seg(name, cum):
            s, q = getattr(self, name), np.maximum(self.q[name], 0)
            lo = np.minimum(s.bounds(q, np.maximum(t_lo, 0)), self.hi[name])
            none = self.q[name] < 0
            hi = np.where(none, 0, self.hi[name]); lo = np.where(none, 0, lo)
            return s.between(cum, np.where(none, 0, s.first[q]), lo, hi), lo, hi, s, q
        hl = P.half_life_days
        A, lo, hi, sa, qa = seg("all", self.all.cumsum(hl))
        nA = seg("all", self.cnt_all)[0]
        scale = lambda s, q: np.power(0.5, (self.qt - s.last_t[q]) / (hl * DAY))     # 묶음 마지막 기록 기준 → 경기 시각 기준
        shr = lambda S, k: (S[:, 1] * k + 0.5 * pr) / (S[:, 0] * k + pr)
        live = hi > lo                                        # 기간 안에 기록이 있는 사람
        cnt = (hi - lo).astype(float)
        F["wr"] = shr(A, scale(sa, qa))
        F["games"] = np.log1p(cnt)
        f0 = np.maximum(lo, hi - P.recent_n)
        fw = sa.between(self.cnt_all[:, 1:2], sa.first[qa], f0, hi)[:, 0]
        with np.errstate(divide="ignore", invalid="ignore"):
            F["form"] = fw / (hi - f0)
            B, rlo, rhi, sr, qr = seg("role", self.role.cumsum(hl))
            nB = seg("role", self.cnt_role)[0]
            rn = (rhi - rlo).astype(float)
            F["role_share"] = np.where(self.has_r, rn / cnt, np.nan)
            F["role_wr"] = np.where(self.has_r, shr(B, scale(sr, qr)), np.nan)
            use = self.has_r & (rn >= 5)                      # 라인 기록이 적으면 전체 기록
            U, nU = np.where(use[:, None], B, A), np.where(use[:, None], nB, nA)
            v = np.where(nU[:, 2 + m:] > 0.5, U[:, 2:2 + m] / U[:, 2 + m:], np.nan)
        n_use = np.where(use, rn, cnt)
        sh = (n_use / (n_use + P.stat_prior) if P.stat_prior > 0 else np.ones(N))[:, None]
        v = np.where(np.isnan(v), self.prior, sh * v + (1 - sh) * self.prior)
        for i, c in enumerate(_STAT_COLS):
            F[_STAT_FEAT[c]] = v[:, i]
        C, clo, chi, sc, qc = seg("champ", self.champ.cumsum(hl))
        F["champ_games"] = np.where(self.has_c, np.log1p((chi - clo).astype(float)), np.nan)
        F["champ_wr"] = np.where(self.has_c, shr(C, scale(sc, qc)), np.nan)
        F["games"] = np.where(live, F["games"], 0.0)
        keep = {"elo", "role_elo", "tier", "duo", "lane_vs", "champ_vs", "games"}
        Z = np.column_stack([F[fn] if fn in keep else np.where(live, F[fn], np.nan) for fn in FEATURE_NAMES])
        # 팀 평균(블루) − 팀 평균(레드)
        Z = Z.reshape(-1, 10, len(FEATURE_NAMES))
        tm = self.team.reshape(-1, 10, 1)
        ok = ~np.isnan(Z)

        def mean(side):
            k = ok & (tm == side)
            c = k.sum(axis=1)
            with np.errstate(divide="ignore", invalid="ignore"):
                return np.where(c > 0, np.where(k, Z, 0.0).sum(axis=1) / c, np.nan)
        return mean(100) - mean(200), self.y


def check(db, params=None, log=print):
    """원래 계산과 같은지 비교 → 가장 큰 상대 오차"""
    import time
    t = time.time(); fd = FastData(db); log(f"준비 {time.time() - t:.1f}초")
    worst = 0.0
    for P in params or [FeatureParams()]:
        t = time.time(); X0, y0 = build_dataset(db, P, log=lambda *_: None)[:2]; a = time.time() - t
        t = time.time(); X1, y1 = fd.matrix(P); b = time.time() - t
        same = X0.shape == X1.shape and np.array_equal(y0, y1) and np.array_equal(np.isnan(X0), np.isnan(X1))
        sd = np.nanstd(X0, axis=0); sd = np.where((sd == 0) | np.isnan(sd), 1, sd)
        e = float(np.nanmax(np.abs(X0 - X1) / sd)) if same else math.inf
        worst = max(worst, e)
        log(f"{len(y0)}경기 · 원래 {a:.1f}초 → {b:.2f}초 · 최대 차이 {e:.1e}" + ("" if same else " ❌ 모양이 달라요"))
    return worst


if __name__ == "__main__":
    import sys
    from .cli import load_cfg
    from .db import DB
    check(DB(load_cfg(sys.argv[1] if len(sys.argv) > 1 else "config.yaml")["db_path"]))
