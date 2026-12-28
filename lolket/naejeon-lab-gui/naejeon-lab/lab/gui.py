"""내전 분석 랩 — 응용프로그램 (Windows · tkinter)

한 창에서:
  커뮤니티 · 멤버  룽잉닷컴 커뮤니티 불러오기 → 학습 대상 고르기 → 최근 게임 필터 → 멤버 동기화 (members.txt 자동)
  실행            ▶ 전체 실행 = 멤버 동기화 → 수집 → 정리 → 사이클(학습 + Ollama 조언) → GitHub 업로드
  설정            Riot 키 · Ollama · GitHub · 수집 기간 · 바탕화면 바로가기
  결과            최근 학습 정확도 · 커뮤니티별 선수 수 · 결과 폴더 / 조회 페이지

작업은 뒤에서(스레드) 돌고 로그가 실시간으로 보여요. '중지'를 누르면 그 자리에서 멈추고, 다음에 다시 실행하면 이어서 해요.
"""
import json
import os
import queue
import re
import subprocess
import sys
import threading
import time
import traceback
import webbrowser
from pathlib import Path

import tkinter as tk
from tkinter import ttk, messagebox

ROOT = Path(sys.executable).resolve().parent if getattr(sys, "frozen", False) else Path(__file__).resolve().parent.parent

BG, PANEL, PANEL2, LINE = "#0E1117", "#161B24", "#1D2430", "#2A3342"
TXT, MUTED, ACC, GOLD, RED, OK = "#E9ECF1", "#8B95A7", "#2BD9C5", "#F0C661", "#FF6B7A", "#35E08A"
FONT = ("Malgun Gothic", 10)
FONT_B = ("Malgun Gothic", 10, "bold")
FONT_H = ("Malgun Gothic", 15, "bold")
FONT_MONO = ("Consolas", 9)


# ── .env 읽고 쓰기 (다른 줄 · 주석은 그대로) ─────────────────────────
def env_read(path=".env"):
    out = {}
    if os.path.exists(path):
        for line in open(path, encoding="utf-8-sig"):
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                out[k.strip()] = v.strip()
    return out


def env_write(updates, path=".env"):
    lines = open(path, encoding="utf-8-sig").read().splitlines() if os.path.exists(path) else []
    done = set()
    for i, line in enumerate(lines):
        s = line.strip()
        if s and not s.startswith("#") and "=" in s:
            k = s.split("=", 1)[0].strip()
            if k in updates:
                lines[i] = f"{k}={updates[k]}"
                done.add(k)
    for k, v in updates.items():
        if k not in done:
            lines.append(f"{k}={v}")
    Path(path).write_text("\n".join(lines) + "\n", encoding="utf-8")


class App:
    STEPS = ["멤버 동기화", "수집", "정리", "사이클", "업로드"]

    def __init__(self, root, config_path="config.yaml"):
        from .cli import load_cfg
        self.root = root
        self.config_path = config_path
        self.cfg = load_cfg(config_path)
        self.q = queue.Queue()
        self.worker = None
        self.stop = threading.Event()
        self.job_name = ""
        self.comms = []
        self.sel = set()
        self.counts = {}
        root.title("룽잉 내전 분석 랩")
        root.geometry("1180x760")
        root.minsize(980, 640)
        root.configure(bg=BG)
        self._style()
        self._build()
        self._load_comms_from_db()
        self._load_settings()
        self._refresh_result()
        root.after(120, self._pump)
        root.protocol("WM_DELETE_WINDOW", self._on_close)

    # ── 모양 ────────────────────────────────────────────────
    def _style(self):
        st = ttk.Style(self.root)
        st.theme_use("clam")
        st.configure(".", background=BG, foreground=TXT, font=FONT, fieldbackground=PANEL2, bordercolor=LINE,
                     lightcolor=LINE, darkcolor=LINE, troughcolor=PANEL2)
        st.configure("TFrame", background=BG)
        st.configure("Panel.TFrame", background=PANEL)
        st.configure("TLabel", background=BG, foreground=TXT)
        st.configure("Panel.TLabel", background=PANEL, foreground=TXT)
        st.configure("Muted.TLabel", background=BG, foreground=MUTED)
        st.configure("PMuted.TLabel", background=PANEL, foreground=MUTED)
        st.configure("H.TLabel", background=BG, foreground=TXT, font=FONT_H)
        st.configure("TNotebook", background=BG, borderwidth=0, tabmargins=(12, 8, 12, 0))
        st.configure("TNotebook.Tab", background=BG, foreground=MUTED, padding=(18, 9), font=FONT_B, borderwidth=0)
        st.map("TNotebook.Tab", background=[("selected", PANEL)], foreground=[("selected", TXT)])
        st.configure("TButton", background=PANEL2, foreground=TXT, padding=(14, 7), borderwidth=0, font=FONT_B)
        st.map("TButton", background=[("active", LINE), ("disabled", PANEL)], foreground=[("disabled", MUTED)])
        st.configure("Acc.TButton", background=ACC, foreground="#06221F")
        st.map("Acc.TButton", background=[("active", "#5BE6D5"), ("disabled", PANEL2)])
        st.configure("Stop.TButton", background="#3A1A20", foreground=RED)
        st.map("Stop.TButton", background=[("active", "#4A2028"), ("disabled", PANEL2)])
        st.configure("TCheckbutton", background=PANEL, foreground=TXT)
        st.map("TCheckbutton", background=[("active", PANEL)])
        st.configure("TEntry", fieldbackground=PANEL2, foreground=TXT, insertcolor=TXT, padding=6)
        st.configure("TSpinbox", fieldbackground=PANEL2, foreground=TXT, arrowcolor=TXT, padding=4)
        st.configure("Treeview", background=PANEL, fieldbackground=PANEL, foreground=TXT, rowheight=28, borderwidth=0)
        st.configure("Treeview.Heading", background=PANEL2, foreground=MUTED, font=FONT_B, borderwidth=0, padding=6)
        st.map("Treeview", background=[("selected", "#1F3B3A")], foreground=[("selected", TXT)])
        st.configure("Horizontal.TProgressbar", background=ACC, troughcolor=PANEL2, borderwidth=0, thickness=8)

    def _panel(self, parent, title=None, desc=None, wrap=1000):
        f = ttk.Frame(parent, style="Panel.TFrame", padding=14)
        if title:
            ttk.Label(f, text=title, style="Panel.TLabel", font=FONT_B).pack(anchor="w")
        if desc:
            ttk.Label(f, text=desc, style="PMuted.TLabel", wraplength=wrap, justify="left").pack(anchor="w", pady=(2, 8))
        return f

    def _build(self):
        top = ttk.Frame(self.root, padding=(18, 14, 18, 4))
        top.pack(fill="x")
        ttk.Label(top, text="룽잉 내전 분석 랩", style="H.TLabel").pack(side="left")
        self.status_lbl = ttk.Label(top, text="준비됨", style="Muted.TLabel")
        self.status_lbl.pack(side="right")
        self.nb = ttk.Notebook(self.root)
        self.nb.pack(fill="both", expand=True, padx=8, pady=(0, 8))
        self._tab_comm()
        self._tab_run()
        self._tab_settings()
        self._tab_result()

    # ── 탭 1: 커뮤니티 · 멤버 ────────────────────────────────
    def _tab_comm(self):
        t = ttk.Frame(self.nb, padding=12)
        self.nb.add(t, text="① 커뮤니티 · 멤버")
        f = self._panel(t, "최근 게임 필터",
                        "커뮤니티 전원이 아니라, 필터에 들어오는 멤버만 수집해서 학습해요. 필터에 안 들어온 멤버도 명단에는 남아서 '10명 전원 멤버' 내전 판정에는 그대로 쓰여요.")
        f.pack(side="bottom", fill="x", pady=(10, 0))
        self._filter_panel = f
        p = self._panel(t, "학습 대상 커뮤니티",
                        "룽잉닷컴에 등록된 커뮤니티 중 학습할 곳을 체크하세요 (줄을 누르면 체크/해제). deeplol 커뮤니티 번호가 있는 곳만 고를 수 있어요.")
        p.pack(fill="both", expand=True)
        bar = ttk.Frame(p, style="Panel.TFrame")
        bar.pack(fill="x", pady=(0, 8))
        ttk.Button(bar, text="룽잉닷컴에서 불러오기", command=self.on_fetch_comms).pack(side="left")
        ttk.Label(bar, text="  검색", style="PMuted.TLabel").pack(side="left")
        self.q_var = tk.StringVar()
        self.q_var.trace_add("write", lambda *_: self._draw_comms())
        ttk.Entry(bar, textvariable=self.q_var, width=24).pack(side="left", padx=6)
        self.sel_lbl = ttk.Label(bar, text="", style="PMuted.TLabel")
        self.sel_lbl.pack(side="right")
        cols = ("chk", "name", "dl", "roster", "active", "synced")
        self.tree = ttk.Treeview(p, columns=cols, show="headings", selectmode="none", height=8)
        for c, w, txt in (("chk", 54, "학습"), ("name", 300, "커뮤니티"), ("dl", 110, "deeplol 번호"), ("roster", 110, "멤버"),
                          ("active", 150, "수집 대상(필터 통과)"), ("synced", 160, "마지막 동기화")):
            self.tree.heading(c, text=txt)
            self.tree.column(c, width=w, anchor="w" if c == "name" else "center", stretch=c == "name")
        self.tree.tag_configure("off", foreground=MUTED)
        self.tree.tag_configure("on", foreground=ACC)
        self.tree.pack(fill="both", expand=True)
        self.tree.bind("<Button-1>", self._on_tree_click)

        row = ttk.Frame(self._filter_panel, style="Panel.TFrame")
        row.pack(fill="x")
        flt = self._filter()
        self.days_var = tk.IntVar(value=int(flt.get("recent_days") or 0))
        self.minc_var = tk.IntVar(value=int(flt.get("min_games") or 0))
        ttk.Label(row, text="최근", style="Panel.TLabel").pack(side="left")
        ttk.Spinbox(row, from_=0, to=3650, increment=15, textvariable=self.days_var, width=6).pack(side="left", padx=6)
        ttk.Label(row, text="일 안에 내전한 멤버 (0 = 기간 제한 없음)   ·   내전", style="Panel.TLabel").pack(side="left")
        ttk.Spinbox(row, from_=0, to=5000, increment=1, textvariable=self.minc_var, width=6).pack(side="left", padx=6)
        ttk.Label(row, text="판 이상", style="Panel.TLabel").pack(side="left")
        ttk.Button(row, text="멤버 동기화 (members.txt 만들기)", style="Acc.TButton", command=self.on_sync).pack(side="right")
        ttk.Button(row, text="필터 미리보기", command=self.on_preview).pack(side="right", padx=8)

    def _filter(self):
        from .pipeline import member_filter
        return member_filter(self.cfg)

    def _load_comms_from_db(self):
        from .db import DB
        from .community import list_communities
        try:
            self.comms = list_communities(DB(self.cfg["db_path"]))
        except Exception:
            self.comms = []
        self.sel = {c["cid"] for c in self.comms if c["selected"]}
        self._draw_comms()

    def _draw_comms(self):
        q = (self.q_var.get() if hasattr(self, "q_var") else "").strip().lower()
        self.tree.delete(*self.tree.get_children())
        for c in sorted(self.comms, key=lambda c: (c["cid"] not in self.sel, c["dl_server_id"] is None, c["name"])):
            if q and q not in c["name"].lower() and q not in c["cid"].lower():
                continue
            on = c["cid"] in self.sel
            pv = self.counts.get(c["cid"])
            roster = pv[0] if pv else (c.get("roster_count") or "")
            active = pv[1] if pv else (c.get("active_count") or "")
            if pv:
                active = f"{active} (미리보기)"
            synced = time.strftime("%m-%d %H:%M", time.localtime(c["synced_at"] / 1000)) if c.get("synced_at") else ""
            tag = "on" if on else ("off" if not c["dl_server_id"] else "")
            self.tree.insert("", "end", iid=c["cid"], tags=(tag,),
                             values=("☑" if on else ("—" if not c["dl_server_id"] else "☐"), c["name"],
                                     c["dl_server_id"] or "연결 없음", roster, active, synced))
        n = len(self.sel)
        self.sel_lbl.configure(text=f"학습 대상 {n}곳" if n else "아직 고른 커뮤니티가 없어요")

    def _on_tree_click(self, e):
        iid = self.tree.identify_row(e.y)
        if not iid:
            return
        c = next((x for x in self.comms if x["cid"] == iid), None)
        if not c or not c["dl_server_id"]:
            self._status("deeplol 커뮤니티 번호가 없는 곳은 멤버 명단을 받을 수 없어요")
            return
        if iid in self.sel:
            self.sel.discard(iid)
        else:
            self.sel.add(iid)
        self._save_selection()
        self._draw_comms()

    def _save_selection(self):
        from .db import DB
        from .community import set_selected
        set_selected(DB(self.cfg["db_path"]), self.sel)

    def _save_filter(self):
        from .pipeline import save_filter
        try:
            flt = {"recent_days": int(self.days_var.get()), "min_games": int(self.minc_var.get())}
        except (tk.TclError, ValueError):
            messagebox.showwarning("필터", "숫자를 입력해 주세요")
            return None
        save_filter(self.cfg, flt, self.config_path)
        return flt

    def on_fetch_comms(self):
        def job(log):
            from .pipeline import refresh_communities
            refresh_communities(self.cfg, log=log)
        self._run("커뮤니티 불러오기", job, after=lambda: (self._load_comms_from_db(), self.nb.select(0)))

    def on_preview(self):
        flt = self._save_filter()
        if flt is None:
            return
        comms = [c for c in self.comms if c["cid"] in self.sel and c["dl_server_id"]]
        if not comms:
            messagebox.showinfo("필터 미리보기", "학습 대상 커뮤니티를 먼저 체크해 주세요")
            return

        def job(log):
            from .community import preview
            from .deeplol import DeepLol
            res = preview(DeepLol(log=log), comms, flt, log=log)
            self.counts = {k: (v[0], v[1]) for k, v in res.items()}
            for c in comms:
                a, b, st = res.get(c["cid"], (0, 0, 0))
                log(f"  {c['name']}: 멤버 {a}명 → 필터 통과 {b}명" + (f" (deeplol 상태 {st})" if st != 200 else ""))
            log(f"필터 통과 합계 {sum(v[1] for v in res.values())}명 (여러 커뮤니티에 있는 사람은 한 번만 수집)")
        self._run("필터 미리보기", job, after=self._draw_comms)

    def on_sync(self):
        if self._save_filter() is None:
            return
        if not self.sel:
            messagebox.showinfo("멤버 동기화", "학습 대상 커뮤니티를 먼저 체크해 주세요")
            return

        def job(log):
            from .pipeline import sync
            sync(self.cfg, log=log)
        self.counts = {}
        self._run("멤버 동기화", job, after=self._load_comms_from_db)

    # ── 탭 2: 실행 ───────────────────────────────────────────
    def _tab_run(self):
        from .pipeline import run_options
        t = ttk.Frame(self.nb, padding=12)
        self.nb.add(t, text="② 실행")
        o = run_options(self.cfg)
        p = self._panel(t, "한 번에 실행", "멤버 동기화 → 내전 수집 → 정리 → 사이클(학습 + Ollama 조언) → GitHub 업로드를 순서대로 해요. "
                                         "처음 수집은 몇 시간 걸릴 수 있고, 중지하거나 창을 닫아도 다음에 이어서 해요.")
        p.pack(fill="x")
        row = ttk.Frame(p, style="Panel.TFrame")
        row.pack(fill="x", pady=(0, 6))
        self.opt = {k: tk.BooleanVar(value=bool(o[k])) for k in ("sync", "collect", "llm", "publish")}
        for k, txt in (("sync", "멤버 동기화"), ("collect", "수집"), ("llm", "LLM 조언 (Ollama)"), ("publish", "GitHub 업로드")):
            ttk.Checkbutton(row, text=txt, variable=self.opt[k]).pack(side="left", padx=(0, 14))
        ttk.Label(row, text="사이클", style="Panel.TLabel").pack(side="left", padx=(10, 4))
        self.loops_var = tk.IntVar(value=int(o["loops"]))
        ttk.Spinbox(row, from_=1, to=10, textvariable=self.loops_var, width=4).pack(side="left")
        ttk.Label(row, text="회 · 최적화", style="Panel.TLabel").pack(side="left", padx=(6, 4))
        self.trials_var = tk.IntVar(value=int(o["trials"]))
        ttk.Spinbox(row, from_=10, to=500, increment=10, textvariable=self.trials_var, width=5).pack(side="left")
        ttk.Label(row, text="번", style="Panel.TLabel").pack(side="left", padx=(4, 0))

        row2 = ttk.Frame(p, style="Panel.TFrame")
        row2.pack(fill="x", pady=(6, 0))
        self.btn_all = ttk.Button(row2, text="▶  전체 실행", style="Acc.TButton", command=self.on_all)
        self.btn_all.pack(side="left")
        self.btn_stop = ttk.Button(row2, text="■  중지", style="Stop.TButton", command=self.on_stop, state="disabled")
        self.btn_stop.pack(side="left", padx=8)
        for txt, fn in (("수집만", self.on_collect), ("사이클만", self.on_cycle), ("업로드만", self.on_publish), ("수집 현황", self.on_status)):
            ttk.Button(row2, text=txt, command=fn).pack(side="right", padx=(6, 0))

        sp = ttk.Frame(t, style="Panel.TFrame", padding=(14, 10))
        sp.pack(fill="x", pady=(10, 0))
        self.step_lbls = []
        for i, s in enumerate(self.STEPS):
            l = tk.Label(sp, text=f" {i + 1}  {s} ", bg=PANEL2, fg=MUTED, font=FONT_B, padx=10, pady=5)
            l.pack(side="left", padx=(0, 6))
            self.step_lbls.append(l)
        self.prog = ttk.Progressbar(sp, mode="determinate", maximum=100, length=220)
        self.prog.pack(side="right")
        self.prog_lbl = ttk.Label(sp, text="", style="PMuted.TLabel")
        self.prog_lbl.pack(side="right", padx=8)

        lf = ttk.Frame(t, style="Panel.TFrame", padding=2)
        lf.pack(fill="both", expand=True, pady=(10, 0))
        self.logbox = tk.Text(lf, bg="#0A0D13", fg="#C9D1DD", insertbackground=TXT, font=FONT_MONO, relief="flat",
                              wrap="word", padx=10, pady=8, state="disabled", highlightthickness=0, borderwidth=0)
        sb = ttk.Scrollbar(lf, command=self.logbox.yview)
        self.logbox.configure(yscrollcommand=sb.set)
        sb.pack(side="right", fill="y")
        self.logbox.pack(fill="both", expand=True)
        self.logbox.tag_configure("step", foreground=ACC, font=("Consolas", 10, "bold"))
        self.logbox.tag_configure("warn", foreground=GOLD)
        self.logbox.tag_configure("err", foreground=RED)
        self.logbox.tag_configure("ok", foreground=OK)

    def _opts(self):
        from .pipeline import save_cfg
        try:
            o = {k: bool(v.get()) for k, v in self.opt.items()}
            o["loops"] = max(1, int(self.loops_var.get()))
            o["trials"] = max(10, int(self.trials_var.get()))
        except (tk.TclError, ValueError):
            messagebox.showwarning("실행", "사이클 · 최적화 횟수에 숫자를 입력해 주세요")
            return None
        self.cfg["run"] = o
        save_cfg(self.cfg, self.config_path)
        return o

    def on_all(self):
        o = self._opts()
        if o is None:
            return
        if o["sync"] and not self.sel:
            if not messagebox.askyesno("전체 실행", "학습 대상 커뮤니티를 고르지 않았어요.\n멤버 동기화 없이 지금 명단으로 진행할까요?"):
                self.nb.select(0)
                return
        if o["sync"] and self._save_filter() is None:
            return

        def job(log):
            from .pipeline import run_all
            return run_all(self.cfg, o, log=log)
        self._run("전체 실행", job, after=self._after_run)

    def on_collect(self):
        def job(log):
            from .collect import Collector
            Collector(self.cfg, log=log).run()
        self._run("수집", job, step=1)

    def on_cycle(self):
        o = self._opts()
        if o is None:
            return

        def job(log):
            from .pipeline import run_all
            return run_all(self.cfg, dict(o, sync=False, collect=False, publish=False), log=log)
        self._run("사이클", job, after=self._after_run)

    def on_publish(self):
        def job(log):
            from .publish import publish
            return publish(self.cfg, log=log)
        self._run("업로드", job, step=4)

    def on_status(self):
        def job(log):
            from .collect import Collector
            Collector(self.cfg, log=log).status()
        self._run("수집 현황", job)

    def on_stop(self):
        if self.worker and self.worker.is_alive():
            self.stop.set()
            self._status("중지하는 중… (지금 하던 요청이 끝나면 멈춰요)")
            self.btn_stop.configure(state="disabled")

    def _after_run(self):
        self._load_comms_from_db()
        self._refresh_result()

    # ── 탭 3: 설정 ───────────────────────────────────────────
    def _tab_settings(self):
        t = ttk.Frame(self.nb, padding=12)
        self.nb.add(t, text="③ 설정")
        self.sv = {}

        def field(parent, key, label, width=34, show=None, hint=None):
            r = ttk.Frame(parent, style="Panel.TFrame")
            r.pack(fill="x", pady=3)
            ttk.Label(r, text=label, style="Panel.TLabel", width=13).pack(side="left")
            v = tk.StringVar()
            e = ttk.Entry(r, textvariable=v, width=width, show=show or "")
            e.pack(side="left")
            if show:
                def toggle(e=e):
                    e.configure(show="" if e.cget("show") else show)
                ttk.Button(r, text="보기", command=toggle).pack(side="left", padx=6)
            if hint:
                h = ttk.Frame(parent, style="Panel.TFrame")
                h.pack(fill="x")
                ttk.Label(h, text=" " * 26 + hint, style="PMuted.TLabel").pack(side="left")
            self.sv[key] = v
            return v

        cols = ttk.Frame(t)
        cols.pack(fill="both", expand=True)
        left, right = ttk.Frame(cols), ttk.Frame(cols)
        left.pack(side="left", fill="both", expand=True, padx=(0, 6))
        right.pack(side="left", fill="both", expand=True, padx=(6, 0))
        a = self._panel(left, "Riot API", "개발 키는 24시간마다 만료돼요. 수집 중에 만료되면 여기서 새 키로 바꿔 저장하면 자동으로 이어가요.", wrap=520)
        a.pack(fill="x")
        field(a, "RIOT_API_KEY", "Riot API 키", width=28, show="•")
        field(a, "days", "수집 기간 (일)", width=8, hint="0 = 가능한 모든 기록 · 365 = 1년")

        b = self._panel(left, "LLM 조언 (Ollama · 무료 · 내 PC)", "사이클마다 학습 결과를 보고 다음 시도를 제안해요. Ollama 가 꺼져 있으면 조언만 건너뛰어요.", wrap=520)
        b.pack(fill="x", pady=(10, 0))
        field(b, "OLLAMA_HOST", "Ollama 주소")
        field(b, "OLLAMA_MODEL", "모델", width=24, hint="예: qwen2.5:7b (RAM 16GB) · qwen2.5:3b (8GB)")
        rb = ttk.Frame(b, style="Panel.TFrame")
        rb.pack(fill="x", pady=(6, 0))
        ttk.Button(rb, text="연결 확인", command=self.on_ollama_check).pack(side="left")
        ttk.Button(rb, text="모델 받기", command=self.on_ollama_pull).pack(side="left", padx=6)
        ttk.Button(rb, text="Ollama 내려받기", command=lambda: webbrowser.open("https://ollama.com/download")).pack(side="left")

        c = self._panel(right, "GitHub 업로드 (룽잉닷컴이 읽는 곳)", "둘 중 하나: ① clone 해 둔 저장소 폴더 (git 필요) ② 저장소 이름 + 토큰 (git 없어도 됨)", wrap=470)
        c.pack(fill="x")
        field(c, "repo_dir", "저장소 폴더", hint="예: C:/dev/lolket (비우면 ② 방식)")
        field(c, "repo", "저장소 이름", width=30, hint="owner/name")
        field(c, "branch", "브랜치", width=12)
        field(c, "path", "올릴 경로", width=12, hint="룽잉닷컴은 model 폴더를 읽어요")
        field(c, "GITHUB_TOKEN", "GitHub 토큰", width=28, show="•")

        d = ttk.Frame(right)
        d.pack(fill="x", pady=(12, 0))
        ttk.Button(d, text="설정 저장", style="Acc.TButton", command=self.on_save_settings).pack(side="left")
        ttk.Button(d, text="바탕화면 바로가기 만들기", command=self.on_shortcut).pack(side="left", padx=8)
        ttk.Button(d, text="프로그램 폴더 열기", command=lambda: self._open(ROOT)).pack(side="left")

    def _load_settings(self):
        env = env_read()
        gh = self.cfg.get("github", {}) or {}
        vals = {"RIOT_API_KEY": env.get("RIOT_API_KEY", ""), "OLLAMA_HOST": env.get("OLLAMA_HOST", "http://127.0.0.1:11434"),
                "OLLAMA_MODEL": env.get("OLLAMA_MODEL", "qwen2.5:7b"), "GITHUB_TOKEN": env.get("GITHUB_TOKEN", ""),
                "days": str((self.cfg.get("collect") or {}).get("days", 365)), "repo_dir": gh.get("repo_dir", "") or "",
                "repo": gh.get("repo", "") or "", "branch": gh.get("branch", "main") or "main", "path": gh.get("path", "model") or "model"}
        for k, v in vals.items():
            self.sv[k].set(v)

    def on_save_settings(self):
        from .pipeline import save_cfg
        g = lambda k: self.sv[k].get().strip()
        try:
            days = int(g("days") or 0)
        except ValueError:
            messagebox.showwarning("설정", "수집 기간은 숫자로 입력해 주세요")
            return
        env_write({"RIOT_API_KEY": g("RIOT_API_KEY"), "OLLAMA_HOST": g("OLLAMA_HOST"), "OLLAMA_MODEL": g("OLLAMA_MODEL"),
                   "GITHUB_TOKEN": g("GITHUB_TOKEN")})
        self.cfg.setdefault("collect", {})["days"] = days
        self.cfg["github"] = {"repo_dir": g("repo_dir"), "repo": g("repo"), "branch": g("branch") or "main", "path": g("path") or "model"}
        save_cfg(self.cfg, self.config_path)
        self._status("설정을 저장했어요")

    def on_ollama_check(self):
        host = self.sv["OLLAMA_HOST"].get().strip().rstrip("/") or "http://127.0.0.1:11434"
        model = self.sv["OLLAMA_MODEL"].get().strip()

        def job(log):
            import requests
            try:
                tags = requests.get(host + "/api/tags", timeout=5).json()
            except Exception:
                log(f"⚠️ Ollama 에 연결할 수 없어요 ({host}). Ollama 를 설치하고 실행해 주세요.")
                return
            names = [m.get("name", "") for m in tags.get("models", [])]
            log("Ollama 연결됨 · 받은 모델: " + (", ".join(names) or "없음"))
            if model and not any(n == model or n.split(":")[0] == model for n in names):
                log(f"⚠️ 모델 '{model}' 이 없어요. '모델 받기'를 누르거나 명령 프롬프트에서 ollama pull {model}")
            else:
                log(f"✅ '{model}' 준비됨")
        self._run("Ollama 확인", job)

    def on_ollama_pull(self):
        host = self.sv["OLLAMA_HOST"].get().strip().rstrip("/") or "http://127.0.0.1:11434"
        model = self.sv["OLLAMA_MODEL"].get().strip()
        if not model:
            return

        def job(log):
            import requests
            log(f"모델 받는 중: {model} (몇 GB라 시간이 걸려요)")
            last = -1
            with requests.post(host + "/api/pull", json={"name": model, "stream": True}, stream=True, timeout=3600) as r:
                for line in r.iter_lines():
                    if not line:
                        continue
                    j = json.loads(line)
                    if j.get("total") and j.get("completed"):
                        pct = int(j["completed"] * 100 / j["total"])
                        if pct != last and pct % 5 == 0:
                            last = pct
                            log(f"  {j.get('status', '')} {pct}%")
                    elif j.get("status"):
                        log("  " + j["status"])
            log(f"✅ {model} 받기 완료")
        self._run("모델 받기", job)

    def on_shortcut(self):
        if os.name != "nt":
            messagebox.showinfo("바로가기", "Windows 에서만 만들 수 있어요")
            return
        target = ROOT / "내전랩.bat"
        ps = ("$s=(New-Object -COM WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop')+'\\룽잉 내전 분석 랩.lnk');"
              f"$s.TargetPath='{target}';$s.WorkingDirectory='{ROOT}';$s.WindowStyle=7;$s.Save()")
        r = subprocess.run(["powershell", "-NoProfile", "-Command", ps], capture_output=True, text=True)
        self._status("바탕화면에 바로가기를 만들었어요" if r.returncode == 0 else "바로가기를 만들지 못했어요")

    # ── 탭 4: 결과 ───────────────────────────────────────────
    def _tab_result(self):
        t = ttk.Frame(self.nb, padding=12)
        self.nb.add(t, text="④ 결과")
        p = self._panel(t, "최근 학습 결과", "공용 수식은 모든 커뮤니티 내전으로 학습하고, 선수 점수 · 팀원 궁합 · 맞라인 상대전적 · Elo 는 커뮤니티별로 따로 계산해요.")
        p.pack(fill="both", expand=True)
        self.res_txt = tk.Text(p, bg=PANEL, fg=TXT, font=FONT, relief="flat", height=22, wrap="word", padx=4, state="disabled",
                               highlightthickness=0, borderwidth=0)
        self.res_txt.pack(fill="both", expand=True)
        self.res_txt.tag_configure("h", font=FONT_B, foreground=ACC)
        self.res_txt.tag_configure("m", foreground=MUTED)
        b = ttk.Frame(t)
        b.pack(fill="x", pady=(10, 0))
        ttk.Button(b, text="새로고침", command=self._refresh_result).pack(side="left")
        ttk.Button(b, text="결과 폴더 열기", command=lambda: self._open(Path(self.cfg.get("output_dir", "output")) / "model")).pack(side="left", padx=8)
        ttk.Button(b, text="조회 페이지 열기", command=self.on_serve).pack(side="left")

    def _refresh_result(self):
        p = Path(self.cfg.get("output_dir", "output")) / "model" / "latest.json"
        t = self.res_txt
        t.configure(state="normal")
        t.delete("1.0", "end")
        if not p.exists():
            t.insert("end", "아직 학습 결과가 없어요. ② 실행 탭에서 전체 실행을 눌러 주세요.", "m")
        else:
            m = json.loads(p.read_text(encoding="utf-8"))
            mt = m.get("metrics") or {}
            pct = lambda x: f"{x['acc'] * 100:.1f}% ({x['n']}경기)" if x else "-"
            t.insert("end", f"버전 {m.get('version')} · 내전 {m.get('games')}경기\n", "h")
            t.insert("end", f"  AI 정답률 (시간순 검증)   {pct(mt.get('cv_linear'))}\n")
            t.insert("end", f"  티어만 쓴 기준선          {pct(mt.get('cv_score'))}\n")
            t.insert("end", f"  최종 확인 (최근 20%)       {pct(mt.get('holdout_linear'))}\n")
            s = mt.get("series_linear") or {}
            if s.get("total"):
                t.insert("end", f"  시리즈 승자 정답률        {s['rate'] * 100:.1f}% ({s['correct']}/{s['total']})\n")
            t.insert("end", "\n공용 데이터\n", "h")
            t.insert("end", f"  수식 변수 {len((m.get('formula') or {}).get('features', []))}개 · 챔피언 상성/라인 지표: {m.get('champions_file', '-')}\n")
            t.insert("end", "\n커뮤니티별 데이터\n", "h")
            for c in m.get("communities") or []:
                t.insert("end", f"  {c['name']}  ·  내전 {c['games']}경기  ·  선수 {c['players']}명   ")
                t.insert("end", f"{c['file']}\n", "m")
            t.insert("end", "\n가중치 (큰 순)\n", "h")
            for f in sorted((m.get("formula") or {}).get("features", []), key=lambda f: -abs(f["weight"]))[:14]:
                t.insert("end", f"  {f['name']:<14} {f['weight']:+.3f}\n")
        t.configure(state="disabled")

    def on_serve(self):
        exe = sys.executable.replace("pythonw.exe", "python.exe")
        try:
            subprocess.Popen([exe, "-m", "lab", "--config", self.config_path, "serve"], cwd=str(ROOT),
                             creationflags=getattr(subprocess, "CREATE_NEW_CONSOLE", 0))
            self.root.after(2500, lambda: webbrowser.open("http://127.0.0.1:8787"))
        except Exception as e:
            messagebox.showerror("조회 페이지", str(e))

    # ── 작업 실행 · 로그 ──────────────────────────────────────
    def _run(self, name, fn, after=None, step=None):
        from .pipeline import Stop
        if self.worker and self.worker.is_alive():
            messagebox.showinfo("작업 중", f"'{self.job_name}' 작업이 진행 중이에요. 끝나거나 중지한 뒤 다시 눌러 주세요.")
            return
        self.stop.clear()
        self.job_name = name
        self._ran = {step} if step is not None else set()
        self._busy(True)
        self._steps(step)
        self.prog.configure(value=0)
        self.prog_lbl.configure(text="")
        if name not in ("커뮤니티 불러오기", "필터 미리보기", "멤버 동기화"):
            self.nb.select(1)
        self._log(f"── {name} 시작 ({time.strftime('%H:%M:%S')}) ──", "step")

        def log(*a):
            if self.stop.is_set():
                raise Stop()
            self.q.put(("log", " ".join(str(x) for x in a)))

        def wrap():
            os.chdir(ROOT)
            res = "ok"
            try:
                if fn(log) is False:   # 업로드 실패 등 — "끝"으로 보이지 않게
                    res = "fail"
            except Stop:
                res = "stop"
            except KeyboardInterrupt:
                res = "stop"
            except Exception as e:
                res = "err"
                self.q.put(("log", "❌ 오류: " + str(e)))
                self.q.put(("log", traceback.format_exc()))
            self.q.put(("done", (name, res, after)))
        self.worker = threading.Thread(target=wrap, daemon=True)
        self.worker.start()

    def _pump(self):
        try:
            while True:
                kind, v = self.q.get_nowait()
                if kind == "log":
                    self._on_log(v)
                elif kind == "done":
                    name, res, after = v
                    self._busy(False)
                    msg = {"ok": f"✅ {name} 끝", "stop": f"■ {name} 중지됨 — 다시 실행하면 이어서 해요", "err": f"❌ {name} 중 오류",
                           "fail": f"❌ {name} 실패 — 위의 이유를 확인해 주세요"}[res]
                    self._log(msg, {"ok": "ok", "stop": "warn", "err": "err", "fail": "err"}[res])
                    self._status(msg)
                    if res == "ok":
                        self.prog.configure(value=100)
                    if after:
                        try:
                            after()
                        except Exception:
                            pass
        except queue.Empty:
            pass
        self.root.after(120, self._pump)

    def _on_log(self, line):
        if line.startswith("@@STEP"):
            m = re.match(r"@@STEP (\d+)/(\d+) (.*)", line)
            if m:
                name = m.group(3)
                idx = next((i for i, s in enumerate(self.STEPS) if s in name or name.startswith(s[:2])), None)
                if "사이클" in name:
                    idx = 3
                elif "업로드" in name:
                    idx = 4
                elif "정리" in name:
                    idx = 2
                elif "수집" in name:
                    idx = 1
                elif "동기화" in name:
                    idx = 0
                if idx is not None:
                    self._ran.add(idx)
                self._steps(idx)
                self.prog.configure(value=0)
                self.prog_lbl.configure(text=f"{m.group(1)}/{m.group(2)} 단계")
            return
        if line.startswith("@@TICK"):
            m = re.search(r"(\d+)/(\d+)", line)
            if m:
                self.prog.configure(value=int(m.group(1)) * 100 / max(1, int(m.group(2))))
                self.prog_lbl.configure(text=line[7:])
            return
        if line.startswith("@@"):
            return
        m = re.search(r"(\d+(?:\.\d+)?)%", line)
        if m and ("목록" in line or "상세" in line or "계정" in line or "모델" in line):
            try:
                self.prog.configure(value=float(m.group(1)))
            except Exception:
                pass
        mm = re.search(r"남은 약 ([^)·]+)", line)
        if mm:
            self.prog_lbl.configure(text="남은 약 " + mm.group(1).strip())
        tag = "err" if line.startswith("❌") else "warn" if line.startswith("⚠") else "step" if line.startswith(("━━", "===")) else "ok" if line.startswith("✅") else None
        self._log(line, tag)
        if line.strip() and not line.startswith(" "):
            self._status(line.strip()[:80])

    def _log(self, line, tag=None):
        b = self.logbox
        b.configure(state="normal")
        b.insert("end", line + "\n", (tag,) if tag else ())
        n = int(b.index("end-1c").split(".")[0])
        if n > 6000:
            b.delete("1.0", f"{n - 5000}.0")
        b.see("end")
        b.configure(state="disabled")

    def _steps(self, idx):
        ran = getattr(self, "_ran", set())
        for i, l in enumerate(self.step_lbls):
            if idx is None:
                l.configure(bg=PANEL2, fg=MUTED)
            elif i < idx and i in ran:
                l.configure(bg="#173A2B", fg=OK)
            elif i == idx:
                l.configure(bg=ACC, fg="#06221F")
            else:
                l.configure(bg=PANEL2, fg=MUTED)

    def _busy(self, on):
        self.btn_all.configure(state="disabled" if on else "normal")
        self.btn_stop.configure(state="normal" if on else "disabled")
        self.root.configure(cursor="watch" if on else "")

    def _status(self, msg):
        self.status_lbl.configure(text=msg)

    def _open(self, path):
        path = Path(path)
        path.mkdir(parents=True, exist_ok=True)
        if os.name == "nt":
            os.startfile(str(path))
        else:
            subprocess.Popen(["xdg-open", str(path)])

    def _on_close(self):
        if self.worker and self.worker.is_alive():
            if not messagebox.askyesno("닫기", f"'{self.job_name}' 작업 중이에요. 닫으면 멈추고, 다음에 다시 실행하면 이어서 해요.\n닫을까요?"):
                return
            self.stop.set()
        self.root.destroy()


def main(config_path="config.yaml"):
    os.chdir(ROOT)
    for src, dst in (("config.example.yaml", "config.yaml"), (".env.example", ".env")):
        if not os.path.exists(dst) and os.path.exists(src):
            Path(dst).write_text(Path(src).read_text(encoding="utf-8"), encoding="utf-8")
    if os.name == "nt":
        try:   # 고해상도 화면에서 글자가 흐리지 않게
            import ctypes
            ctypes.windll.shcore.SetProcessDpiAwareness(1)
        except Exception:
            pass
    root = tk.Tk()
    App(root, config_path)
    root.mainloop()


if __name__ == "__main__":
    main()
