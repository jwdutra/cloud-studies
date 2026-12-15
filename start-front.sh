#!/usr/bin/env bash

# CLOUD STUDIES - sobe o front Next.js a partir da raiz
# Uso: ./start-front.sh [start|stop]

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FRONT="$ROOT/APP/front"
LOG_DIR="$ROOT/logs"
LOG_FILE="$LOG_DIR/front.log"
PID_FILE="$LOG_DIR/front.pid"
PORT=3000

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m'

usage() {
  cat <<EOF
Uso: $(basename "$0") [start|stop]

Sobe o front em APP/front.
  http://localhost:${PORT}

O log fica em logs/front.log.
EOF
}

check_port() {
  lsof -nP -iTCP:"$1" -sTCP:LISTEN -t >/dev/null 2>&1
}

stop_port() {
  local port="$1"
  local pids
  pids="$(lsof -tiTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)"
  if [[ -n "$pids" ]]; then
    echo -e "${YELLOW}  Encerrando porta ${port} (PID: ${pids//$'\n'/ })${NC}"
    # shellcheck disable=SC2086
    kill -15 $pids 2>/dev/null || true
    sleep 1
    pids="$(lsof -tiTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)"
    if [[ -n "$pids" ]]; then
      # shellcheck disable=SC2086
      kill -9 $pids 2>/dev/null || true
    fi
  fi
}

stop_front() {
  echo -e "${BLUE}Parando o front...${NC}"
  if [[ -f "$PID_FILE" ]]; then
    local pid
    pid="$(cat "$PID_FILE")"
    if ps -p "$pid" >/dev/null 2>&1; then
      kill -15 -- "-$pid" 2>/dev/null || kill -15 "$pid" 2>/dev/null || true
      sleep 1
      if ps -p "$pid" >/dev/null 2>&1; then
        kill -9 -- "-$pid" 2>/dev/null || kill -9 "$pid" 2>/dev/null || true
      fi
      echo -e "${GREEN}  Processo ${pid} terminado${NC}"
    fi
    rm -f "$PID_FILE"
  fi
  stop_port "$PORT"
  if check_port "$PORT"; then
    echo -e "${RED}A porta ${PORT} ainda está em uso.${NC}"
    exit 1
  fi
  echo -e "${GREEN}Front parado.${NC}"
}

start_front() {
  echo -e "${BLUE}╔═══════════════════════════════════════════════╗${NC}"
  echo -e "${BLUE}║   CLOUD STUDIES - Front                       ║${NC}"
  echo -e "${BLUE}╚═══════════════════════════════════════════════╝${NC}"
  echo ""

  if [[ ! -d "$FRONT/node_modules" ]]; then
    echo -e "${YELLOW}node_modules não encontrado. Executando npm install...${NC}"
    (cd "$FRONT" && npm install)
  fi

  if check_port "$PORT"; then
    echo -e "${YELLOW}A porta ${PORT} já está em uso. Encerrando o processo anterior.${NC}"
    stop_port "$PORT"
  fi
  if [[ -f "$PID_FILE" ]]; then
    local old
    old="$(cat "$PID_FILE")"
    if ps -p "$old" >/dev/null 2>&1; then
      kill -15 -- "-$old" 2>/dev/null || kill -15 "$old" 2>/dev/null || true
    fi
    rm -f "$PID_FILE"
  fi

  mkdir -p "$LOG_DIR"
  echo -e "${BLUE}Iniciando o front na porta ${PORT}...${NC}"

  (
    cd "$FRONT"
    nohup npm run dev -- -p "$PORT" >"$LOG_FILE" 2>&1 &
    echo $! >"$PID_FILE"
    disown "$!" 2>/dev/null || true
  )

  local pid
  pid="$(cat "$PID_FILE")"
  echo -e "${GREEN}  Front iniciado (PID: ${pid})${NC}"
  echo -e "${GREEN}  Logs: ${LOG_FILE}${NC}"

  local ready=false
  local i
  for i in $(seq 1 60); do
    if ! ps -p "$pid" >/dev/null 2>&1; then
      break
    fi
    if check_port "$PORT"; then
      ready=true
      break
    fi
    sleep 0.5
  done

  echo ""
  if [[ "$ready" == true ]]; then
    echo -e "${GREEN}Front no ar: http://localhost:${PORT}${NC}"
  elif ps -p "$pid" >/dev/null 2>&1; then
    echo -e "${YELLOW}O front ainda está compilando. Acompanhe: tail -f ${LOG_FILE}${NC}"
  else
    echo -e "${RED}O front não ficou no ar. Veja ${LOG_FILE}${NC}"
    exit 1
  fi
  echo ""
  echo -e "  Parar: ${YELLOW}./start-front.sh stop${NC}"
  echo ""
}

ACTION="${1:-start}"
case "$ACTION" in
  start) start_front ;;
  stop) stop_front ;;
  -h|--help|help) usage ;;
  *)
    echo "Argumento inválido: $ACTION" >&2
    usage >&2
    exit 1
    ;;
esac
