#!/usr/bin/env bash

# CLOUD STUDIES - sobe os microserviços da API
# Uso: ./start-all-services.sh [--debug] [aws|azure|gcp|oci|all]

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACK="$ROOT/APP/back"
LOG_DIR="$ROOT/logs"

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m'

DEBUG_MODE=false
TARGET="all"

usage() {
  cat <<EOF
Uso: $(basename "$0") [--debug] [aws|azure|gcp|oci|all]

Sobe os microserviços Nest em APP/back.
  aws    http://localhost:4010   inspector 9229
  azure  http://localhost:4011   inspector 9230
  gcp    http://localhost:4012   inspector 9231
  oci    http://localhost:4013   inspector 9232

Com --debug, cada processo abre o inspector. Depois use
Run > Attach All Microservices no Cursor.

O emulador Floci continua nos scripts start-aws.sh, start-azure.sh,
start-gcp.sh e start-oci.sh.
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --debug) DEBUG_MODE=true ;;
    aws|azure|gcp|oci|all) TARGET="$1" ;;
    -h|--help|help) usage; exit 0 ;;
    *)
      echo "Argumento inválido: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
  shift
done

# nome:porta:inspector
SERVICES=(
  "aws:4010:9229"
  "azure:4011:9230"
  "gcp:4012:9231"
  "oci:4013:9232"
)

selected=()
for entry in "${SERVICES[@]}"; do
  service="${entry%%:*}"
  if [[ "$TARGET" == "all" || "$TARGET" == "$service" ]]; then
    selected+=("$entry")
  fi
done

if [[ ${#selected[@]} -eq 0 ]]; then
  echo "Nuvem inválida: $TARGET" >&2
  usage >&2
  exit 1
fi

echo -e "${BLUE}╔═══════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║   CLOUD STUDIES - Microservices Launcher      ║${NC}"
echo -e "${BLUE}╚═══════════════════════════════════════════════╝${NC}"
if [[ "$DEBUG_MODE" == true ]]; then
  echo -e "${YELLOW}Modo: DEBUG (attach no Cursor depois de iniciar)${NC}"
else
  echo -e "${GREEN}Modo: normal${NC}"
fi
echo ""

if [[ ! -d "$BACK/node_modules" ]]; then
  echo -e "${YELLOW}node_modules não encontrado. Executando npm install...${NC}"
  (cd "$BACK" && npm install)
fi

echo -e "${BLUE}Compilando a API...${NC}"
(cd "$BACK" && npm run build)
echo ""

check_port() {
  lsof -nP -iTCP:"$1" -sTCP:LISTEN -t >/dev/null 2>&1
}

kill_port() {
  local port="$1"
  local pids
  pids="$(lsof -tiTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)"
  if [[ -n "$pids" ]]; then
    echo -e "${YELLOW}  Porta $port em uso (PID: ${pids//$'\n'/ }). Encerrando.${NC}"
    # shellcheck disable=SC2086
    kill -9 $pids 2>/dev/null || true
    sleep 1
  fi
}

echo -e "${YELLOW}Limpando portas...${NC}"
for entry in "${selected[@]}"; do
  IFS=':' read -r service port debug_port <<< "$entry"
  if check_port "$port"; then
    kill_port "$port"
  fi
  if [[ "$DEBUG_MODE" == true ]] && check_port "$debug_port"; then
    kill_port "$debug_port"
  fi
done
echo ""

mkdir -p "$LOG_DIR"

start_service() {
  local service="$1"
  local port="$2"
  local debug_port="$3"
  local log_file="$LOG_DIR/${service}.log"
  local entry="dist/apps/${service}/src/main.js"

  echo -e "${BLUE}Iniciando ${service} na porta ${port}...${NC}"

  if [[ "$DEBUG_MODE" == true ]]; then
    echo -e "${YELLOW}  Modo debug ativo (porta inspector: ${debug_port})${NC}"
    nohup node --inspect="127.0.0.1:${debug_port}" "$entry" >"$log_file" 2>&1 &
  else
    nohup node "$entry" >"$log_file" 2>&1 &
  fi

  local pid=$!
  echo "$pid" >"$LOG_DIR/${service}.pid"
  disown "$pid" 2>/dev/null || true

  echo -e "${GREEN}  ${service} iniciado (PID: ${pid})${NC}"
  echo -e "${GREEN}  Logs: ${log_file}${NC}"
  echo ""
  sleep 1
}

echo -e "${BLUE}Iniciando serviços...${NC}"
echo ""

pushd "$BACK" >/dev/null
for entry in "${selected[@]}"; do
  IFS=':' read -r service port debug_port <<< "$entry"
  start_service "$service" "$port" "$debug_port"
done
popd >/dev/null

echo -e "${YELLOW}Aguardando os serviços abrirem a porta...${NC}"
sleep 2
echo ""

echo -e "${BLUE}Status dos serviços${NC}"
echo -e "${BLUE}════════════════════════════════════════════${NC}"
all_running=true

for entry in "${selected[@]}"; do
  IFS=':' read -r service port debug_port <<< "$entry"
  pid_file="$LOG_DIR/${service}.pid"
  if [[ -f "$pid_file" ]]; then
    pid="$(cat "$pid_file")"
    if ps -p "$pid" >/dev/null 2>&1 && check_port "$port"; then
      echo -e "${GREEN}${service}${NC}"
      echo -e "  Porta: ${port} | PID: ${pid}"
      echo -e "  URL: http://localhost:${port}"
      echo -e "  Swagger: http://localhost:${port}/api"
      if [[ "$DEBUG_MODE" == true ]]; then
        echo -e "  Inspector: 127.0.0.1:${debug_port}"
      fi
    else
      echo -e "${RED}${service} não ficou no ar${NC}"
      echo -e "  Log: $LOG_DIR/${service}.log"
      all_running=false
    fi
  else
    echo -e "${RED}${service}: arquivo de PID não encontrado${NC}"
    all_running=false
  fi
  echo ""
done

echo -e "${BLUE}════════════════════════════════════════════${NC}"
echo ""

if [[ "$all_running" == true ]]; then
  echo -e "${GREEN}Serviços no ar.${NC}"
else
  echo -e "${YELLOW}Algum serviço não subiu. Veja os logs em ${LOG_DIR}.${NC}"
fi

echo ""
echo -e "${BLUE}Comandos${NC}"
echo -e "  Logs:   ${YELLOW}tail -f ${LOG_DIR}/<nuvem>.log${NC}"
echo -e "  Parar:  ${YELLOW}./stop-all-services.sh${NC}"
if [[ "$DEBUG_MODE" == true ]]; then
  echo ""
  echo -e "${YELLOW}Para depurar: Run > Attach All Microservices${NC}"
  echo -e "  Inspectors: aws=9229 azure=9230 gcp=9231 oci=9232"
else
  echo -e "  Debug:  ${YELLOW}./start-all-services.sh --debug${NC}"
fi
echo ""
