#!/usr/bin/env bash
# 룽잉닷컴 서버 설치 · 업데이트 (Oracle Cloud · Ubuntu 24.04 · ARM/x86)
#   처음:      bash ~/roong/server/setup.sh            (룽봇 토큰 · VOICE_SECRET 을 물어봐요)
#   업데이트:  bash ~/roong/server/setup.sh --update   (프로그램만 다시 설치하고 다시 시작)
#   Ollama 없이: NO_OLLAMA=1 bash ~/roong/server/setup.sh  (LLM 조언 단계를 빼요)
set -euo pipefail
R="$HOME/roong"; U="$(id -un)"; UPD=0; [ "${1:-}" = "--update" ] && UPD=1
LAB="$R/naejeon-lab"; VOICE="$R/server/roongbot-voice"
say() { printf '\n\033[1;33m== %s\033[0m\n' "$*"; }
[ -d "$LAB/lab" ] || { echo "분석 랩 폴더가 없어요: $LAB (PC 에서 서버로_보내기.bat 를 먼저 실행해 주세요)"; exit 1; }

if [ $UPD = 0 ]; then
  say "1/7 기본 프로그램 설치"
  sudo apt-get update -y
  sudo apt-get install -y python3 python3-venv python3-pip python3-dev build-essential cmake git sqlite3 curl ca-certificates nodejs npm
  sudo timedatectl set-timezone Asia/Seoul || true
  NODE_MAJOR=$(node -v 2>/dev/null | sed -E 's/^v([0-9]+).*/\1/' || echo 0)
  if [ "${NODE_MAJOR:-0}" -lt 18 ]; then
    echo "Node.js 가 18 보다 낮아서 20 으로 올려요"
    curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
    sudo apt-get install -y nodejs
  fi
  python3 -c 'import sys; assert sys.version_info >= (3, 11)' || { echo "Python 3.11 이상이 필요해요 · Ubuntu 24.04 로 서버를 만들어 주세요"; exit 1; }

  say "2/7 메모리 여유 공간(스왑 4GB)"
  if ! swapon --show | grep -q .; then
    sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
    grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
  else echo "이미 있어요"; fi

  say "3/7 비밀값 (roong.env · 이 파일만 비밀이에요)"
  if [ ! -f "$R/roong.env" ]; then
    read -rsp "룽봇 토큰 (DISCORD_BOT_TOKEN · 화면에 안 보여요): " T; echo
    read -rsp "VOICE_SECRET (Cloudflare 워커에 넣은 것과 같은 값): " S; echo
    [ ${#S} -ge 16 ] || { echo "VOICE_SECRET 은 16자 이상이어야 해요"; exit 1; }
    ( umask 077; printf 'DISCORD_BOT_TOKEN=%s\nVOICE_SECRET=%s\nROONG_API=https://api.roonging.com\nMONITOR=1\nLAB_LLM=1\nLAB_GITHUB_REPO=rdc6087940/lolket\n' "$T" "$S" > "$R/roong.env" )
    unset T S
  else echo "이미 있어요 ($R/roong.env)"; fi
  chmod 600 "$R/roong.env"
fi

say "4/7 룽봇 보이스 (Node.js)"
cd "$VOICE" && npm install --omit=dev --no-audit --no-fund

say "5/7 내전 분석 랩 (Python)"
cd "$LAB"
[ -x .venv/bin/python ] || python3 -m venv .venv
.venv/bin/pip install -q -U pip wheel
.venv/bin/pip install -q -r requirements.txt
.venv/bin/python -c "import lab.autorun, numpy, pandas, sklearn, lightgbm, optuna; print('분석 랩 준비됨')"
chmod 600 .env config.yaml 2>/dev/null || true

if [ $UPD = 0 ]; then
  say "6/7 Ollama (LLM 조언)"
  if [ "${NO_OLLAMA:-0}" = 1 ]; then
    sed -i 's/^LAB_LLM=1/LAB_LLM=0/' "$R/roong.env"; echo "건너뜀 (LLM 조언 없이 학습해요)"
  else
    command -v ollama >/dev/null || curl -fsSL https://ollama.com/install.sh | sh
    M=$(grep -E '^OLLAMA_MODEL=' .env 2>/dev/null | head -1 | cut -d= -f2- | tr -d '"'"'" || true)
    ollama pull "${M:-qwen2.5:7b}"
  fi
fi

say "7/7 자동 실행 등록 (systemd)"
for f in "$R/server/systemd/"*; do
  sed -e "s#@USER@#$U#g" -e "s#@ROONG@#$R#g" "$f" | sudo tee "/etc/systemd/system/$(basename "$f")" >/dev/null
done
sudo systemctl daemon-reload
sudo systemctl enable roong-voice.service roong-lab.timer roong-lab-poll.timer >/dev/null
sudo systemctl restart roong-voice.service
sudo systemctl start roong-lab.timer roong-lab-poll.timer
sudo systemctl start --no-block roong-lab-poll.service      # 관리자 화면에 바로 나오게 한 번 보고

echo
echo "✅ 끝났어요"
echo "  · 관리자 페이지 → 서버 상태 에 1~2분 안에 나와요"
echo "  · 룽봇 보이스 기록:  journalctl -u roong-voice -f"
echo "  · 분석 기록:         tail -f $LAB/output/autorun.log"
echo "  · 예약 확인:         systemctl list-timers 'roong-*'"
echo "  · 지금 분석 실행:    sudo systemctl start --no-block roong-lab.service"
