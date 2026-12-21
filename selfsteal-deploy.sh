#!/usr/bin/env bash
# ==============================================================================
# selfsteal-deploy.sh — Random & uniquely mutated selfsteal template deployer
# Supports:
#   1) DigneZzZ/remnawave-scripts (Nginx: /opt/nginx-selfsteal/html, Caddy: /opt/caddy/html)
#   2) Mrvibecodic/better-remnawave-reverse-proxy (Nginx/Caddy: /var/www/html)
#
# Usage:
#   bash <(curl -Ls https://github.com/nifoleyarc/static-pages/raw/main/selfsteal-deploy.sh)
#   bash <(curl -Ls https://github.com/nifoleyarc/static-pages/raw/main/selfsteal-deploy.sh) @ install
#   bash <(curl -Ls https://github.com/nifoleyarc/static-pages/raw/main/selfsteal-deploy.sh) @ install 07
#   bash <(curl -Ls https://github.com/nifoleyarc/static-pages/raw/main/selfsteal-deploy.sh) @ reroll
#   bash <(curl -Ls https://github.com/nifoleyarc/static-pages/raw/main/selfsteal-deploy.sh) @ list
#   bash <(curl -Ls https://github.com/nifoleyarc/static-pages/raw/main/selfsteal-deploy.sh) @ auto-enable
#   bash <(curl -Ls https://github.com/nifoleyarc/static-pages/raw/main/selfsteal-deploy.sh) @ auto-status
#   bash <(curl -Ls https://github.com/nifoleyarc/static-pages/raw/main/selfsteal-deploy.sh) @ auto-disable
# ==============================================================================
set -euo pipefail

SCRIPT_VERSION="1.4.1"
REPO_SLUG="${SELFSTEAL_REPO:-nifoleyarc/static-pages}"
REPO_BRANCH="${SELFSTEAL_BRANCH:-main}"

LOCAL_KIT_DIR="/usr/local/lib/selfsteal-kit"
STATE_CONF="/etc/selfsteal-deploy.conf"
SERVICE_NAME="selfsteal-reroll"
SERVICE_FILE="/etc/systemd/system/${SERVICE_NAME}.service"
TIMER_FILE="/etc/systemd/system/${SERVICE_NAME}.timer"

C_RED='\033[0;31m'
C_GRN='\033[0;92m'
C_BGRN='\033[1;92m'
C_YEL='\033[0;33m'
C_CYN='\033[0;36m'
C_GRY='\033[0;90m'
C_DIM='\033[2m'
C_RST='\033[0m'

log_info() { printf "${C_CYN}[INFO]${C_RST} %s\n" "$*"; }
log_ok()   { printf "${C_GRN}[ OK ]${C_RST} %s\n" "$*"; }
log_warn() { printf "${C_YEL}[WARN]${C_RST} %s\n" "$*"; }
log_err()  { printf "${C_RED}[ERR ]${C_RST} %s\n" "$*" >&2; }

usage() {
  cat <<'EOF'
Usage:
  selfsteal-deploy.sh                                     Open interactive menu
  selfsteal-deploy.sh [@] install [TEMPLATE_ID] [OPTIONS] Deploy template (or open menu)
  selfsteal-deploy.sh [@] reroll [OPTIONS]                Re-roll random template
  selfsteal-deploy.sh [@] list                            List all 16 templates
  selfsteal-deploy.sh [@] auto-enable [--mode refresh|full] [OPTIONS]
  selfsteal-deploy.sh [@] auto-status                     Show daily timer status & logs
  selfsteal-deploy.sh [@] auto-disable                    Remove daily timer & cache
  selfsteal-deploy.sh [@] hysteria2                       Full Hysteria2 node wizard (DigneZzZ + UFW + SSL)

Options:
  --stack TYPE        Skip stack prompt: dignezzz (1) | mrvibecodic (2) | auto
  --lang CODE         UI language: en | de | se (sv) | fi | nl
  --mode MODE         Daily reroll mode: refresh | full
  --dir PATH          Override webroot directory
  --domain DOMAIN     Override domain for canonical/sitemap/robots metadata
  --repo OWNER/REPO   Override GitHub repository slug
  --branch BRANCH     Override git branch (default: main)
  --no-restart        Do not reload/restart Nginx/Caddy container after deployment
  -h, --help          Show this help
EOF
}

ACTION=""
TEMPLATE_ARG="random"
TEMPLATE_EXPLICIT=0
STACK_MODE=""
LANG_CODE=""
AUTO_MODE=""
CUSTOM_DIR=""
CUSTOM_DOMAIN=""
NO_RESTART=0

# Strip optional leading "@" (matches DigneZzZ invocation convention)
if [[ "${1:-}" == "@" ]]; then
  shift
fi

while [[ $# -gt 0 ]]; do
  case "$1" in
    install|reroll|list|auto-enable|auto-disable|auto-status|run-scheduled|hysteria2)
      ACTION="$1"
      shift
      if [[ "$ACTION" == "install" && $# -gt 0 && "${1:-}" != --* ]]; then
        TEMPLATE_ARG="$1"
        TEMPLATE_EXPLICIT=1
        shift
      fi
      ;;
    --stack)
      STACK_MODE="${2:-}"
      shift 2
      ;;
    --lang)
      LANG_CODE="${2:-}"
      shift 2
      ;;
    --mode)
      AUTO_MODE="${2:-}"
      shift 2
      ;;
    --dir)
      CUSTOM_DIR="${2:-}"
      shift 2
      ;;
    --domain)
      CUSTOM_DOMAIN="${2:-}"
      shift 2
      ;;
    --repo)
      REPO_SLUG="${2:-}"
      shift 2
      ;;
    --branch)
      REPO_BRANCH="${2:-}"
      shift 2
      ;;
    --no-restart)
      NO_RESTART=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      if [[ -z "$ACTION" ]]; then
        ACTION="install"
        TEMPLATE_ARG="$1"
        TEMPLATE_EXPLICIT=1
        shift
      else
        log_err "Unknown argument: $1"
        usage
        exit 1
      fi
      ;;
  esac
done

check_prereqs() {
  if ! command -v python3 >/dev/null 2>&1; then
    log_err "python3 is required for template uniquification. Install it with: apt-get update && apt-get install -y python3"
    exit 1
  fi
  if ! command -v curl >/dev/null 2>&1; then
    log_err "curl is required."
    exit 1
  fi
  if ! command -v tar >/dev/null 2>&1; then
    log_err "tar is required."
    exit 1
  fi
}

TMP_DIR="$(mktemp -d /tmp/selfsteal-kit.XXXXXX)"
cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

KIT_DIR=""

acquire_kit() {
  local script_path="${BASH_SOURCE[0]:-}"
  if [[ -n "$script_path" && -f "$script_path" ]]; then
    local script_dir
    script_dir="$(cd "$(dirname "$script_path")" && pwd)"
    if [[ -f "$script_dir/uniquify.py" && -d "$script_dir/templates" ]]; then
      KIT_DIR="$script_dir"
      log_info "Using local kit directory: $KIT_DIR"
      return 0
    fi
  fi

  if [[ "$REPO_SLUG" == "YOUR_GITHUB_USER/YOUR_REPO" || -z "$REPO_SLUG" ]]; then
    log_err "Set REPO_SLUG in selfsteal-deploy.sh (or pass --repo owner/repo / SELFSTEAL_REPO=owner/repo)."
    exit 1
  fi

  local archive="$TMP_DIR/repo.tar.gz"
  local url
  local curl_args=(-fsSL -o "$archive")

  if [[ -n "${GITHUB_TOKEN:-}" ]]; then
    url="https://api.github.com/repos/${REPO_SLUG}/tarball/${REPO_BRANCH}"
    curl_args+=(-H "Authorization: Bearer ${GITHUB_TOKEN}" -H "Accept: application/vnd.github+json")
  else
    url="https://github.com/${REPO_SLUG}/archive/refs/heads/${REPO_BRANCH}.tar.gz"
  fi

  log_info "Downloading templates from ${REPO_SLUG}@${REPO_BRANCH}..."
  if ! curl "${curl_args[@]}" "$url"; then
    log_err "Failed to download archive from: $url"
    log_err "If the repository is private, export GITHUB_TOKEN=ghp_... before running."
    exit 1
  fi

  mkdir -p "$TMP_DIR/src"
  tar -xzf "$archive" -C "$TMP_DIR/src"

  local found_py
  found_py="$(find "$TMP_DIR/src" -maxdepth 3 -name "uniquify.py" | head -n 1 || true)"
  if [[ -z "$found_py" ]]; then
    log_err "uniquify.py not found in downloaded archive."
    exit 1
  fi
  KIT_DIR="$(dirname "$found_py")"
  return 0
}

DETECTED_STACK=""
DETECTED_WEBROOT=""
DETECTED_CONTAINER=""
DETECTED_COMPOSE=""
DETECTED_SYSTEMD=""
DETECTED_DOMAIN=""

docker_has_container() {
  local name="$1"
  command -v docker >/dev/null 2>&1 && docker ps -a --format '{{.Names}}' 2>/dev/null | grep -qx "$name"
}

docker_mount_webroot() {
  local name="$1"
  docker inspect "$name" --format '{{range .Mounts}}{{if or (eq .Destination "/var/www/html") (eq .Destination "/usr/share/nginx/html") (eq .Destination "/srv")}}{{.Source}}{{"\n"}}{{end}}{{end}}' 2>/dev/null | head -n 1 || true
}

read_env_domain() {
  local env_file="$1"
  if [[ -f "$env_file" ]]; then
    grep -E '^SELF_STEAL_DOMAIN=' "$env_file" 2>/dev/null | head -n 1 | cut -d'=' -f2- | tr -d "\"' \r" || true
  fi
}

read_nginx_conf_domain() {
  local conf_file="$1"
  if [[ -f "$conf_file" ]]; then
    grep -E '^[[:space:]]*server_name[[:space:]]+' "$conf_file" 2>/dev/null \
      | awk '{print $2}' \
      | tr -d ';\r' \
      | grep -vE '^(_|localhost|127\.0\.0\.1|\$|$)' \
      | head -n 1 || true
  fi
}

detect_stack_hint() {
  if docker_has_container "nginx-selfsteal" || docker_has_container "caddy-selfsteal" || [[ -d "/opt/nginx-selfsteal" || -d "/opt/caddy" ]]; then
    printf "1"
  elif docker_has_container "remnawave-nginx" || docker_has_container "caddy-remnawave" || [[ -f "/opt/remnanode/nginx.conf" ]]; then
    printf "2"
  else
    printf ""
  fi
}

show_main_menu() {
  local timer_badge=""
  if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet "${SERVICE_NAME}.timer" 2>/dev/null; then
    timer_badge=" ${C_GRN}[ВКЛ]${C_RST}"
  fi

  printf "\n" >/dev/tty
  printf "${C_BGRN}SELFSTEAL DEPLOYER${C_RST}\n" >/dev/tty
  printf "${C_GRY}Версия: %s${C_RST}\n" "$SCRIPT_VERSION" >/dev/tty
  printf "${C_GRY}Repo: https://github.com/%s${C_RST}\n" "$REPO_SLUG" >/dev/tty
  printf "\n" >/dev/tty
  printf "${C_GRN}┌──────────────────────────────────────────────────────────────┐${C_RST}\n" >/dev/tty
  printf "${C_GRN}│  Перед установкой новой ноды обновите систему и перезагрузите:│${C_RST}\n" >/dev/tty
  printf "${C_BGRN}│  apt update && apt upgrade -y && reboot                      │${C_RST}\n" >/dev/tty
  printf "${C_GRN}└──────────────────────────────────────────────────────────────┘${C_RST}\n" >/dev/tty
  printf "\n" >/dev/tty
  printf "${C_YEL}1. DigneZzZ/remnawave-scripts (установить случайный шаблон)${C_RST}\n" >/dev/tty
  printf "${C_YEL}2. Mrvibecodic/better-remnawave-reverse (установить случайный шаблон)${C_RST}\n" >/dev/tty
  printf "\n" >/dev/tty
  printf "${C_YEL}3. Включить ежедневный реролл хэшей (07:00 МСК)${C_RST}%b\n" "$timer_badge" >/dev/tty
  printf "${C_YEL}4. Статус ежедневного реролла и логи${C_RST}\n" >/dev/tty
  printf "${C_YEL}5. Отключить ежедневный реролл${C_RST}\n" >/dev/tty
  printf "\n" >/dev/tty
  printf "${C_YEL}6. Сервер Hysteria2 (установка ноды + selfsteal + UFW + SSL)${C_RST}\n" >/dev/tty
  printf "\n" >/dev/tty
  printf "${C_YEL}0. Выход${C_RST}\n" >/dev/tty
  printf "\n" >/dev/tty
  printf "${C_GRN}[?] Выберите действие (0-6): ${C_RST}" >/dev/tty

  local choice=""
  if ! IFS= read -r choice </dev/tty; then
    choice="0"
  fi
  choice="$(printf '%s' "$choice" | tr -d ' \r\n')"

  case "$choice" in
    1)
      ACTION="install"
      STACK_MODE="dignezzz"
      ;;
    2)
      ACTION="install"
      STACK_MODE="mrvibecodic"
      ;;
    3)
      ACTION="auto-enable"
      ;;
    4)
      ACTION="auto-status"
      ;;
    5)
      ACTION="auto-disable"
      ;;
    6)
      ACTION="hysteria2"
      ;;
    0|"")
      exit 0
      ;;
    *)
      log_err "Неверный выбор: '$choice'. Укажите число от 0 до 6."
      exit 1
      ;;
  esac
  return 0
}

prompt_stack_choice() {
  if [[ -n "$STACK_MODE" || -n "$CUSTOM_DIR" ]]; then
    return 0
  fi

  local hint
  hint="$(detect_stack_hint)"

  if [[ ! -t 1 || ! -r /dev/tty ]]; then
    STACK_MODE="auto"
    return 0
  fi

  printf "\n" >/dev/tty
  printf "${C_YEL}1. DigneZzZ/remnawave-scripts${C_RST} ${C_GRY}(Nginx: /opt/nginx-selfsteal/html | Caddy: /opt/caddy/html)${C_RST}\n" >/dev/tty
  printf "${C_YEL}2. Mrvibecodic/better-remnawave-reverse${C_RST} ${C_GRY}(Nginx/Caddy: /var/www/html)${C_RST}\n" >/dev/tty
  if [[ -n "$hint" ]]; then
    printf "\n${C_GRN}[?] Выберите стек (1-2, Enter = авто: %s): ${C_RST}" "$hint" >/dev/tty
  else
    printf "\n${C_GRN}[?] Выберите стек (1-2, Enter = авто): ${C_RST}" >/dev/tty
  fi

  local choice=""
  if ! IFS= read -r choice </dev/tty; then
    choice=""
  fi
  choice="$(printf '%s' "$choice" | tr -d ' \r\n')"

  if [[ -z "$choice" ]]; then
    choice="${hint:-auto}"
  fi

  case "$choice" in
    1|dignezzz|DigneZzZ)
      STACK_MODE="dignezzz"
      ;;
    2|mrvibecodic|Mrvibecodic|better)
      STACK_MODE="mrvibecodic"
      ;;
    auto)
      STACK_MODE="auto"
      ;;
    *)
      log_err "Неверный выбор: '$choice'. Укажите 1 или 2."
      exit 1
      ;;
  esac
  return 0
}

prompt_lang_choice() {
  if [[ -n "$LANG_CODE" ]]; then
    case "${LANG_CODE,,}" in
      1|en)       LANG_CODE="en" ;;
      2|de)       LANG_CODE="de" ;;
      3|se|sv)    LANG_CODE="se" ;;
      4|fi)       LANG_CODE="fi" ;;
      5|nl)       LANG_CODE="nl" ;;
      *)
        log_err "Неподдерживаемый язык: '$LANG_CODE'. Доступны: en, de, se, fi, nl."
        exit 1
        ;;
    esac
    return 0
  fi

  if [[ ! -t 1 || ! -r /dev/tty ]]; then
    LANG_CODE="en"
    return 0
  fi

  printf "\n" >/dev/tty
  printf "${C_YEL}1. EN${C_RST} ${C_GRY}— English${C_RST}\n" >/dev/tty
  printf "${C_YEL}2. DE${C_RST} ${C_GRY}— Deutsch${C_RST}\n" >/dev/tty
  printf "${C_YEL}3. SE${C_RST} ${C_GRY}— Svenska${C_RST}\n" >/dev/tty
  printf "${C_YEL}4. FI${C_RST} ${C_GRY}— Suomi${C_RST}\n" >/dev/tty
  printf "${C_YEL}5. NL${C_RST} ${C_GRY}— Nederlands${C_RST}\n" >/dev/tty
  printf "\n${C_GRN}[?] Выберите язык заглушки (1-5, Enter = EN): ${C_RST}" >/dev/tty

  local lchoice=""
  if ! IFS= read -r lchoice </dev/tty; then
    lchoice=""
  fi
  lchoice="$(printf '%s' "$lchoice" | tr -d ' \r\n')"

  case "${lchoice,,}" in
    ""|1|en)    LANG_CODE="en" ;;
    2|de)       LANG_CODE="de" ;;
    3|se|sv)    LANG_CODE="se" ;;
    4|fi)       LANG_CODE="fi" ;;
    5|nl)       LANG_CODE="nl" ;;
    *)
      log_err "Неверный выбор языка: '$lchoice'. Укажите 1-5 или en/de/se/fi/nl."
      exit 1
      ;;
  esac
  return 0
}

prompt_auto_mode() {
  if [[ -n "$AUTO_MODE" ]]; then
    case "$AUTO_MODE" in
      1|refresh) AUTO_MODE="refresh" ;;
      2|full)    AUTO_MODE="full" ;;
      *)
        log_err "Unknown --mode '$AUTO_MODE'. Use 'refresh' or 'full'."
        exit 1
        ;;
    esac
    return 0
  fi

  if [[ ! -t 1 || ! -r /dev/tty ]]; then
    AUTO_MODE="refresh"
    return 0
  fi

  printf "\n" >/dev/tty
  printf "${C_YEL}1. Refresh hashes${C_RST} ${C_GRY}(Рекомендуется: тот же сайт/бренд, каждый день новые хэши, пути ассетов, DOM и favhash)${C_RST}\n" >/dev/tty
  printf "${C_YEL}2. Full reroll${C_RST}    ${C_GRY}(каждый день полностью новый случайный шаблон, бренд, палитра и хэши)${C_RST}\n" >/dev/tty
  printf "\n${C_GRN}[?] Выберите режим обновления в 07:00 МСК (1-2, Enter = 1): ${C_RST}" >/dev/tty

  local mchoice=""
  if ! IFS= read -r mchoice </dev/tty; then
    mchoice=""
  fi
  mchoice="$(printf '%s' "$mchoice" | tr -d ' \r\n')"
  if [[ -z "$mchoice" || "$mchoice" == "1" || "$mchoice" == "refresh" ]]; then
    AUTO_MODE="refresh"
  elif [[ "$mchoice" == "2" || "$mchoice" == "full" ]]; then
    AUTO_MODE="full"
  else
    log_err "Неверный выбор режима: '$mchoice'. Укажите 1 или 2."
    exit 1
  fi
  return 0
}

detect_dignezzz() {
  DETECTED_STACK="dignezzz"

  if docker_has_container "nginx-selfsteal" || [[ -d "/opt/nginx-selfsteal" ]]; then
    if docker_has_container "nginx-selfsteal"; then
      DETECTED_CONTAINER="nginx-selfsteal"
      local m
      m="$(docker_mount_webroot "nginx-selfsteal")"
      if [[ -n "$m" && -d "$m" ]]; then
        DETECTED_WEBROOT="$m"
      fi
    fi
    if [[ -f "/opt/nginx-selfsteal/docker-compose.yml" ]]; then
      DETECTED_COMPOSE="/opt/nginx-selfsteal/docker-compose.yml"
    fi
    if [[ -z "$DETECTED_WEBROOT" ]]; then
      DETECTED_WEBROOT="/opt/nginx-selfsteal/html"
    fi
    local dom
    dom="$(read_env_domain "/opt/nginx-selfsteal/.env")"
    if [[ -n "$dom" ]]; then
      DETECTED_DOMAIN="$dom"
    fi
    return 0
  fi

  if docker_has_container "caddy-selfsteal" || [[ -d "/opt/caddy" ]]; then
    if docker_has_container "caddy-selfsteal"; then
      DETECTED_CONTAINER="caddy-selfsteal"
      local m
      m="$(docker_mount_webroot "caddy-selfsteal")"
      if [[ -n "$m" && -d "$m" ]]; then
        DETECTED_WEBROOT="$m"
      fi
    fi
    if [[ -f "/opt/caddy/docker-compose.yml" ]]; then
      DETECTED_COMPOSE="/opt/caddy/docker-compose.yml"
    fi
    if [[ -z "$DETECTED_WEBROOT" ]]; then
      DETECTED_WEBROOT="/opt/caddy/html"
    fi
    local dom
    dom="$(read_env_domain "/opt/caddy/.env")"
    if [[ -n "$dom" ]]; then
      DETECTED_DOMAIN="$dom"
    fi
    return 0
  fi

  return 1
}

detect_mrvibecodic() {
  DETECTED_STACK="mrvibecodic"

  if docker_has_container "remnawave-nginx"; then
    DETECTED_CONTAINER="remnawave-nginx"
    local m
    m="$(docker_mount_webroot "remnawave-nginx")"
    if [[ -n "$m" && -d "$m" ]]; then
      DETECTED_WEBROOT="$m"
    fi
  elif docker_has_container "caddy-remnawave"; then
    DETECTED_CONTAINER="caddy-remnawave"
    local m
    m="$(docker_mount_webroot "caddy-remnawave")"
    if [[ -n "$m" && -d "$m" ]]; then
      DETECTED_WEBROOT="$m"
    fi
  fi

  if [[ -z "$DETECTED_WEBROOT" ]]; then
    DETECTED_WEBROOT="/var/www/html"
  fi

  local conf dom
  for conf in "/opt/remnanode/nginx.conf" "/opt/remnawave/nginx.conf"; do
    dom="$(read_nginx_conf_domain "$conf")"
    if [[ -n "$dom" ]]; then
      DETECTED_DOMAIN="$dom"
      break
    fi
  done

  return 0
}

detect_environment() {
  case "${STACK_MODE:-auto}" in
    1|dignezzz|DigneZzZ)
      if ! detect_dignezzz; then
        log_warn "Контейнеры DigneZzZ (nginx-selfsteal / caddy-selfsteal) не найдены — использую /opt/nginx-selfsteal/html."
        DETECTED_STACK="dignezzz"
        DETECTED_WEBROOT="/opt/nginx-selfsteal/html"
      fi
      ;;
    2|mrvibecodic|Mrvibecodic|better)
      detect_mrvibecodic
      ;;
    *)
      if ! detect_dignezzz; then
        if docker_has_container "remnawave-nginx" || docker_has_container "caddy-remnawave" || [[ -f "/opt/remnanode/nginx.conf" ]]; then
          detect_mrvibecodic
        else
          DETECTED_STACK="auto"
          local p
          for p in "/opt/nginx-selfsteal/html" "/opt/caddy/html" "/var/www/html" "/opt/remnanode/html" "/var/www/site"; do
            if [[ -d "$p" ]]; then
              DETECTED_WEBROOT="$p"
              break
            fi
          done
        fi
      fi
      ;;
  esac

  if [[ -z "$DETECTED_CONTAINER" && -z "$DETECTED_COMPOSE" ]] && command -v systemctl >/dev/null 2>&1; then
    if systemctl is-active --quiet nginx 2>/dev/null; then
      DETECTED_SYSTEMD="nginx"
    elif systemctl is-active --quiet caddy 2>/dev/null; then
      DETECTED_SYSTEMD="caddy"
    fi
  fi

  if [[ -n "$CUSTOM_DOMAIN" ]]; then
    DETECTED_DOMAIN="$CUSTOM_DOMAIN"
  fi
  if [[ -n "$CUSTOM_DIR" ]]; then
    DETECTED_WEBROOT="$CUSTOM_DIR"
  fi
  return 0
}

validate_webroot() {
  local dir="$1"
  if [[ -z "$dir" ]]; then
    log_err "Could not auto-detect selfsteal HTML directory. Pass --dir /opt/nginx-selfsteal/html (or /var/www/html)."
    exit 1
  fi
  case "$dir" in
    /|/opt|/var|/var/www|/etc|/root|/home|/usr|/bin|/tmp)
      log_err "Refusing unsafe webroot path: $dir"
      exit 1
      ;;
  esac
  if [[ "$dir" != /* ]]; then
    log_err "Webroot must be an absolute path: $dir"
    exit 1
  fi
}

deploy_files() {
  local staged="$1"
  local target="$2"
  mkdir -p "$target"

  # Remove old website files while strictly preserving .well-known for ACME HTTP-01
  find "$target" -mindepth 1 -maxdepth 1 ! -name '.well-known' -exec rm -rf {} +
  cp -a "$staged/." "$target/"
  chmod -R a+rX "$target"
}

restart_selfsteal() {
  if [[ "$NO_RESTART" -eq 1 ]]; then
    log_info "Skipping service restart (--no-restart)."
    return 0
  fi

  # Graceful nginx reload first (zero downtime, never touches remnanode)
  if [[ -n "$DETECTED_CONTAINER" && "$DETECTED_CONTAINER" == *nginx* ]] && command -v docker >/dev/null 2>&1; then
    if docker exec "$DETECTED_CONTAINER" nginx -s reload >/dev/null 2>&1; then
      log_ok "Container ${DETECTED_CONTAINER} reloaded gracefully (zero downtime)."
      return 0
    fi
  fi

  # For Mrvibecodic: restart ONLY the web container (never touch remnanode VPN sessions)
  if [[ "$DETECTED_STACK" == "mrvibecodic" && -n "$DETECTED_CONTAINER" ]] && command -v docker >/dev/null 2>&1; then
    log_info "Restarting container: ${DETECTED_CONTAINER} (remnanode untouched)..."
    docker restart "$DETECTED_CONTAINER" >/dev/null
    log_ok "Container ${DETECTED_CONTAINER} restarted."
    return 0
  fi

  if [[ -n "$DETECTED_COMPOSE" ]] && command -v docker >/dev/null 2>&1; then
    log_info "Restarting selfsteal via docker compose (${DETECTED_COMPOSE})..."
    if docker compose -f "$DETECTED_COMPOSE" restart >/dev/null 2>&1; then
      log_ok "Selfsteal restarted (docker compose)."
      return 0
    fi
  fi

  if [[ -n "$DETECTED_CONTAINER" ]] && command -v docker >/dev/null 2>&1; then
    log_info "Restarting container: ${DETECTED_CONTAINER}..."
    docker restart "$DETECTED_CONTAINER" >/dev/null
    log_ok "Container ${DETECTED_CONTAINER} restarted."
    return 0
  fi

  if [[ -n "$DETECTED_SYSTEMD" ]]; then
    log_info "Reloading systemd service: ${DETECTED_SYSTEMD}..."
    systemctl reload "$DETECTED_SYSTEMD" || systemctl restart "$DETECTED_SYSTEMD"
    log_ok "Service ${DETECTED_SYSTEMD} reloaded."
    return 0
  fi

  log_warn "No selfsteal container/service detected to restart; static files were updated on disk."
  return 0
}

LAST_SUMMARY=""

run_deploy() {
  local tpl="$1"
  local keep_brand="${2:-}"
  local keep_pal="${3:--1}"

  local staged="$TMP_DIR/staged"
  local py_args=(
    "$KIT_DIR/uniquify.py"
    --templates-dir "$KIT_DIR/templates"
    --out "$staged"
    --template "$tpl"
    --lang "${LANG_CODE:-en}"
  )
  if [[ -n "$DETECTED_DOMAIN" ]]; then
    py_args+=(--domain "$DETECTED_DOMAIN")
  fi
  if [[ -n "$keep_brand" ]]; then
    py_args+=(--keep-brand "$keep_brand")
  fi
  if [[ "$keep_pal" =~ ^[0-9]+$ ]]; then
    py_args+=(--keep-palette-idx "$keep_pal")
  fi

  log_info "Selecting & uniquely mutating template (${tpl})..."
  LAST_SUMMARY="$(python3 "${py_args[@]}")"

  deploy_files "$staged" "$DETECTED_WEBROOT"
  log_ok "Deployed uniquely mutated site into: ${DETECTED_WEBROOT}"

  restart_selfsteal
  return 0
}

summary_field() {
  local key="$1"
  printf '%s\n' "$LAST_SUMMARY" | awk -F= -v k="$key" '$1==k{print substr($0, length(k)+2); exit}'
}

print_summary() {
  local s_tpl s_brand s_lang s_asset s_idx s_ico s_mmh3 s_scope s_acc stack_lbl
  s_tpl="$(summary_field template)"
  s_brand="$(summary_field brand)"
  s_lang="$(summary_field lang)"
  s_asset="$(summary_field asset_dir)"
  s_idx="$(summary_field index_sha256)"
  s_ico="$(summary_field favicon_sha256)"
  s_mmh3="$(summary_field favicon_mmh3)"
  s_scope="$(summary_field scope_attr)"
  s_acc="$(summary_field accent)"

  case "${DETECTED_STACK:-auto}" in
    dignezzz)    stack_lbl="DigneZzZ/remnawave-scripts" ;;
    mrvibecodic) stack_lbl="Mrvibecodic/better-remnawave-reverse-proxy" ;;
    *)           stack_lbl="Auto" ;;
  esac

  printf "\n${C_GRN}============================================================${C_RST}\n"
  printf "${C_GRN}  Selfsteal Deployed & Uniquified Successfully${C_RST}\n"
  printf "${C_GRN}============================================================${C_RST}\n"
  printf "  Stack          : %s\n" "$stack_lbl"
  printf "  Container      : %s\n" "${DETECTED_CONTAINER:-${DETECTED_SYSTEMD:-(none)}}"
  printf "  Template       : %s\n" "$s_tpl"
  printf "  Mutated Brand  : %s\n" "$s_brand"
  printf "  Language       : %s\n" "${s_lang:-EN (en_US)}"
  printf "  Accent Color   : %s\n" "$s_acc"
  printf "  Domain         : %s\n" "${DETECTED_DOMAIN:-(not detected)}"
  printf "  Webroot        : %s\n" "$DETECTED_WEBROOT"
  printf "  Asset Path     : /%s/\n" "$s_asset"
  printf "  DOM Scope Attr : %s\n" "$s_scope"
  printf "  index.html SHA : %s...\n" "$s_idx"
  printf "  favicon SHA256 : %s...\n" "$s_ico"
  printf "  Shodan favhash : %s\n" "$s_mmh3"
  printf "${C_DIM}  (.well-known preserved; re-run '@ reroll' anytime for new hashes)${C_RST}\n\n"
}

save_state_conf() {
  local mode="$1"
  local s_tpl s_brand s_pal
  s_tpl="$(summary_field template)"
  s_brand="$(summary_field brand)"
  s_pal="$(summary_field palette_idx)"

  cat > "$STATE_CONF" <<EOF
SAVED_STACK=$(printf '%q' "${DETECTED_STACK:-auto}")
SAVED_WEBROOT=$(printf '%q' "$DETECTED_WEBROOT")
SAVED_DOMAIN=$(printf '%q' "$DETECTED_DOMAIN")
SAVED_LANG=$(printf '%q' "${LANG_CODE:-en}")
SAVED_MODE=$(printf '%q' "$mode")
SAVED_TEMPLATE=$(printf '%q' "$s_tpl")
SAVED_BRAND=$(printf '%q' "$s_brand")
SAVED_PALETTE_IDX=$(printf '%q' "${s_pal:--1}")
EOF
  chmod 600 "$STATE_CONF"
}

install_local_kit() {
  mkdir -p "$LOCAL_KIT_DIR"
  find "$LOCAL_KIT_DIR" -mindepth 1 -maxdepth 1 -exec rm -rf {} +
  cp -a "$KIT_DIR/uniquify.py" "$LOCAL_KIT_DIR/uniquify.py"
  cp -a "$KIT_DIR/templates" "$LOCAL_KIT_DIR/templates"
  if [[ -f "$KIT_DIR/i18n.json" ]]; then
    cp -a "$KIT_DIR/i18n.json" "$LOCAL_KIT_DIR/i18n.json"
  fi
  if [[ -f "$KIT_DIR/selfsteal-deploy.sh" ]]; then
    cp -a "$KIT_DIR/selfsteal-deploy.sh" "$LOCAL_KIT_DIR/selfsteal-deploy.sh"
  elif [[ -f "${BASH_SOURCE[0]:-}" ]]; then
    cp -a "${BASH_SOURCE[0]}" "$LOCAL_KIT_DIR/selfsteal-deploy.sh"
  else
    log_err "Could not locate selfsteal-deploy.sh to cache locally."
    exit 1
  fi
  chmod +x "$LOCAL_KIT_DIR/selfsteal-deploy.sh" "$LOCAL_KIT_DIR/uniquify.py"
}

cmd_auto_enable() {
  if ! command -v systemctl >/dev/null 2>&1; then
    log_err "systemd (systemctl) is required for auto-enable."
    exit 1
  fi

  prompt_stack_choice
  prompt_lang_choice
  prompt_auto_mode
  detect_environment
  validate_webroot "$DETECTED_WEBROOT"

  install_local_kit
  log_ok "Cached kit locally in ${LOCAL_KIT_DIR} (runs 100% offline, no GitHub dependency)."

  run_deploy "$TEMPLATE_ARG"
  save_state_conf "$AUTO_MODE"
  print_summary

  cat > "$SERVICE_FILE" <<EOF
[Unit]
Description=Daily selfsteal hash reroll
After=network.target docker.service

[Service]
Type=oneshot
ExecStart=${LOCAL_KIT_DIR}/selfsteal-deploy.sh @ run-scheduled
EOF

  cat > "$TIMER_FILE" <<EOF
[Unit]
Description=Run daily selfsteal hash reroll at 04:00 UTC (07:00 UTC+3)

[Timer]
OnCalendar=*-*-* 04:00:00 UTC
RandomizedDelaySec=15m
Persistent=true

[Install]
WantedBy=timers.target
EOF

  systemctl daemon-reload
  systemctl enable --now "${SERVICE_NAME}.timer"
  log_ok "Daily auto-reroll enabled (mode: ${AUTO_MODE}, schedule: 04:00 UTC / 07:00 UTC+3 +0..15m)."
  printf "\n${C_CYN}Next scheduled run:${C_RST}\n"
  systemctl list-timers --no-pager "${SERVICE_NAME}.timer" || true
  printf "\n"
  return 0
}

cmd_run_scheduled() {
  if [[ ! -f "$STATE_CONF" ]]; then
    log_err "State config not found: $STATE_CONF. Run '@ auto-enable' first."
    exit 1
  fi

  # shellcheck disable=SC1090
  source "$STATE_CONF"

  STACK_MODE="${SAVED_STACK:-auto}"
  CUSTOM_DIR="${SAVED_WEBROOT:-}"
  CUSTOM_DOMAIN="${SAVED_DOMAIN:-}"
  LANG_CODE="${SAVED_LANG:-en}"
  local mode="${SAVED_MODE:-refresh}"

  detect_environment
  validate_webroot "$DETECTED_WEBROOT"

  if [[ "$mode" == "refresh" && -n "${SAVED_TEMPLATE:-}" ]]; then
    run_deploy "$SAVED_TEMPLATE" "${SAVED_BRAND:-}" "${SAVED_PALETTE_IDX:--1}"
  else
    run_deploy "random"
  fi
  save_state_conf "$mode"
  print_summary
  return 0
}

cmd_auto_status() {
  if ! command -v systemctl >/dev/null 2>&1; then
    log_err "systemd (systemctl) not found."
    exit 1
  fi
  printf "${C_CYN}=== Timer status ===${C_RST}\n"
  systemctl list-timers --all --no-pager "${SERVICE_NAME}.timer" || true
  printf "\n${C_CYN}=== Saved config (%s) ===${C_RST}\n" "$STATE_CONF"
  if [[ -f "$STATE_CONF" ]]; then
    cat "$STATE_CONF"
  else
    printf "(not configured)\n"
  fi
  printf "\n${C_CYN}=== Last logs ===${C_RST}\n"
  journalctl -u "${SERVICE_NAME}.service" -n 20 --no-pager || true
  return 0
}

cmd_auto_disable() {
  if command -v systemctl >/dev/null 2>&1; then
    systemctl disable --now "${SERVICE_NAME}.timer" >/dev/null 2>&1 || true
    rm -f "$SERVICE_FILE" "$TIMER_FILE"
    systemctl daemon-reload
  fi
  rm -rf "$LOCAL_KIT_DIR" "$STATE_CONF"
  log_ok "Daily auto-reroll disabled and removed."
  return 0
}

prompt_continue_on_err() {
  local step_name="$1"
  log_warn "Шаг «${step_name}» завершился с ненулевым кодом."
  if [[ -t 1 && -r /dev/tty ]]; then
    local ans=""
    printf "${C_YEL}[?] Продолжить к следующему шагу? [y/N]: ${C_RST}" >/dev/tty
    IFS= read -r ans </dev/tty || ans="n"
    case "${ans,,}" in
      y|yes|д|да) return 0 ;;
      *) exit 1 ;;
    esac
  fi
  exit 1
}

cmd_hysteria2_setup() {
  if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
    log_err "Запустите скрипт от root (sudo)."
    exit 1
  fi

  if ! command -v curl >/dev/null 2>&1; then
    log_err "curl is required."
    exit 1
  fi

  printf "\n${C_BGRN}=== Мастер установки: Сервер Hysteria2 ===${C_RST}\n" >/dev/tty
  printf "${C_GRY}Шаги: 1) remnanode.sh → 2) selfsteal.sh (Nginx) → 3) UFW → 4) docker-compose SSL → 5) Заглушка${C_RST}\n\n" >/dev/tty

  # Ask panel IP up front (never hardcoded in public repo)
  local panel_ip="${PANEL_IP:-}"
  while [[ -z "$panel_ip" ]]; do
    if [[ ! -t 1 || ! -r /dev/tty ]]; then
      log_err "PANEL_IP не задан. Передайте PANEL_IP=x.x.x.x перед запуском."
      exit 1
    fi
    printf "${C_GRN}[?] Введите IP панели Remnawave (для правила UFW): ${C_RST}" >/dev/tty
    IFS= read -r panel_ip </dev/tty || panel_ip=""
    panel_ip="$(printf '%s' "$panel_ip" | tr -d ' \r\n')"
    if [[ ! "$panel_ip" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ ]]; then
      log_warn "Некорректный IPv4 адрес: '$panel_ip'. Попробуйте ещё раз."
      panel_ip=""
    fi
  done

  # Step 1: DigneZzZ remnanode.sh
  printf "\n${C_BGRN}--- [1/4] Установка RemnaNode (DigneZzZ/remnanode.sh) ---${C_RST}\n" >/dev/tty
  local remna_script="$TMP_DIR/dignezzz-remnanode.sh"
  if ! curl -fsSL "https://github.com/DigneZzZ/remnawave-scripts/raw/main/remnanode.sh" -o "$remna_script"; then
    log_err "Не удалось скачать DigneZzZ/remnanode.sh"
    exit 1
  fi
  chmod +x "$remna_script"
  if ! bash "$remna_script" @ install </dev/tty; then
    prompt_continue_on_err "DigneZzZ remnanode.sh"
  fi
  log_ok "Шаг 1/4 (RemnaNode) завершён."

  # Step 2: DigneZzZ selfsteal.sh
  printf "\n${C_BGRN}--- [2/4] Установка Selfsteal (DigneZzZ/selfsteal.sh — выберите Nginx) ---${C_RST}\n" >/dev/tty
  local ss_script="$TMP_DIR/dignezzz-selfsteal.sh"
  if ! curl -fsSL "https://github.com/DigneZzZ/remnawave-scripts/raw/main/selfsteal.sh" -o "$ss_script"; then
    log_err "Не удалось скачать DigneZzZ/selfsteal.sh"
    exit 1
  fi
  chmod +x "$ss_script"
  if ! bash "$ss_script" @ install </dev/tty; then
    prompt_continue_on_err "DigneZzZ selfsteal.sh"
  fi
  log_ok "Шаг 2/4 (Selfsteal) завершён."

  # Step 3: UFW firewall rules
  printf "\n${C_BGRN}--- [3/4] Настройка фаервола UFW ---${C_RST}\n" >/dev/tty
  if ! command -v ufw >/dev/null 2>&1; then
    log_info "UFW не найден — устанавливаю ufw..."
    apt-get update -qq && apt-get install -y -qq ufw
  fi

  local detected_port="3000"
  if [[ -f "/opt/remnanode/.env" ]]; then
    local env_port
    env_port="$(grep -E '^NODE_PORT=' /opt/remnanode/.env 2>/dev/null | head -n 1 | cut -d'=' -f2- | tr -d "\"' \r" || true)"
    if [[ "$env_port" =~ ^[0-9]+$ ]]; then
      detected_port="$env_port"
    fi
  fi

  local panel_port="${PANEL_PORT:-}"
  if [[ -z "$panel_port" ]]; then
    if [[ -t 1 && -r /dev/tty ]]; then
      printf "${C_GRN}[?] Порт ноды для UFW (Enter = %s): ${C_RST}" "$detected_port" >/dev/tty
      IFS= read -r panel_port </dev/tty || panel_port=""
      panel_port="$(printf '%s' "$panel_port" | tr -d ' \r\n')"
    fi
    if [[ -z "$panel_port" ]]; then
      panel_port="$detected_port"
    fi
  fi

  ufw --force enable
  ufw allow 22/tcp
  ufw allow 80/tcp
  ufw allow 443/tcp
  ufw allow 443/udp

  # Remove any old open/deny rules for $panel_port cleanly
  ufw delete allow "${panel_port}/tcp" 2>/dev/null || true
  ufw delete deny "${panel_port}/tcp" 2>/dev/null || true
  ufw delete deny "${panel_port}" 2>/dev/null || true

  # Allow ONLY panel IP, then deny everyone else
  ufw allow from "$panel_ip" to any port "$panel_port" proto tcp comment 'Remnawave Panel'
  ufw deny "${panel_port}/tcp"
  ufw reload
  ufw status numbered
  log_ok "Шаг 3/4 (UFW: 22/80/443 TCP+UDP, порт ${panel_port} только для ${panel_ip}) завершён."

  # Step 4: Mount SSL + HTML + /dev/shm into /opt/remnanode/docker-compose.yml and recreate container
  printf "\n${C_BGRN}--- [4/4] Обновление /opt/remnanode/docker-compose.yml и перезапуск RemnaNode ---${C_RST}\n" >/dev/tty
  if [[ ! -d "/opt/remnanode" ]]; then
    log_err "Директория /opt/remnanode не найдена. Проверьте, что шаг 1 (remnanode.sh) прошёл успешно."
    exit 1
  fi

  if [[ -f "/opt/remnanode/docker-compose.yml" ]]; then
    cp -a /opt/remnanode/docker-compose.yml "/opt/remnanode/docker-compose.yml.bak.$(date +%Y%m%d_%H%M%S)"
  fi

  cat << 'EOF' > /opt/remnanode/docker-compose.yml
services:
  remnanode:
    container_name: remnanode
    hostname: remnanode
    image: ghcr.io/remnawave/node:latest
    env_file:
      - .env
    network_mode: host
    restart: always
    cap_add:
      - NET_ADMIN
    ulimits:
      nofile:
        soft: 1048576
        hard: 1048576
    volumes:
      - /opt/nginx-selfsteal/ssl:/ssl:ro
      - /opt/nginx-selfsteal/html:/var/www/html:ro
      - /dev/shm:/dev/shm
EOF

  (cd /opt/remnanode && docker compose down && docker compose up -d)
  log_ok "Шаг 4/4: remnanode пересоздан с томами /ssl:ro, /var/www/html:ro и /dev/shm."

  if [[ -f "/opt/nginx-selfsteal/ssl/fullchain.crt" && -f "/opt/nginx-selfsteal/ssl/private.key" ]]; then
    log_ok "Сертификаты для Hysteria2 найдены: /ssl/fullchain.crt и /ssl/private.key (внутри контейнера)."
  else
    log_warn "Файлы /opt/nginx-selfsteal/ssl/{fullchain.crt,private.key} пока не обнаружены — проверьте, что в selfsteal.sh выбран Nginx и сертификат выпущен."
  fi

  # Optional step 5: deploy uniquely mutated selfsteal template & enable daily auto-reroll right away
  if [[ -t 1 && -r /dev/tty ]]; then
    local ans_tpl=""
    printf "\n${C_GRN}[?] Установить сейчас случайную уникализированную заглушку (EN/DE/SE/FI/NL)? [Y/n]: ${C_RST}" >/dev/tty
    IFS= read -r ans_tpl </dev/tty || ans_tpl="y"
    ans_tpl="$(printf '%s' "$ans_tpl" | tr -d ' \r\n')"
    if [[ -z "$ans_tpl" || "${ans_tpl,,}" == "y" || "${ans_tpl,,}" == "yes" || "${ans_tpl,,}" == "д" || "${ans_tpl,,}" == "да" ]]; then
      STACK_MODE="dignezzz"
      prompt_lang_choice

      local ans_auto=""
      printf "\n${C_GRN}[?] Включить сразу ежедневный авто-реролл хэшей в 07:00 МСК? [Y/n]: ${C_RST}" >/dev/tty
      IFS= read -r ans_auto </dev/tty || ans_auto="y"
      ans_auto="$(printf '%s' "$ans_auto" | tr -d ' \r\n')"

      check_prereqs
      acquire_kit

      if [[ -z "$ans_auto" || "${ans_auto,,}" == "y" || "${ans_auto,,}" == "yes" || "${ans_auto,,}" == "д" || "${ans_auto,,}" == "да" ]]; then
        prompt_auto_mode
        cmd_auto_enable
      else
        detect_environment
        validate_webroot "$DETECTED_WEBROOT"
        run_deploy "random"
        print_summary
      fi
    fi
  fi

  local final_domain="${DETECTED_DOMAIN:-}"
  if [[ -z "$final_domain" ]]; then
    final_domain="$(read_env_domain "/opt/nginx-selfsteal/.env")"
  fi
  if [[ -z "$final_domain" ]]; then
    final_domain="$(read_env_domain "/opt/caddy/.env")"
  fi

  local short_id=""
  if command -v openssl >/dev/null 2>&1; then
    short_id="$(openssl rand -hex 8 2>/dev/null || true)"
  elif command -v python3 >/dev/null 2>&1; then
    short_id="$(python3 -c 'import secrets; print(secrets.token_hex(8))' 2>/dev/null || true)"
  fi

  local server_ip=""
  server_ip="$(curl -fsS -4 --max-time 4 https://api.ipify.org 2>/dev/null || true)"

  local x25519_out="" priv_key="" pub_key=""
  if docker_has_container "remnanode"; then
    x25519_out="$(docker exec remnanode xray x25519 2>/dev/null || true)"
    if [[ -n "$x25519_out" ]]; then
      priv_key="$(printf '%s\n' "$x25519_out" | grep -iE '^private ?key:' | head -n 1 | sed -E 's/^[^:]+:[[:space:]]*//' | tr -d '\r' || true)"
      pub_key="$(printf '%s\n' "$x25519_out" | grep -iE '^(public ?key|password):' | head -n 1 | sed -E 's/^[^:]+:[[:space:]]*//' | tr -d '\r' || true)"
    fi
  fi

  printf "\n${C_BGRN}============================================================${C_RST}\n"
  printf "${C_BGRN}  Сервер Hysteria2 готов! Данные для панели Remnawave${C_RST}\n"
  printf "${C_BGRN}============================================================${C_RST}\n"
  printf "  ${C_YEL}Selfsteal домен${C_RST} : %s\n" "${final_domain:-(не найден)}"
  if [[ -n "$server_ip" ]]; then
    printf "  ${C_YEL}IP сервера     ${C_RST} : %s\n" "$server_ip"
  fi
  printf "  ${C_YEL}Порт ноды      ${C_RST} : %s\n" "${panel_port:-3000}"
  printf "  ${C_YEL}Short ID       ${C_RST} : %s\n" "${short_id:-(не сгенерирован)}"
  if [[ -n "$priv_key" ]]; then
    printf "  ${C_YEL}Private Key    ${C_RST} : %s\n" "$priv_key"
  fi
  if [[ -n "$pub_key" ]]; then
    printf "  ${C_YEL}Public Key     ${C_RST} : %s\n" "$pub_key"
  fi
  printf "${C_GRY}------------------------------------------------------------${C_RST}\n"
  printf "  ${C_CYN}HY2 Certificate${C_RST} : /ssl/fullchain.crt\n"
  printf "  ${C_CYN}HY2 Key        ${C_RST} : /ssl/private.key\n"
  printf "  ${C_CYN}HY2 Masquerade ${C_RST} : /var/www/html\n"
  printf "  ${C_CYN}Reality Target ${C_RST} : /dev/shm/nginx.sock\n"
  printf "${C_BGRN}============================================================${C_RST}\n\n"
  return 0
}

main() {
  # Show unified styled interactive menu when run without explicit action/stack/template on TTY
  if [[ -t 1 && -r /dev/tty && -z "$STACK_MODE" && -z "$CUSTOM_DIR" && "$TEMPLATE_EXPLICIT" -eq 0 ]]; then
    if [[ -z "$ACTION" || "$ACTION" == "install" ]]; then
      show_main_menu
    fi
  fi

  if [[ -z "$ACTION" ]]; then
    ACTION="install"
  fi

  if [[ "$ACTION" == "auto-status" ]]; then
    cmd_auto_status
    exit 0
  fi
  if [[ "$ACTION" == "auto-disable" ]]; then
    cmd_auto_disable
    exit 0
  fi
  if [[ "$ACTION" == "hysteria2" ]]; then
    cmd_hysteria2_setup
    exit 0
  fi

  # Ask stack/language/mode up front before downloading archive for snappy UX
  if [[ "$ACTION" == "install" || "$ACTION" == "reroll" ]]; then
    prompt_stack_choice
    prompt_lang_choice
  elif [[ "$ACTION" == "auto-enable" ]]; then
    prompt_stack_choice
    prompt_lang_choice
    prompt_auto_mode
  fi

  check_prereqs
  acquire_kit

  if [[ "$ACTION" == "list" ]]; then
    log_info "Available templates:"
    python3 "$KIT_DIR/uniquify.py" --templates-dir "$KIT_DIR/templates" --list
    exit 0
  fi

  if [[ "$ACTION" == "auto-enable" ]]; then
    cmd_auto_enable
    exit 0
  fi

  if [[ "$ACTION" == "run-scheduled" ]]; then
    cmd_run_scheduled
    exit 0
  fi

  prompt_stack_choice
  prompt_lang_choice
  detect_environment
  validate_webroot "$DETECTED_WEBROOT"

  run_deploy "$TEMPLATE_ARG"
  print_summary

  if [[ -f "/opt/caddy/Caddyfile" ]] && ! grep -qi "Strict-Transport-Security" /opt/caddy/Caddyfile; then
    log_warn "Note: Strict-Transport-Security (HSTS) is not set in /opt/caddy/Caddyfile."
  fi
  return 0
}

main "$@"
