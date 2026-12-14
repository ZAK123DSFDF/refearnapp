#!/usr/bin/env bash
set -e
shopt -s globstar nullglob

mkdir -p bundles

DEFAULT_FILE="files.repomix.sh"
BUNDLE_NAME=""
POS_ARGS=()

# Parse -o / --out flag anywhere in arguments
while [ $# -gt 0 ]; do
  case "$1" in
    -o|--out)
      if [ -z "${2:-}" ]; then
        echo "❌ Error: $1 requires a bundle name." >&2
        exit 1
      fi
      BUNDLE_NAME="$2"
      shift 2
      ;;
    --out=*)
      BUNDLE_NAME="${1#*=}"
      if [ -z "$BUNDLE_NAME" ]; then
        echo "❌ Error: --out requires a non-empty bundle name." >&2
        exit 1
      fi
      shift
      ;;
    *)
      POS_ARGS+=("$1")
      shift
      ;;
  esac
done

SPECS=()
COUNT=${#POS_ARGS[@]}

if [ $COUNT -eq 0 ]; then
  SPECS=("$DEFAULT_FILE")
elif [ $COUNT -ge 2 ] && [[ "${POS_ARGS[0]}" =~ ^[0-9]+$ && "${POS_ARGS[1]}" =~ ^[0-9]+$ ]]; then
  # Legacy: <start> <end> [bundle_name]
  SPECS=("${DEFAULT_FILE}:${POS_ARGS[0]}-${POS_ARGS[1]}")
  BUNDLE_NAME="${BUNDLE_NAME:-${POS_ARGS[2]:-}}"
elif [ $COUNT -ge 3 ] && [[ "${POS_ARGS[1]}" =~ ^[0-9]+$ && "${POS_ARGS[2]}" =~ ^[0-9]+$ ]]; then
  # Legacy: <file> <start> <end> [bundle_name]
  SPECS=("${POS_ARGS[0]}:${POS_ARGS[1]}-${POS_ARGS[2]}")
  BUNDLE_NAME="${BUNDLE_NAME:-${POS_ARGS[3]:-}}"
elif [ $COUNT -eq 1 ] && [ ! -f "${POS_ARGS[0]}" ] && [[ "${POS_ARGS[0]}" != *.repomix.sh && "${POS_ARGS[0]}" != *.sh && ! "${POS_ARGS[0]}" =~ :[0-9]+(-[0-9]+)?$ ]]; then
  # Single non-file arg: bundle name for default file
  SPECS=("$DEFAULT_FILE")
  BUNDLE_NAME="${BUNDLE_NAME:-${POS_ARGS[0]}}"
else
  # One or more file specs: file.repomix.sh, file.repomix.sh:start-end, or file.repomix.sh:line
  SPECS=("${POS_ARGS[@]}")
fi

# Default bundle name if not explicitly provided
if [ -z "$BUNDLE_NAME" ]; then
  if [ ${#SPECS[@]} -eq 1 ]; then
    FIRST_FILE="${SPECS[0]}"
    if [[ "$FIRST_FILE" =~ ^(.+):[0-9]+(-[0-9]+)?$ ]]; then
      FIRST_FILE="${BASH_REMATCH[1]}"
    fi
    BUNDLE_NAME=$(basename "$FIRST_FILE")
    BUNDLE_NAME="${BUNDLE_NAME%.repomix.sh}"
    BUNDLE_NAME="${BUNDLE_NAME%.sh}"
  else
    BUNDLE_NAME="merged"
  fi
fi

# Read and merge all file/line specs into STREAM
STREAM=""
for spec in "${SPECS[@]}"; do
  START=""
  END=""
  if [[ "$spec" =~ ^(.+):([0-9]+)-([0-9]+)$ ]]; then
    FILE="${BASH_REMATCH[1]}"
    START="${BASH_REMATCH[2]}"
    END="${BASH_REMATCH[3]}"
  elif [[ "$spec" =~ ^(.+):([0-9]+)$ ]]; then
    FILE="${BASH_REMATCH[1]}"
    START="${BASH_REMATCH[2]}"
    END="${BASH_REMATCH[2]}"
  else
    FILE="$spec"
  fi

  if [ ! -f "$FILE" ]; then
    echo "❌ Error: Input file not found: $FILE" >&2
    exit 1
  fi

  if [ -n "$START" ]; then
    CHUNK=$(tr -d '\r' < "$FILE" | sed -n "${START},${END}p")
  else
    CHUNK=$(tr -d '\r' < "$FILE")
  fi

  if [ -n "$CHUNK" ]; then
    STREAM+="$CHUNK"$'\n'
  fi
done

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
