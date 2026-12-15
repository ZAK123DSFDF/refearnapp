#!/usr/bin/env bash
set -e
shopt -s globstar nullglob

mkdir -p bundles

DEFAULT_FILE="files.repomix.sh"
BUNDLE_NAME=""
POS_ARGS=()

# Trim leading/trailing whitespace without spawning subshells
trim() {
  local s="$1"
  s="${s#"${s%%[![:space:]]*}"}"
  s="${s%"${s##*[![:space:]]}"}"
  printf "%s" "$s"
}

# Normalize a relative/path fragment (slashes, whitespace, trailing slashes)
normalize_fragment() {
  local p
  p=$(trim "$1")
  p="${p//\\//}"
  while [[ "$p" != "/" && "$p" == */ ]]; do
    p="${p%/}"
  done
  printf "%s" "$p"
}

# Resolve spec file with optional .repomix.sh suffix
resolve_spec_file() {
  local raw="$1"
  if [ -f "$raw" ]; then
    printf "%s" "$raw"
    return 0
  elif [ -f "${raw}.repomix.sh" ]; then
    printf "%s" "${raw}.repomix.sh"
    return 0
  fi
  return 1
}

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
elif [ $COUNT -eq 1 ] \
  && [ -z "$BUNDLE_NAME" ] \
  && [[ ! "${POS_ARGS[0]}" =~ :[0-9]+(-[0-9]+)?$ ]] \
  && [[ "${POS_ARGS[0]}" != *.repomix.sh && "${POS_ARGS[0]}" != *.sh ]] \
  && ! resolve_spec_file "${POS_ARGS[0]}" >/dev/null; then
  # Single non-file arg: bundle name for default file
  SPECS=("$DEFAULT_FILE")
  BUNDLE_NAME="${POS_ARGS[0]}"
else
  # One or more file specs: file, file:start-end, or file:line (with or without .repomix.sh)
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
    RAW_FILE="${BASH_REMATCH[1]}"
    START="${BASH_REMATCH[2]}"
    END="${BASH_REMATCH[3]}"
  elif [[ "$spec" =~ ^(.+):([0-9]+)$ ]]; then
    RAW_FILE="${BASH_REMATCH[1]}"
    START="${BASH_REMATCH[2]}"
    END="${BASH_REMATCH[2]}"
  else
    RAW_FILE="$spec"
  fi

  if ! FILE=$(resolve_spec_file "$RAW_FILE"); then
    echo "❌ Error: Input file not found: $RAW_FILE (or ${RAW_FILE}.repomix.sh)" >&2
    exit 1
  fi

  if [ -n "$START" ]; then
    if [ "$START" -lt 1 ] || [ "$END" -lt "$START" ]; then
      echo "❌ Error: Invalid line range '${START}-${END}' for '$spec'" >&2
      exit 1
    fi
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
  # Skip blank/whitespace-only lines and # comments
  [[ "$line" =~ ^[[:space:]]*$ || "$line" =~ ^[[:space:]]*# ]] && continue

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
  BASE_PATH=$(normalize_fragment "$BASE_PATH")

  # Validate base path exists
  if [ -z "$BASE_PATH" ] || [ ! -e "$BASE_PATH" ]; then
    echo "❌ Error: Base path not found: $BASE_PATH" >&2
    exit 1
  fi

  # Parse comma-separated include items
  INCLUDES=()
  if [ -n "$INC_RAW" ]; then
    IFS=',' read -ra RAW_INC_ARR <<< "$INC_RAW"
    for item in "${RAW_INC_ARR[@]}"; do
      item=$(normalize_fragment "$item")
      while [[ "$item" == ./* ]]; do
        item="${item#./}"
      done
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
      item=$(normalize_fragment "$item")
      while [[ "$item" == ./* ]]; do
        item="${item#./}"
      done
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

# Windows filesystems are case-insensitive; deduplicate case-insensitively there
ICASE=0
case "$(uname -s 2>/dev/null || true)" in
  MINGW*|MSYS*|CYGWIN*) ICASE=1 ;;
esac
[ "${OS:-}" = "Windows_NT" ] && ICASE=1

# Canonicalize paths (collapse //, resolve . and ..) and deduplicate
printf "%s\n" "${EXPANDED_FILES[@]}" \
  | awk -v icase="$ICASE" '
    {
      if ($0 ~ /^[[:space:]]*$/) next
      p = $0
      gsub(/\\/, "/", p)
      is_abs = (substr(p, 1, 1) == "/")
      n = split(p, parts, "/")
      depth = 0
      for (i = 1; i <= n; i++) {
        seg = parts[i]
        if (seg == "" || seg == ".") continue
        if (seg == "..") {
          if (depth > 0 && stack[depth] != "..") {
            depth--
          } else if (!is_abs) {
            depth++
            stack[depth] = ".."
          }
        } else {
          depth++
          stack[depth] = seg
        }
      }
      norm = ""
      for (i = 1; i <= depth; i++) {
        norm = (i == 1 ? stack[i] : norm "/" stack[i])
      }
      if (is_abs) norm = "/" norm
      if (norm == "") norm = "."
      key = icase ? tolower(norm) : norm
      if (!seen[key]++) {
        print norm
      }
    }' \
  | pnpm dlx repomix -c repomix.custom.json -o "$OUTPUT_FILE" --stdin
