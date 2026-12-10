#!/usr/bin/env bash
set -euo pipefail

# Syncs the 5 upstream agent skills fresh into .agents/skills/ without touching
# repo-owned files (.agents/skills/bootstrap-agent-blueprint/ and .agents/skills/README.md).
#
# Usage:
#   bash scripts/sync-skills.sh [--latest]
#   bash scripts/sync-skills.sh --pin matt=<sha> [--pin okf=<sha>]
#   bash scripts/sync-skills.sh --pin-matt <sha> --pin-okf <sha>

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SKILLS_DIR="$ROOT_DIR/.agents/skills"

MATT_REPO="https://github.com/mattpocock/skills.git"
OKF_REPO="https://github.com/open-knowledge-format/open-knowledge-format.git"

MATT_REF=""
OKF_REF=""

usage() {
  cat <<'EOF'
Usage: scripts/sync-skills.sh [options]

Options:
  --latest              Fetch latest HEAD from both upstream repos (default)
  --pin <repo=sha>      Pin a specific repo commit (matt=<sha> or okf=<sha>)
  --pin-matt <sha>      Pin mattpocock/skills to a specific commit SHA
  --pin-okf <sha>       Pin open-knowledge-format/open-knowledge-format to a specific commit SHA
  -h, --help            Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --latest)
      MATT_REF=""
      OKF_REF=""
      shift
      ;;
    --pin)
      if [[ $# -lt 2 ]]; then
        echo "Error: --pin requires an argument (e.g. matt=<sha> or okf=<sha>)" >&2
        exit 2
      fi
      case "$2" in
        matt=*)
          MATT_REF="${2#matt=}"
          ;;
        okf=*)
          OKF_REF="${2#okf=}"
          ;;
        *)
          echo "Error: --pin value must be matt=<sha> or okf=<sha> (got: $2)" >&2
          exit 2
          ;;
      esac
      shift 2
      ;;
    --pin-matt)
      if [[ $# -lt 2 ]]; then
        echo "Error: --pin-matt requires a commit SHA" >&2
        exit 2
      fi
      MATT_REF="$2"
      shift 2
      ;;
    --pin-okf)
      if [[ $# -lt 2 ]]; then
        echo "Error: --pin-okf requires a commit SHA" >&2
        exit 2
      fi
      OKF_REF="$2"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Error: unknown option '$1'" >&2
      usage >&2
      exit 2
      ;;
  esac
done

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

clone_sparse() {
  local repo_url="$1"
  local dest_dir="$2"
  local pin_sha="$3"
  shift 3
  local sparse_paths=("$@")

  git clone --quiet --depth 1 --filter=blob:none --sparse "$repo_url" "$dest_dir"
  (
    cd "$dest_dir"
    git sparse-checkout set "${sparse_paths[@]}"
    if [[ -n "$pin_sha" ]]; then
      git fetch --quiet --depth 1 origin "$pin_sha"
      git checkout --quiet --detach "$pin_sha"
    fi
  )
}

mkdir -p "$SKILLS_DIR"

echo "Syncing Matt Pocock engineering skills (codebase-design, domain-modeling, tdd)..."
clone_sparse "$MATT_REPO" "$TMP_DIR/matt" "$MATT_REF" \
  skills/engineering/codebase-design \
  skills/engineering/domain-modeling \
  skills/engineering/tdd

MATT_SHA="$(git -C "$TMP_DIR/matt" rev-parse --short HEAD)"
for skill in codebase-design domain-modeling tdd; do
  rm -rf "$SKILLS_DIR/$skill"
  cp -R "$TMP_DIR/matt/skills/engineering/$skill" "$SKILLS_DIR/$skill"
  if [[ -f "$TMP_DIR/matt/LICENSE" ]]; then
    cp "$TMP_DIR/matt/LICENSE" "$SKILLS_DIR/$skill/LICENSE"
  fi
done

echo "Syncing OKF v0.3 skills (okf-consume, okf-generate)..."
clone_sparse "$OKF_REPO" "$TMP_DIR/okf" "$OKF_REF" \
  skills/okf-consume \
  skills/okf-generate

OKF_SHA="$(git -C "$TMP_DIR/okf" rev-parse --short HEAD)"
for skill in okf-consume okf-generate; do
  rm -rf "$SKILLS_DIR/$skill"
  cp -R "$TMP_DIR/okf/skills/$skill" "$SKILLS_DIR/$skill"
  if [[ -f "$TMP_DIR/okf/LICENSE.md" ]]; then
    cp "$TMP_DIR/okf/LICENSE.md" "$SKILLS_DIR/$skill/LICENSE.md"
  elif [[ -f "$TMP_DIR/okf/LICENSE" ]]; then
    cp "$TMP_DIR/okf/LICENSE" "$SKILLS_DIR/$skill/LICENSE"
  fi
done

echo "Synced 5 upstream skills into .agents/skills/ (mattpocock/skills@${MATT_SHA}, open-knowledge-format@${OKF_SHA})."
