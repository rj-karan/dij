#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
project_dir=$(pwd -P)
models_dir="$project_dir/detector/models"
model_release="$models_dir/cachyos-colab-v1"
python_bin="$project_dir/.venv/bin/python"
release_url=https://github.com/rj-karan/dij/releases/download/colab-checkpoints-v1
model_zip=DeepFakeShield_Colab_Checkpoints_2026-12-11.zip
example_zip=DeepFakeShield_AI_Examples.zip
model_sha=a214613ee1780b57f221a04d75e5cbb4fe34fe36fdbebcb12929e969a87f1619
example_sha=abe92c5ba107dcb535f65a9803b6a0964047ccc1fefe75adb4d5d606c5d869f7
app_url=http://127.0.0.1:5173
units=(deepfakeshield-detector.service deepfakeshield-api.service deepfakeshield-web.service)

fail() {
  printf '%s\n' "$*" >&2
  exit 1
}

usage() {
  cat <<'HELP'
Usage  ./cachyos.sh [up|install|start|test|status|logs|stop]

  up       Install, start and test the app (default)
  install  Install dependencies and download the release files
  start    Start the installed app in the background
  test     Upload the bundled image and video through the local website
  status   Show which services are running
  logs     Follow logs from the website, API and detector
  stop     Stop the app
HELP
}

install_host_tools() {
  local missing=()
  command -v uv >/dev/null || missing+=(uv)
  command -v node >/dev/null || missing+=(nodejs)
  command -v npm >/dev/null || missing+=(npm)
  if ! command -v ffmpeg >/dev/null || ! command -v ffprobe >/dev/null; then
    missing+=(ffmpeg)
  fi
  command -v curl >/dev/null || missing+=(curl)
  command -v unzip >/dev/null || missing+=(unzip)
  if (( ${#missing[@]} )); then
    command -v pacman >/dev/null || fail "Install these tools first: ${missing[*]}"
    sudo pacman -S --needed "${missing[@]}"
  fi
}

download_asset() (
  local filename=$1 expected=$2 path="$models_dir/$1" partial
  if [[ ! -f "$path" ]]; then
    partial=$(mktemp "$models_dir/.download.XXXXXX")
    trap 'rm -f -- "$partial"' EXIT
    curl --fail --location --retry 3 --proto '=https' --output "$partial" "$release_url/$filename"
    printf '%s  %s\n' "$expected" "$partial" | sha256sum --check --status ||
      fail "The downloaded ZIP failed its checksum: $filename"
    mv -- "$partial" "$path"
  fi
  printf '%s  %s\n' "$expected" "$path" | sha256sum --check --status ||
    fail "The existing ZIP failed its checksum. Move it aside and rerun install: $path"
)

extract_release() (
  local stage
  [[ ! -e "$model_release" ]] || fail "Move the incomplete release folder aside and rerun install: $model_release"
  stage=$(mktemp -d "$models_dir/.cachyos-release.XXXXXX")
  trap 'rm -rf -- "$stage"' EXIT
  unzip -q "$models_dir/$model_zip" -d "$stage"
  unzip -q "$models_dir/$example_zip" -d "$stage/examples"
  mv -T -- "$stage" "$model_release"
)

release_ready() {
  local kind
  for kind in image video; do
    [[ -s "$model_release/models/$kind/model.safetensors" &&
       -s "$model_release/models/$kind/config.json" &&
       -s "$model_release/models/$kind/preprocessor_config.json" &&
       -s "$model_release/models/$kind/calibration.json" ]] || return 1
  done
  [[ -s "$model_release/examples/images/so-fake-7.jpg" &&
     -s "$model_release/examples/videos/genstate-ai-5a7d016de2.mp4" ]]
}

install_app() {
  local requirements marker dir signature
  install_host_tools
  node -e 'if (+process.versions.node.split(".")[0] < 20) process.exit(1)' ||
    fail 'Install Node.js 20 or later and retry.'

  mkdir -p "$models_dir"
  exec 9>"$models_dir/.cachyos-install.lock"
  flock 9
  download_asset "$model_zip" "$model_sha"
  download_asset "$example_zip" "$example_sha"
  release_ready || extract_release
  release_ready || fail 'The release is missing a model or example file.'

  for dir in server client; do
    signature=$(sha256sum "$dir/package.json" "$dir/package-lock.json")
    marker="$dir/node_modules/.cachyos-lock"
    if [[ ! -f "$marker" ]] || [[ $(<"$marker") != "$signature" ]]; then
      npm ci --prefix "$dir" --include=optional
      printf '%s\n' "$signature" >"$marker"
    fi
  done

  if [[ ! -x "$python_bin" ]]; then
    uv venv --python 3.12 .venv
  fi
  "$python_bin" -c 'import sys; sys.exit(sys.version_info[:2] != (3, 12))' ||
    fail 'The existing .venv uses a different Python. Move it aside and rerun install.'
  requirements=$(sha256sum detector/requirements.txt)
  marker=.venv/.cachyos-requirements
  if [[ ! -f "$marker" ]] || [[ $(<"$marker") != "$requirements" ]]; then
    uv pip install --python "$python_bin" --index-url https://download.pytorch.org/whl/cpu 'torch>=2.6,<3'
    uv pip install --python "$python_bin" -r detector/requirements.txt
    printf '%s\n' "$requirements" >"$marker"
  fi
  flock -u 9
  exec 9>&-
}

check_units() {
  local unit owner
  systemctl --user show-environment >/dev/null 2>&1 ||
    fail 'Run this script from a regular signed-in desktop session with a systemd user manager.'
  for unit in "${units[@]}"; do
    owner=$(systemctl --user show --property=WorkingDirectory --value "$unit")
    [[ -z "$owner" || "$owner" == "$project_dir" ]] ||
      fail "$unit belongs to another checkout at $owner. Stop the app from that checkout first."
  done
}

start_unit() {
  local unit=$1
  shift
  systemctl --user is-active --quiet "$unit" ||
    systemd-run --user --collect --unit="$unit" --working-directory="$project_dir" "$@"
}

start_app() {
  local attempt
  check_units
  [[ -x "$python_bin" && -d client/node_modules/vite && -d server/node_modules/express ]] &&
    release_ready || fail 'Run ./cachyos.sh install before starting the app.'

  start_unit "${units[0]}" --setenv=PORT=8001 --setenv=DETECT_DEVICE=cpu \
    --setenv=OMP_NUM_THREADS=4 --setenv=MKL_NUM_THREADS=4 --setenv=HF_HUB_OFFLINE=1 \
    --setenv="IMAGE_MODEL=$model_release/models/image" \
    --setenv="VIDEO_MODEL=$model_release/models/video" "$python_bin" detector/app.py
  start_unit "${units[1]}" --setenv=DETECTOR_URL=http://127.0.0.1:8001 "$(command -v node)" server/index.js
  start_unit "${units[2]}" "$(command -v node)" client/node_modules/vite/bin/vite.js client \
    --host 127.0.0.1 --port 5173 --strictPort

  for ((attempt = 0; attempt < 30; attempt++)); do
    if systemctl --user is-active --quiet "${units[0]}" &&
       systemctl --user is-active --quiet "${units[1]}" &&
       systemctl --user is-active --quiet "${units[2]}" &&
       curl -fsS --max-time 2 http://127.0.0.1:8001/health >/dev/null 2>&1 &&
       curl -fsS --max-time 2 "$app_url/api/stats" >/dev/null 2>&1; then
      printf 'DeepFake Shield is running at %s\n' "$app_url"
      return
    fi
    sleep 1
  done
  fail 'The app did not become ready. Run ./cachyos.sh logs for details.'
}

test_app() (
  local output
  [[ -x "$python_bin" ]] && release_ready || fail 'Run ./cachyos.sh install before testing.'
  check_units
  for unit in "${units[@]}"; do
    systemctl --user is-active --quiet "$unit" || fail 'Start the app with ./cachyos.sh start before testing.'
  done
  output=$(mktemp -d)
  trap 'rm -rf -- "$output"' EXIT
  curl -fsS --max-time 90 -F "file=@$model_release/examples/images/so-fake-7.jpg" \
    "$app_url/api/analyze/image" >"$output/image.json"
  curl -fsS --max-time 120 -F "file=@$model_release/examples/videos/genstate-ai-5a7d016de2.mp4" \
    "$app_url/api/analyze/video" >"$output/video.json"
  "$python_bin" - "$output" <<'PY'
import json
import math
import sys
from pathlib import Path

output = Path(sys.argv[1])
checks = (("image", "image_classifier", 100.0), ("video", "temporal_video_classifier", 99.05))
for kind, method, expected in checks:
    response = json.loads((output / f"{kind}.json").read_text())
    if (
        response.get("media_type") != kind
        or response.get("method") != method
        or response.get("calibrated") is not True
        or response.get("verdict") != "likely_ai"
        or not math.isclose(response["ai_percentage"], expected, abs_tol=0.5)
    ):
        raise SystemExit(f"{kind.title()} smoke test failed: {response!r}")
    print(f"{kind.title()} smoke test passed ({response['ai_percentage']:.2f}% AI).")
PY
)

case "${1:-up}" in
  up) install_app; start_app; test_app ;;
  install) install_app ;;
  start) start_app ;;
  test) test_app ;;
  status) check_units; systemctl --user status --no-pager "${units[@]}" ;;
  logs) check_units; journalctl --user -f -u "${units[0]}" -u "${units[1]}" -u "${units[2]}" ;;
  stop)
    check_units
    for unit in "${units[2]}" "${units[1]}" "${units[0]}"; do
      if [[ $(systemctl --user show --property=LoadState --value "$unit") == loaded ]]; then
        systemctl --user stop "$unit"
      fi
    done
    ;;
  -h|--help|help) usage ;;
  *) usage >&2; exit 2 ;;
esac
