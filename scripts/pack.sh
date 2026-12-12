#!/usr/bin/env bash
set -e
shopt -s globstar nullglob

mkdir -p bundles

# Determine mode: if 2+ args are passed, treat $1 and $2 as line range
if [ $# -ge 2 ]; then
  START_LINE="$1"
  END_LINE="$2"
  BUNDLE_NAME="${3:-custom}"
  STREAM=$(tr -d '\r' < files.sh | sed -n "${START_LINE},${END_LINE}p")
else
  BUNDLE_NAME="${1:-custom}"
  STREAM=$(tr -d '\r' < files.sh)
fi

OUTPUT_FILE="bundles/${BUNDLE_NAME}.xml"
EXPANDED_FILES=()

INC_RE='--include[[:space:]]*\(([^)]*)\)'
EXC_RE='--exclude[[:space:]]*\(([^)]*)\)'

while IFS= read -r line; do
  # Skip blank lines and # comments
  [[ -z "$line" || "$line" =~ ^[[:space:]]*# ]] && continue

  # Extract --include(...) and --exclude(...) if present
  INC_RAW=""
  EXC_RAW=""
  if [[ "$line" =~ $INC_RE ]]; then
    INC_RAW="${BASH_REMATCH[1]}"
  fi
  if [[ "$line" =~ $EXC_RE ]]; then
    EXC_RAW="${BASH_REMATCH[1]}"
  fi

  # Strip flags to get the clean base path
  BASE_PATH=$(printf "%s" "$line" | sed -E 's/[[:space:]]*--(include|exclude)[[:space:]]*\([^)]*\)//g')
  BASE_PATH="${BASE_PATH//\\//}"

  # Validate base path exists
  if [ ! -e "$BASE_PATH" ]; then
    echo "❌ Error: Base path not found: $BASE_PATH" >&2
    exit 1
  fi

  # Parse comma-separated include items
  INCLUDES=()
  if [ -n "$INC_RAW" ]; then
    IFS=',' read -ra RAW_INC_ARR <<< "$INC_RAW"
    for item in "${RAW_INC_ARR[@]}"; do
      item=$(printf "%s" "$item" | xargs) # trim whitespace
      [ -z "$item" ] && continue
      TARGET="$BASE_PATH/$item"
      if [ ! -e "$TARGET" ]; then
        echo "❌ Error: --include target '$item' not found in '$BASE_PATH'" >&2
        exit 1
      fi
      INCLUDES+=("$item")
    done
  fi

  # Parse comma-separated exclude items
  EXCLUDES=()
  if [ -n "$EXC_RAW" ]; then
    IFS=',' read -ra RAW_EXC_ARR <<< "$EXC_RAW"
    for item in "${RAW_EXC_ARR[@]}"; do
      item=$(printf "%s" "$item" | xargs) # trim whitespace
      [ -z "$item" ] && continue
      TARGET="$BASE_PATH/$item"
      if [ ! -e "$TARGET" ]; then
        echo "❌ Error: --exclude target '$item' not found in '$BASE_PATH'" >&2
        exit 1
      fi
      EXCLUDES+=("$item")
    done
  fi

  # Collect candidate files for this line
  LINE_FILES=()
  if [ ${#INCLUDES[@]} -gt 0 ]; then
    for item in "${INCLUDES[@]}"; do
      TARGET="$BASE_PATH/$item"
      if [ -d "$TARGET" ]; then
        for f in "$TARGET"/**/*; do
          [ -f "$f" ] && LINE_FILES+=("$f")
        done
      elif [ -f "$TARGET" ]; then
        LINE_FILES+=("$TARGET")
      fi
    done
  elif [ -d "$BASE_PATH" ]; then
    for f in "$BASE_PATH"/**/*; do
      [ -f "$f" ] && LINE_FILES+=("$f")
    done
  elif [ -f "$BASE_PATH" ]; then
    LINE_FILES+=("$BASE_PATH")
  fi

  # Filter out excludes for this line
  for f in "${LINE_FILES[@]}"; do
    skip=false
    for item in "${EXCLUDES[@]}"; do
      TARGET="$BASE_PATH/$item"
      if [[ "$f" == "$TARGET" || "$f" == "$TARGET/"* ]]; then
        skip=true
        break
      fi
    done
    if [ "$skip" = false ]; then
      EXPANDED_FILES+=("$f")
    fi
  done

done <<< "$STREAM"

# Ensure we actually have files to pack
if [ ${#EXPANDED_FILES[@]} -eq 0 ]; then
  echo "❌ Error: No files matched your selection." >&2
  exit 1
fi

# Append timestamp only if output file already exists
if [ -f "$OUTPUT_FILE" ]; then
  TIMESTAMP=$(date +"%Y%m%d-%H%M%S")
  OUTPUT_FILE="bundles/${BUNDLE_NAME}-${TIMESTAMP}.xml"
  echo "ℹ️  File existed, saving as $OUTPUT_FILE"
fi

# Deduplicate and run Repomix
printf "%s\n" "${EXPANDED_FILES[@]}" \
  | awk 'NF && !seen[$0]++' \
  | pnpm dlx repomix -c repomix.custom.json -o "$OUTPUT_FILE" --stdin
