# 내전 분석 랩 (Windows)

커뮤니티 멤버들끼리 한 **내전 기록만** Riot API(토너먼트 코드 경기) + deeplol 에서 바닥까지 긁어서(솔로랭크 기록은 사용 안 함)
내전 승률 예측 수식과 선수 분석값을 학습하고,
로컬 페이지로 조회하고, 결과 JSON을 GitHub에 올리는 프로그램입니다. 구조는 `docs/ARCHITECTURE.md`.

## ★ 응용프로그램으로 한 번에 실행 (권장)
`내전랩.bat` 더블클릭 → 처음 한 번은 자동으로 설치(setup) 후 창이 열립니다. (설정 탭의 "바탕화면 바로가기"로 아이콘을 만들 수 있어요)

| 탭 | 하는 일 |
|---|---|
| ① 커뮤니티·멤버 | **룽잉닷컴 커뮤니티 불러오기** → 학습할 커뮤니티 클릭해서 ✔ → **최근 게임 필터**(최근 N일 안에 내전 · 내전 M판 이상) → 필터 미리보기 → 멤버 동기화 (members.txt 자동 작성) |
| ② 실행 | **전체 실행** = 멤버 동기화 → 수집 → 정리 → 사이클(학습 × N + Ollama 조언) → GitHub 업로드. 단계 표시 · 진행 막대 · 로그 · 중지(다음에 이어서). 수집만 / 사이클만 / 업로드만 / 수집 현황 버튼도 있어요 |
| ③ 설정 | Riot 키, Ollama 주소·모델(접속 확인 · 모델 받기), GitHub 업로드, 수집 기간 |
| ④ 결과 | 마지막 학습 요약 · 결과 폴더 · 조회 페이지 |

**필터의 의미**: 필터를 통과한 멤버만 *수집 대상*(경기 목록을 뒤짐)이에요. 필터를 못 통과한 멤버도 명단에는 남아서
"10명 전원이 커뮤니티 멤버인 경기" 판정에는 그대로 쓰여요 (필터 때문에 내전이 내전이 아닌 걸로 바뀌지 않게).

### 공용 학습 데이터 vs 커뮤니티별 학습 데이터
| 공용 (모든 커뮤니티 경기로 함께 학습) | 커뮤니티별 (그 커뮤니티 경기로만 계산) |
|---|---|
| 승률 예측 수식(가중치) · 라인별 평균 지표 · **챔피언 상성**(`champions.json`) | 선수 레이팅(Elo) · 선수 최근 폼·라인 지표 · **멤버 간 상성**(듀오 · 맞라인) · `communities/<커뮤니티ID>/players.json` |

경기마다 "그 커뮤니티 명단에 있는 사람이 가장 많은 곳(8명 이상)"으로 커뮤니티를 정해요. 같은 사람이 두 커뮤니티에 있으면
레이팅·상성도 커뮤니티마다 따로 쌓여요.

GitHub(`model/`)에 올라가는 파일:
```
model/latest.json                       공용 수식 + 커뮤니티 목록(communities) + champions_file
model/champions.json                    공용 챔피언 지표 · 챔피언 상성 · 라인별 지표
model/communities/<커뮤니티ID>/players.json   커뮤니티별 선수 · 멤버 간 상성
model/players.json                      예전 페이지 호환용 (전체 합본)
```
룽잉닷컴은 지금 보고 있는 커뮤니티의 `communities/<ID>/players.json` 을 쓰고, 없으면 `players.json` 으로 돌아가요.

명령어로도 똑같이: `python -m lab communities` · `python -m lab select 커뮤니티ID ...` ·
`python -m lab sync --recent-days 90 --min-games 5` · `python -m lab all --loops 2 --trials 80`

아래는 예전 방식(배치 파일 하나씩) 설명이에요.

## 0. 준비물
- Python 3.11 이상 (설치할 때 **Add python.exe to PATH** 체크)
- (선택) Ollama — 무료 로컬 LLM 조언용 (아래 "LLM 조언 설정")
- (선택) git — GitHub 업로드용

## 1. 설치 (한 번)
폴더에서 `setup.bat` 더블클릭
→ 가상환경(.venv) 생성, 패키지 설치, `config.yaml` / `.env` / `members.txt` 생성

## 2. 키 없이 화면 먼저 보기 (선택)
`demo.bat` → 가짜 데이터로 학습 후 `serve_demo.bat` → 브라우저에서 http://127.0.0.1:8787

## 3. 설정
- `.env` 의 `RIOT_API_KEY=` 에 Riot 개발 키 입력 (https://developer.riotgames.com).
  - 개발 키는 24시간마다 만료됩니다. 수집 중에 만료되면 창은 그대로 두고 `.env` 의 키만 새 키로 바꿔 저장하면 자동으로 이어갑니다.
  - 키가 없으면 새 경기를 수집하지 않습니다.
  - 예전 버전을 쓰던 폴더는 `.env` 에 `RIOT_API_KEY=` 줄이 없으니 직접 한 줄 추가하세요.
- `members.txt` : `members.bat` 실행 → deeplol 롤하냥 멤버를 **puuid**로 자동 작성 (닉네임이 바뀌어도 안전).
  내전 N판 이상만 넣으려면 실행할 때 숫자 입력 (예: 20). 직접 쓸 때는 한 줄에 `puuid` 또는 `닉네임#태그`
- `config.yaml` : `collect.days` (0 = 가능한 전부, 365 = 1년)

**내전 판정**: 10명 전원이 members.txt 에 있는 경기만 커뮤니티 내전으로 수집·학습합니다.
멤버는 지금과 같은 members.txt (deeplol puuid) 를 그대로 씁니다. Riot puuid 는 닉네임#태그로 자동 연결하고,
닉네임으로 못 찾은 사람은 경기 상세에서 같은 경기의 deeplol 기록과 챔피언으로 짝지어 자동 연결합니다.

**deeplol 요청 (기본: 멤버 명단만)**: `collect.deeplol_mode: roster` 가 기본이라 deeplol 에는 커뮤니티당 1회(멤버 명단)만 요청합니다.
경기 목록·상세는 전부 Riot API 로 받고, deeplol 에서만 오는 경기 당시 티어·AI 점수는 수식에서 뺍니다.
예전처럼 deeplol 경기 기록까지 받으려면 `full` 로 바꾸세요 (요청이 수천~수만 회라 403 으로 차단될 수 있음).
403 을 받으면 그 실행에서는 deeplol 요청을 멈추고 저장된 명단으로 이어갑니다.

**내전 티어 (`lab/tiers.py`)**: 업로드할 때마다 라인별 AI 점수를 커뮤니티 최고티어 분포에 맞춰 티어로 바꿔 `model/communities/<ID>/tiers.json` 으로 같이 올립니다.
판수 0 라인은 언랭, 가장 많이 한 라인이 대표 내전 티어이고, 판수가 적으면 본인 최고티어 쪽으로 당깁니다. 학습을 다시 하지 않고 '업로드만' 눌러도 새로 계산됩니다.

**Riot API 를 쓰면 좋아지는 점 (아래 표의 deeplol 은 full 기준)**
| | deeplol 만 | Riot API + deeplol |
|---|---|---|
| 멤버별 경기 목록 | 최근 약 150판까지만 | Riot 이 보관하는 기간 전부 (type=tourney) |
| 경기 상세 | deeplol 가공값 | Riot 원본 + challenges(솔로킬·킬관여·시야점수·포탑 방패 등 100여 개) |
| 라인전 | AI 점수 | 10·15분 맞라인 골드·CS·경험치 차이 (타임라인) |
| 경기 당시 티어·AI 점수 | ○ | ○ (deeplol 상세에서 합침) |

v2(deeplol 전용)로 모은 데이터는 그대로 두고 칸만 추가합니다. 다음 collect 때 기존 내전에도 Riot 상세·타임라인이 채워집니다.
더 예전 버전(솔랭 수집)의 데이터는 `data/lab.old-날짜.sqlite` 로 자동 보관하고 새로 시작합니다.

**걸리는 시간 (개발 키 기준, 2분에 100회)**: 멤버 1,371명 계정 연결 약 30분 · 목록 약 1시간 · 내전 상세+타임라인 약 4~6시간 (후보 경기 수에 따라).
처음 한 번만 오래 걸리고, 이후 실행은 새 경기만 받습니다. 개인 키(Personal API Key)를 받으면 더 빠릅니다.

## 4. 실행 순서
| 순서 | 파일 | 하는 일 |
|---|---|---|
| ⓪ | `members.bat` | deeplol 커뮤니티 멤버 → members.txt (puuid) |
| ① | `doctor.bat` | deeplol·Riot 접속, **Riot 목록에 내전이 나오는지(type=tourney / queue=3130)**, 상세·타임라인, 커뮤니티 내전 판정 점검 |
| ② | `collect.bat` | 등록 → 닉네임 갱신 → Riot 계정 연결 → Riot 목록 → deeplol 목록(보조) → 10명 전원 멤버인 경기 상세(Riot 상세·타임라인 + deeplol). 진행 막대·남은 시간·창 제목에 % (창 닫아도 다시 켜면 이어서) |
|  | `status.bat` | 지금까지 수집 현황 (수집 중에도 따로 열어서 확인 가능) |
| ③ | `cycle.bat` | 정리 → 학습(최적화) → LLM 조언 → 재학습 → 내보내기 |
| ④ | `serve.bat` | 조회 페이지 열기 |
| ⑤ | `publish.bat` | GitHub 업로드 |

명령어로 직접:
```
.venv\Scripts\activate
python -m lab doctor 닉네임#태그
python -m lab seed
python -m lab collect
python -m lab cycle --trials 80 --loops 2
python -m lab serve
python -m lab publish
```

## 5. GitHub 업로드 설정 (config.yaml → github)
- 방법 1 (git): 저장소를 clone 해두고 `repo_dir: C:/dev/naejeon-model`
- 방법 2 (git 없이): `repo: owner/name` + `.env`의 `GITHUB_TOKEN` (repo contents 쓰기 권한)

올라가는 파일: `model/latest.json`, `model/players.json`
룽잉닷컴 연동 방법은 `docs/ARCHITECTURE.md` 5장.

## LLM 조언 설정 (무료 · 선택)
1. https://ollama.com/download 에서 Windows용 설치 (설치하면 백그라운드에서 자동 실행)
2. 명령 프롬프트에서 모델 받기: `ollama pull qwen2.5:7b` (약 4.7GB, 한국어 잘함 · RAM 16GB 권장)
   - PC가 약하면 `qwen2.5:3b` (RAM 8GB), 강하면 `qwen2.5:14b` (RAM 32GB / VRAM 12GB+)
   - 바꾼 모델명은 `.env`의 `OLLAMA_MODEL`에 적기
3. `cycle.bat` 실행 시 자동으로 사용. Ollama가 꺼져 있으면 조언만 건너뛰고 학습은 그대로 진행

인터넷·API 키·요금 없이 내 PC에서만 돌아갑니다. 조언 품질은 유료 모델보다 낮을 수 있지만,
제안은 항상 교차검증 점수로 채택 여부가 결정되므로 엉뚱한 제안이 모델을 망치지는 않습니다.

## 수집하는 데이터 (경기마다 원본 통째로 보관 + 분석용 표)
- **Riot**: 상세 원본(참가자 전 스탯·challenges·밴·오브젝트) + 타임라인 원본(분 단위 골드·CS·경험치, 킬·오브젝트·포탑 방패·아이템·스킬 이벤트)
  → 10·15분 골드/CS/경험치와 맞라인 차이, 포탑 방패, 시야 점수, CC 시간, 스킬샷 적중/회피, 라인전 우위, 죽어 있던 시간, 오브젝트 피해, 아타칸 등
- **경기**: 승패, 길이, 패치, 첫 킬·첫 포탑·첫 용·첫 유충·첫 전령·첫 바론, 팀별 킬·용·바론·전령·유충·포탑·억제기·골드, 15분 시점 팀 점수/승률 지표, 시리즈
- **선수**: 라인, 챔피언, 경기 당시 티어, K/D/A·KDA·킬관여, CS·분당 CS, 골드·분당 골드·골드 비중, 챔피언 피해·분당 피해·피해 비중, 받은 피해, 와드 설치/제거·제어와드, deeplol AI 점수·순위, MVP/ACE, 멀티킬,
  라인전(15분) K/D/A·CS·AI 점수·킬관여·레벨·와드, 솔로킬/솔로데스, 선취점, 15분 전 킬/데스, 오브젝트·포탑 관여,
  스펠·강타 종류·룬(메인/보조/핵심)·최종 아이템·아이템 구매 순서·스킬 순서·핑 종류별 횟수·AI 점수 세부
- **이벤트**: 킬·용·바론·전령·유충·포탑·전령의 눈 사용 하나하나 (시각, 좌표, 관여자, 승률 변화)
- **타임라인**: 분 단위 라인별 점수 흐름과 팀 오브젝트

## 결과 보는 법
- 콘솔: 점수 기준선 vs AI 정답률, 시리즈 정답률, 가중치
- `output/runs/<실행ID>/` : report.json, best_params.json, predictions.json, advice.md, suggestions.json
- `output/model/` : 룽잉닷컴용 최종 결과
