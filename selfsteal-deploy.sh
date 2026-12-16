#!/usr/bin/env bash
# ==============================================================================
# selfsteal-deploy.sh — Random & uniquely mutated selfsteal template deployer
# Supports:
#   1) DigneZzZ/remnawave-scripts (Nginx: /opt/nginx-selfsteal/html, Caddy: /opt/caddy/html)
#   2) Mrvibecodic/better-remnawave-reverse-proxy (Nginx/Caddy: /var/www/html)
#
# Usage:
#   bash <(curl -Ls https://github.com/nifoleyarc/static-pages/raw/main/selfsteal-deploy.sh) @ install
#   bash <(curl -Ls https://github.com/nifoleyarc/static-pages/raw/main/selfsteal-deploy.sh) @ install 07
#   bash <(curl -Ls https://github.com/nifoleyarc/static-pages/raw/main/selfsteal-deploy.sh) @ install --stack dignezzz
#   bash <(curl -Ls https://github.com/nifoleyarc/static-pages/raw/main/selfsteal-deploy.sh) @ install --stack mrvibecodic
#   bash <(curl -Ls https://github.com/nifoleyarc/static-pages/raw/main/selfsteal-deploy.sh) @ list
#   bash <(curl -Ls https://github.com/nifoleyarc/static-pages/raw/main/selfsteal-deploy.sh) @ reroll
# ==============================================================================
set -euo pipefail

REPO_SLUG="${SELFSTEAL_REPO:-nifoleyarc/static-pages}"
REPO_BRANCH="${SELFSTEAL_BRANCH:-main}"

C_RED='\033[0;31m'
C_GRN='\033[0;32m'
C_YEL='\033[1;33m'
C_CYN='\033[0;36m'
C_DIM='\033[2m'
C_RST='\033[0m'

log_info() { printf "${C_CYN}[INFO]${C_RST} %s\n" "$*"; }
log_ok()   { printf "${C_GRN}[ OK ]${C_RST} %s\n" "$*"; }
log_warn() { printf "${C_YEL}[WARN]${C_RST} %s\n" "$*"; }
log_err()  { printf "${C_RED}[ERR ]${C_RST} %s\n" "$*" >&2; }

usage() {
  cat <<'EOF'
Usage:
  selfsteal-deploy.sh [@] install [TEMPLATE_ID] [OPTIONS]
  selfsteal-deploy.sh [@] reroll [OPTIONS]
  selfsteal-deploy.sh [@] list

Options:
  --stack TYPE        Skip menu: dignezzz (1) | mrvibecodic (2) | auto
  --dir PATH          Override webroot directory
  --domain DOMAIN     Override domain for canonical/sitemap/robots metadata
  --repo OWNER/REPO   Override GitHub repository slug
  --branch BRANCH     Override git branch (default: main)
  --no-restart        Do not restart Nginx/Caddy container after deployment
  -h, --help          Show this help
EOF
}

ACTION=""
TEMPLATE_ARG="random"
STACK_MODE=""
CUSTOM_DIR=""
CUSTOM_DOMAIN=""
NO_RESTART=0

# Strip optional leading "@" (matches DigneZzZ invocation convention)
if [[ "${1:-}" == "@" ]]; then
  shift
fi

while [[ $# -gt 0 ]]; do
  case "$1" in
    install|reroll|list)
      ACTION="$1"
      shift
      if [[ "$ACTION" == "install" && $# -gt 0 && "${1:-}" != --* ]]; then
        TEMPLATE_ARG="$1"
        shift
      fi
      ;;
    --stack)
      STACK_MODE="${2:-}"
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
        shift
      else
        log_err "Unknown argument: $1"
        usage
        exit 1
      fi
      ;;
  esac
done

if [[ -z "$ACTION" ]]; then
  ACTION="install"
fi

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

prompt_stack_choice() {
  # Skip prompt if --stack or --dir was provided explicitly
  if [[ -n "$STACK_MODE" || -n "$CUSTOM_DIR" ]]; then
    return 0
  fi

  # Detect hint for the user
  local hint=""
  if docker_has_container "nginx-selfsteal" || docker_has_container "caddy-selfsteal" || [[ -d "/opt/nginx-selfsteal" || -d "/opt/caddy" ]]; then
    hint="1"
  elif docker_has_container "remnawave-nginx" || docker_has_container "caddy-remnawave" || [[ -f "/opt/remnanode/nginx.conf" ]]; then
    hint="2"
  fi

  # Non-interactive shell: fall back to auto-detection
  if [[ ! -t 1 || ! -r /dev/tty ]]; then
    STACK_MODE="auto"
    return 0
  fi

  printf "\n${C_CYN}Выберите скрипт, которым установлена нода:${C_RST}\n" >/dev/tty
  printf "  ${C_GRN}1)${C_RST} DigneZzZ/remnawave-scripts          ${C_DIM}(Nginx: /opt/nginx-selfsteal/html | Caddy: /opt/caddy/html)${C_RST}\n" >/dev/tty
  printf "  ${C_GRN}2)${C_RST} Mrvibecodic/better-remnawave-reverse ${C_DIM}(Nginx/Caddy: /var/www/html)${C_RST}\n" >/dev/tty
  if [[ -n "$hint" ]]; then
    printf "Выбор [1-2] ${C_DIM}(Enter = авто: %s)${C_RST}: " "$hint" >/dev/tty
  else
    printf "Выбор [1-2] ${C_DIM}(Enter = автоопределение)${C_RST}: " >/dev/tty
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

detect_dignezzz() {
  DETECTED_STACK="DigneZzZ/remnawave-scripts"

  # Prefer Nginx if present (user's preferred stack), then Caddy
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
  DETECTED_STACK="Mrvibecodic/better-remnawave-reverse-proxy"

  # Prefer Nginx (remnawave-nginx), then Caddy (caddy-remnawave)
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

  # Extract domain from Mrvibecodic nginx.conf (node-only or panel+node)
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
          DETECTED_STACK="Generic / Auto"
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

  # Systemd fallback if no Docker container or compose detected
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

  # For Mrvibecodic: restart ONLY the web container (never touch remnanode VPN sessions)
  if [[ "$DETECTED_STACK" == Mrvibecodic* && -n "$DETECTED_CONTAINER" ]] && command -v docker >/dev/null 2>&1; then
    log_info "Restarting container: ${DETECTED_CONTAINER} (remnanode untouched)..."
    docker restart "$DETECTED_CONTAINER" >/dev/null
    log_ok "Container ${DETECTED_CONTAINER} restarted."
    return 0
  fi

  # For DigneZzZ: dedicated selfsteal compose file or container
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

main() {
  check_prereqs
  acquire_kit

  if [[ "$ACTION" == "list" ]]; then
    log_info "Available templates:"
    python3 "$KIT_DIR/uniquify.py" --templates-dir "$KIT_DIR/templates" --list
    exit 0
  fi

  prompt_stack_choice
  detect_environment
  validate_webroot "$DETECTED_WEBROOT"

  local staged="$TMP_DIR/staged"
  local py_args=(
    "$KIT_DIR/uniquify.py"
    --templates-dir "$KIT_DIR/templates"
    --out "$staged"
    --template "$TEMPLATE_ARG"
  )
  if [[ -n "$DETECTED_DOMAIN" ]]; then
    py_args+=(--domain "$DETECTED_DOMAIN")
  fi

  log_info "Selecting & uniquely mutating template (${TEMPLATE_ARG})..."
  local summary
  summary="$(python3 "${py_args[@]}")"

  deploy_files "$staged" "$DETECTED_WEBROOT"
  log_ok "Deployed uniquely mutated site into: ${DETECTED_WEBROOT}"

  restart_selfsteal

  local s_tpl s_brand s_asset s_idx s_ico s_mmh3 s_scope s_acc
  s_tpl="$(echo "$summary" | awk -F= '$1=="template"{print $2}')"
  s_brand="$(echo "$summary" | awk -F= '$1=="brand"{print $2}')"
  s_asset="$(echo "$summary" | awk -F= '$1=="asset_dir"{print $2}')"
  s_idx="$(echo "$summary" | awk -F= '$1=="index_sha256"{print $2}')"
  s_ico="$(echo "$summary" | awk -F= '$1=="favicon_sha256"{print $2}')"
  s_mmh3="$(echo "$summary" | awk -F= '$1=="favicon_mmh3"{print $2}')"
  s_scope="$(echo "$summary" | awk -F= '$1=="scope_attr"{print $2}')"
  s_acc="$(echo "$summary" | awk -F= '$1=="accent"{print $2}')"

  printf "\n${C_GRN}============================================================${C_RST}\n"
  printf "${C_GRN}  Selfsteal Deployed & Uniquified Successfully${C_RST}\n"
  printf "${C_GRN}============================================================${C_RST}\n"
  printf "  Stack          : %s\n" "${DETECTED_STACK:-Auto}"
  printf "  Container      : %s\n" "${DETECTED_CONTAINER:-${DETECTED_SYSTEMD:-(none)}}"
  printf "  Template       : %s\n" "$s_tpl"
  printf "  Mutated Brand  : %s\n" "$s_brand"
  printf "  Accent Color   : %s\n" "$s_acc"
  printf "  Domain         : %s\n" "${DETECTED_DOMAIN:-(not detected)}"
  printf "  Webroot        : %s\n" "$DETECTED_WEBROOT"
  printf "  Asset Path     : /%s/\n" "$s_asset"
  printf "  DOM Scope Attr : %s\n" "$s_scope"
  printf "  index.html SHA : %s...\n" "$s_idx"
  printf "  favicon SHA256 : %s...\n" "$s_ico"
  printf "  Shodan favhash : %s\n" "$s_mmh3"
  printf "${C_DIM}  (.well-known preserved; re-run '@ reroll' anytime for new hashes)${C_RST}\n\n"

  if [[ -f "/opt/caddy/Caddyfile" ]] && ! grep -qi "Strict-Transport-Security" /opt/caddy/Caddyfile; then
    log_warn "Note: Strict-Transport-Security (HSTS) is not set in /opt/caddy/Caddyfile."
  fi
  return 0
}

main "$@"
