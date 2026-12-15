#!/usr/bin/env bash

# CLOUD STUDIES - para os microserviços da API
# Uso: ./stop-all-services.sh [aws|azure|gcp|oci|all]

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOG_DIR="$ROOT/logs"

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m'

TARGET="${1:-all}"

usage() {
  cat <<EOF
Uso: $(basename "$0") [aws|azure|gcp|oci|all]

Para os microserviços Nest nas portas 4010 a 4013
e nos inspectors 9229 a 9232.
EOF
}

case "$TARGET" in
  aws|azure|gcp|oci|all) ;;
  -h|--help|help) usage; exit 0 ;;
  *)
    echo "Argumento inválido: $TARGET" >&2
    usage >&2
    exit 1
    ;;
esac

SERVICES=(
  "aws:4010:9229"
  "azure:4011:9230"
  "gcp:4012:9231"
  "oci:4013:9232"
)

echo -e "${BLUE}╔═══════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║   CLOUD STUDIES - Stopping Microservices      ║${NC}"
echo -e "${BLUE}╚═══════════════════════════════════════════════╝${NC}"
echo ""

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

for entry in "${SERVICES[@]}"; do
  IFS=':' read -r service port debug_port <<< "$entry"
  if [[ "$TARGET" != "all" && "$TARGET" != "$service" ]]; then
    continue
  fi

  echo -e "${YELLOW}Parando ${service}...${NC}"
  pid_file="$LOG_DIR/${service}.pid"
  if [[ -f "$pid_file" ]]; then
    pid="$(cat "$pid_file")"
    if ps -p "$pid" >/dev/null 2>&1; then
      kill -15 "$pid" 2>/dev/null || true
      sleep 1
      if ps -p "$pid" >/dev/null 2>&1; then
        kill -9 "$pid" 2>/dev/null || true
      fi
      echo -e "${GREEN}  Processo ${pid} terminado${NC}"
    fi
    rm -f "$pid_file"
  fi

  stop_port "$port"
  stop_port "$debug_port"
  echo ""
done

echo -e "${BLUE}Portas${NC}"
still=false
for entry in "${SERVICES[@]}"; do
  IFS=':' read -r service port debug_port <<< "$entry"
  if [[ "$TARGET" != "all" && "$TARGET" != "$service" ]]; then
    continue
  fi
  if lsof -nP -iTCP:"$port" -sTCP:LISTEN -t >/dev/null 2>&1; then
    echo -e "${RED}Porta ${port} (${service}) ainda está em uso${NC}"
    still=true
  else
    echo -e "${GREEN}Porta ${port} (${service}) livre${NC}"
  fi
done
echo ""

if [[ "$still" == true ]]; then
  exit 1
fi

echo -e "${GREEN}Serviços parados.${NC}"
