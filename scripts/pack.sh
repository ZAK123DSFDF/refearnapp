#!/usr/bin/env bash
set -e
shopt -s globstar nullglob

mkdir -p bundles

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SPEC_DIR="repomix"
DEFAULT_FILE="files"
BUNDLE_NAME=""
GLOBAL_IMPORTS=""
GLOBAL_MODE=""
AUTO_CONFIRM=false
POS_ARGS=()
IGNORE_SPECS=()
RAW_ARGS="$*"

IGNORED_TMP=""
TMP_DIR=""
cleanup() {
    if [ -n "$IGNORED_TMP" ]; then rm -f "$IGNORED_TMP"; fi
    if [ -n "$TMP_DIR" ]; then rm -rf "$TMP_DIR"; fi
    return 0
}
trap cleanup EXIT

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

# Resolve spec file (checks root and $SPEC_DIR, with optional .repomix.sh suffix)
resolve_spec_file() {
    local raw="$1"
    for candidate in \
        "$raw" \
        "${raw}.repomix.sh" \
        "$SPEC_DIR/$raw" \
        "$SPEC_DIR/${raw}.repomix.sh"; do
        if [ -f "$candidate" ]; then
            printf "%s" "$candidate"
            return 0
        fi
    done
    return 1
}

# Append comma-separated ignore specs to IGNORE_SPECS
add_ignore_specs() {
    local raw="$1"
    local _ign_arr=()
    local _ign
    IFS=',' read -ra _ign_arr <<<"$raw"
    for _ign in "${_ign_arr[@]}"; do
        _ign=$(trim "$_ign")
        [ -n "$_ign" ] && IGNORE_SPECS+=("$_ign")
    done
}

copy_to_clipboard() {
    local text="$1"
    if command -v clip.exe >/dev/null 2>&1; then
        printf "%s\n" "$text" | clip.exe
    elif command -v clip >/dev/null 2>&1; then
        printf "%s\n" "$text" | clip
    elif command -v pbcopy >/dev/null 2>&1; then
        printf "%s\n" "$text" | pbcopy
    elif command -v wl-copy >/dev/null 2>&1; then
        printf "%s\n" "$text" | wl-copy
    elif command -v xclip >/dev/null 2>&1; then
        printf "%s\n" "$text" | xclip -selection clipboard
    elif command -v xsel >/dev/null 2>&1; then
        printf "%s\n" "$text" | xsel --clipboard --input
    else
        echo "⚠️  No clipboard tool found (clip.exe / pbcopy / xclip)." >&2
        return 1
    fi
}

# Parse flags anywhere in arguments
while [ $# -gt 0 ]; do
    case "$1" in
    --tree | --files-only)
        GLOBAL_MODE="tree"
        shift
        ;;
    --outline | --sigs | --signatures)
        GLOBAL_MODE="outline"
        shift
        ;;
    --full)
        GLOBAL_MODE="full"
        shift
        ;;
    -o | --out)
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
    --imports | --import)
        GLOBAL_IMPORTS="all"
        shift
        ;;
    --imports=* | --import=*)
        GLOBAL_IMPORTS="${1#*=}"
        if [[ ! "$GLOBAL_IMPORTS" =~ ^([0-9]+|all)$ ]]; then
            echo "❌ Error: Invalid --imports value '$GLOBAL_IMPORTS' (expected a number or 'all')." >&2
            exit 1
        fi
        shift
        ;;
    --ignore)
        if [ -z "${2:-}" ]; then
            echo "❌ Error: --ignore requires at least one spec (e.g. fraud-prevention:1-10)." >&2
            exit 1
        fi
        add_ignore_specs "$2"
        shift 2
        ;;
    --ignore=*)
        _ign_raw="${1#*=}"
        if [ -z "$_ign_raw" ]; then
            echo "❌ Error: --ignore requires a non-empty spec." >&2
            exit 1
        fi
        add_ignore_specs "$_ign_raw"
        shift
        ;;
    --ignore\(*\))
        _ign_raw="${1#--ignore(}"
        _ign_raw="${_ign_raw%)}"
        if [ -z "$_ign_raw" ]; then
            echo "❌ Error: --ignore(...) requires a non-empty spec." >&2
            exit 1
        fi
        add_ignore_specs "$_ign_raw"
        shift
        ;;
    -y | --yes)
        AUTO_CONFIRM=true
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
elif [ $COUNT -eq 1 ] &&
    [ -z "$BUNDLE_NAME" ] &&
    [[ ! "${POS_ARGS[0]}" =~ :[0-9]+(-[0-9]+)?$ ]] &&
    [[ "${POS_ARGS[0]}" != *.repomix.sh && "${POS_ARGS[0]}" != *.sh ]] &&
    ! resolve_spec_file "${POS_ARGS[0]}" >/dev/null; then
    # Single non-file arg: bundle name for default file
    SPECS=("$DEFAULT_FILE")
    BUNDLE_NAME="${POS_ARGS[0]}"
else
    # One or more file specs: file, file:start-end, or file:line (with or without .repomix.sh)
    SPECS=("${POS_ARGS[@]}")
fi

# Read and merge file/line specs into PARSED_STREAM, PARSED_SOURCES, and PARSED_BASES
load_specs() {
    PARSED_STREAM=""
    PARSED_SOURCES=()
    PARSED_BASES=()

    local spec START END RAW_FILE FILE CHUNK BASE_STEM seen_base b
    for spec in "$@"; do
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
            echo "❌ Error: Input file not found: $RAW_FILE (checked . and ${SPEC_DIR}/)" >&2
            exit 1
        fi

        if [ -n "$START" ]; then
            if [ "$START" -lt 1 ] || [ "$END" -lt "$START" ]; then
                echo "❌ Error: Invalid line range '${START}-${END}' for '$spec'" >&2
                exit 1
            fi
            CHUNK=$(tr -d '\r' <"$FILE" | sed -n "${START},${END}p")
            if [ "$START" = "$END" ]; then
                PARSED_SOURCES+=("${FILE}:${START}")
            else
                PARSED_SOURCES+=("${FILE}:${START}-${END}")
            fi
        else
            CHUNK=$(tr -d '\r' <"$FILE")
            PARSED_SOURCES+=("$FILE")
        fi

        BASE_STEM=$(basename "$FILE")
        BASE_STEM="${BASE_STEM%.repomix.sh}"
        BASE_STEM="${BASE_STEM%.sh}"
        seen_base=false
        for b in "${PARSED_BASES[@]}"; do
            [ "$b" = "$BASE_STEM" ] && seen_base=true && break
        done
        [ "$seen_base" = false ] && PARSED_BASES+=("$BASE_STEM")

        if [ -n "$CHUNK" ]; then
            PARSED_STREAM+="$CHUNK"$'\n'
        fi
    done
}

INC_RE='--include[[:space:]]*\(([^)]*)\)'
EXC_RE='--exclude[[:space:]]*\(([^)]*)\)'
IMP_PAREN_RE='--imports?[[:space:]]*\(([^)]*)\)'
IMP_EQ_RE='--imports?=([0-9]+|all)'
IMP_BARE_RE='(^|[[:space:]])--imports?([[:space:]]|$)'
TREE_RE='(^|[[:space:]])--(tree|files-only)([[:space:]]|$)'
OUTLINE_RE='(^|[[:space:]])--(outline|sigs|signatures)([[:space:]]|$)'
FULL_RE='(^|[[:space:]])--full([[:space:]]|$)'

# Expand a spec stream into PARSED_ENTRIES ("depth\tmode\tpath") and PARSED_HAS_IMPORTS
expand_stream_entries() {
    local stream="$1"
    local default_mode="$2"
    local default_imports="$3"

    PARSED_ENTRIES=()
    PARSED_HAS_IMPORTS=false

    local line LINE_MODE MODE_COUNT EFFECTIVE_MODE
    local INC_RAW EXC_RAW LINE_IMPORTS EFFECTIVE_IMPORTS BASE_PATH
    local INCLUDES=() EXCLUDES=() RAW_INC_ARR=() RAW_EXC_ARR=()
    local LINE_FILES=() item TARGET f skip

    while IFS= read -r line; do
        # Skip blank/whitespace-only lines and # comments
        [[ "$line" =~ ^[[:space:]]*$ || "$line" =~ ^[[:space:]]*# ]] && continue

        LINE_MODE=""
        MODE_COUNT=0
        if [[ "$line" =~ $TREE_RE ]]; then
            LINE_MODE="tree"
            MODE_COUNT=$((MODE_COUNT + 1))
        fi
        if [[ "$line" =~ $OUTLINE_RE ]]; then
            LINE_MODE="outline"
            MODE_COUNT=$((MODE_COUNT + 1))
        fi
        if [[ "$line" =~ $FULL_RE ]]; then
            LINE_MODE="full"
            MODE_COUNT=$((MODE_COUNT + 1))
        fi
        if [ "$MODE_COUNT" -gt 1 ]; then
            echo "❌ Error: Conflicting mode flags (--tree / --outline / --full) on line: $line" >&2
            exit 1
        fi
        EFFECTIVE_MODE="${LINE_MODE:-${default_mode:-full}}"

        # Extract --include(...) and --exclude(...) if present
        INC_RAW=""
        EXC_RAW=""
        if [[ "$line" =~ $INC_RE ]]; then
            INC_RAW="${BASH_REMATCH[1]}"
        fi
        if [[ "$line" =~ $EXC_RE ]]; then
            EXC_RAW="${BASH_REMATCH[1]}"
        fi

        # Extract per-line --imports / --import (optional depth)
        LINE_IMPORTS=""
        if [[ "$line" =~ $IMP_PAREN_RE ]]; then
            LINE_IMPORTS=$(trim "${BASH_REMATCH[1]}")
            [ -z "$LINE_IMPORTS" ] && LINE_IMPORTS="all"
        elif [[ "$line" =~ $IMP_EQ_RE ]]; then
            LINE_IMPORTS="${BASH_REMATCH[1]}"
        elif [[ "$line" =~ $IMP_BARE_RE ]]; then
            LINE_IMPORTS="all"
        fi

        if [ -n "$LINE_IMPORTS" ] && [[ ! "$LINE_IMPORTS" =~ ^([0-9]+|all)$ ]]; then
            echo "❌ Error: Invalid --imports value '$LINE_IMPORTS' on line: $line" >&2
            exit 1
        fi

        EFFECTIVE_IMPORTS="${LINE_IMPORTS:-${default_imports:-0}}"
        [ "$EFFECTIVE_IMPORTS" != "0" ] && PARSED_HAS_IMPORTS=true

        # Strip flags to get the clean base path
        BASE_PATH=$(printf "%s" "$line" | sed -E \
            -e 's/[[:space:]]*--(include|exclude)[[:space:]]*\([^)]*\)//g' \
            -e 's/[[:space:]]*--imports?[[:space:]]*\([^)]*\)//g' \
            -e 's/[[:space:]]*--imports?=([0-9]+|all)//g' \
            -e 's/(^|[[:space:]])--imports?([[:space:]]|$)/ /g' \
            -e 's/(^|[[:space:]])--(tree|files-only|outline|sigs|signatures|full)([[:space:]]|$)/ /g')
        BASE_PATH=$(normalize_fragment "$BASE_PATH")

        # Validate base path exists
        if [ -z "$BASE_PATH" ] || [ ! -e "$BASE_PATH" ]; then
            echo "❌ Error: Base path not found: $BASE_PATH" >&2
            exit 1
        fi

        # Parse comma-separated include items
        INCLUDES=()
        if [ -n "$INC_RAW" ]; then
            IFS=',' read -ra RAW_INC_ARR <<<"$INC_RAW"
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
            IFS=',' read -ra RAW_EXC_ARR <<<"$EXC_RAW"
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
                PARSED_ENTRIES+=("${EFFECTIVE_IMPORTS}"$'\t'"${EFFECTIVE_MODE}"$'\t'"${f}")
            fi
        done
    done <<<"$stream"
}

# Windows filesystems are case-insensitive; deduplicate case-insensitively there
ICASE=0
case "$(uname -s 2>/dev/null || true)" in
MINGW* | MSYS* | CYGWIN*) ICASE=1 ;;
esac
[ "${OS:-}" = "Windows_NT" ] && ICASE=1

normalize_paths() {
    local emit_depth="$1"
    awk -F'\t' -v icase="$ICASE" -v emit_depth="$emit_depth" '
    {
      if ($3 ~ /^[[:space:]]*$/) next
      depth = $1
      mode = $2
      p = $3
      gsub(/\\/, "/", p)
      is_abs = (substr(p, 1, 1) == "/")
      n = split(p, parts, "/")
      d = 0
      for (i = 1; i <= n; i++) {
        seg = parts[i]
        if (seg == "" || seg == ".") continue
        if (seg == "..") {
          if (d > 0 && stack[d] != "..") {
            d--
          } else if (!is_abs) {
            d++
            stack[d] = ".."
          }
        } else {
          d++
          stack[d] = seg
        }
      }
      norm = ""
      for (i = 1; i <= d; i++) {
        norm = (i == 1 ? stack[i] : norm "/" stack[i])
      }
      if (is_abs) norm = "/" norm
      if (norm == "") norm = "."

      if (emit_depth) {
        print depth "\t" mode "\t" norm
      } else {
        key = icase ? tolower(norm) : norm
        if (!(key in idx)) {
          order[++count] = key
          idx[key] = count
        }
        path_of[key] = norm
        mode_of[key] = mode
      }
    }
    END {
      if (!emit_depth) {
        for (i = 1; i <= count; i++) {
          k = order[i]
          print mode_of[k] "\t" path_of[k]
        }
      }
    }'
}

# Prefix each tab-separated row with KEEP or SKIP by comparing path_col against ignore_file
tag_ignored_rows() {
    local ignore_file="$1"
    local path_col="$2"
    if [ -z "$ignore_file" ] || [ ! -s "$ignore_file" ]; then
        awk '{ print "KEEP\t" $0 }'
        return 0
    fi
    awk -F'\t' -v icase="$ICASE" -v path_col="$path_col" '
    FNR == NR {
        line = $0
        gsub(/\r/, "", line)
        sub(/^[[:space:]]+/, "", line)
        sub(/[[:space:]]+$/, "", line)
        if (line != "") {
            key = icase ? tolower(line) : line
            ignored[key] = 1
        }
        next
    }
    {
        p = $path_col
        gsub(/\r/, "", p)
        sub(/^[[:space:]]+/, "", p)
        sub(/[[:space:]]+$/, "", p)
        if (p == "") next
        key = icase ? tolower(p) : p
        if (key in ignored) {
            print "SKIP\t" $0
        } else {
            print "KEEP\t" $0
        }
    }' "$ignore_file" -
}

# 1. Load and expand --ignore specs first (including their own --imports)
IGNORE_SOURCES_DESC=""
if [ ${#IGNORE_SPECS[@]} -gt 0 ]; then
    IGNORED_TMP=$(mktemp)
    load_specs "${IGNORE_SPECS[@]}"
    IGNORE_SOURCES_DESC=$(printf ", %s" "${PARSED_SOURCES[@]}")
    IGNORE_SOURCES_DESC="${IGNORE_SOURCES_DESC:2}"

    expand_stream_entries "$PARSED_STREAM" "full" "0"
    IGNORE_ENTRIES=("${PARSED_ENTRIES[@]}")
    IGNORE_HAS_IMPORTS="$PARSED_HAS_IMPORTS"

    if [ ${#IGNORE_ENTRIES[@]} -eq 0 ]; then
        echo "⚠️  Warning: --ignore matched no files ($IGNORE_SOURCES_DESC)." >&2
    elif [ "$IGNORE_HAS_IMPORTS" = true ]; then
        printf "%s\n" "${IGNORE_ENTRIES[@]}" |
            normalize_paths 1 |
            node "$SCRIPT_DIR/resolve-imports.mjs" --tagged "--import-mode=full" |
            awk -F'\t' '{ print $3 }' >"$IGNORED_TMP"
    else
        printf "%s\n" "${IGNORE_ENTRIES[@]}" |
            normalize_paths 0 |
            awk -F'\t' '{ print $2 }' >"$IGNORED_TMP"
    fi
    if [ -s "$IGNORED_TMP" ]; then
        _ign_count=$(wc -l <"$IGNORED_TMP" | tr -d '[:space:]')
        echo "🔍 Ignore set loaded: ${_ign_count} file(s) from $IGNORE_SOURCES_DESC" >&2
    else
        echo "⚠️  Warning: --ignore resolved to 0 files ($IGNORE_SOURCES_DESC)." >&2
    fi
fi

# 2. Load and expand main specs
load_specs "${SPECS[@]}"
STREAM="$PARSED_STREAM"
RESOLVED_SOURCES=("${PARSED_SOURCES[@]}")
UNIQUE_BASES=("${PARSED_BASES[@]}")

# Default bundle name to the first input spec's name if -o/--out wasn't provided
if [ -z "$BUNDLE_NAME" ]; then
    BUNDLE_NAME="${UNIQUE_BASES[0]}"
fi

RESOLVED_SPECS_DESC=$(printf ", %s" "${RESOLVED_SOURCES[@]}")
RESOLVED_SPECS_DESC="${RESOLVED_SPECS_DESC:2}"

OUTPUT_FILE="bundles/${BUNDLE_NAME}.xml"

expand_stream_entries "$STREAM" "${GLOBAL_MODE:-full}" "${GLOBAL_IMPORTS:-0}"
EXPANDED_ENTRIES=("${PARSED_ENTRIES[@]}")
HAS_IMPORTS="$PARSED_HAS_IMPORTS"

# Ensure we actually have files to pack
if [ ${#EXPANDED_ENTRIES[@]} -eq 0 ]; then
    echo "❌ Error: No files matched your selection." >&2
    exit 1
fi

finalize_bundle_metadata() {
    local out_file="$1"
    local file_count="$2"
    local tmp_file="${out_file}.tmp"
    local now
    now=$(date +"%Y-%m-%d %H:%M:%S")
    local imports_mode="off"
    if [ "$HAS_IMPORTS" = true ]; then
        imports_mode="${GLOBAL_IMPORTS:-per-line}"
    fi
    local cmd_str="pnpm run pack:custom${RAW_ARGS:+ $RAW_ARGS}"

    # 1. Prepend metadata header to the generated XML file
    {
        local first_line=""
        IFS= read -r first_line <"$out_file" || true
        if [[ "$first_line" == "<?xml"* ]]; then
            printf "%s\n" "$first_line"
        fi

        printf "<!--\n"
        printf "  Generated: %s\n" "$now"
        printf "  Command:   %s\n" "$cmd_str"
        printf "  Sources:   %s\n" "$RESOLVED_SPECS_DESC"
        if [ -n "$IGNORE_SOURCES_DESC" ]; then
            printf "  Ignored:   %s (-%s duplicate(s))\n" "$IGNORE_SOURCES_DESC" "${#IGNORED_LINES[@]}"
        fi
        printf "  Files:     %s\n" "$file_count"
        printf "  Imports:   %s\n" "$imports_mode"
        printf "  Tip:       Re-run the Command above to regenerate this bundle.\n"
        printf "!-->\n"

        if [[ "$first_line" == "<?xml"* ]]; then
            tail -n +2 "$out_file"
        else
            cat "$out_file"
        fi
    } >"$tmp_file" && mv "$tmp_file" "$out_file"

    # 2. Append 1-line summary to bundles/history.log
    printf "%s | %s | %s file(s) | %s | %s\n" \
        "$now" "$out_file" "$file_count" "$RESOLVED_SPECS_DESC" "$cmd_str" \
        >>bundles/history.log
}

FULL_FILES=()
OUTLINE_FILES=()
TREE_FILES=()
FINAL_FILES=()
IGNORED_LINES=()

if [ "$HAS_IMPORTS" = true ]; then
    IMPORT_DEFAULT_MODE="${GLOBAL_MODE:-full}"
    RAW_RESOLVED=$(printf "%s\n" "${EXPANDED_ENTRIES[@]}" |
        normalize_paths 1 |
        node "$SCRIPT_DIR/resolve-imports.mjs" --tagged "--import-mode=${IMPORT_DEFAULT_MODE}")

    SEED_LINES=()
    IMPORT_LINES=()
    while IFS=$'\t' read -r status kind fmode fpath; do
        [ -z "$fpath" ] && continue
        if [ "$status" = "SKIP" ]; then
            IGNORED_LINES+=("$fpath")
            continue
        fi
        FINAL_FILES+=("$fpath")
        case "$fmode" in
        outline) OUTLINE_FILES+=("$fpath") ;;
        tree) TREE_FILES+=("$fpath") ;;
        *) FULL_FILES+=("$fpath") ;;
        esac
        tag_flag=""
        [ "$fmode" != "full" ] && tag_flag=" --$fmode"
        if [ "$kind" = "seed" ]; then
            SEED_LINES+=("${fpath}${tag_flag}")
        else
            IMPORT_LINES+=("${fpath}${tag_flag}")
        fi
    done < <(printf "%s\n" "$RAW_RESOLVED" | tag_ignored_rows "$IGNORED_TMP" 3)

    if [ ${#FINAL_FILES[@]} -eq 0 ]; then
        echo "ℹ️  All matched files (${#IGNORED_LINES[@]}) were excluded by --ignore ($IGNORE_SOURCES_DESC). No output file was generated."
        exit 0
    fi

    echo ""
    echo "📋 Copy-ready paths:"
    echo "-------------------------------------------------------------------"
    echo "# Selected (${#SEED_LINES[@]}):"
    if [ ${#SEED_LINES[@]} -gt 0 ]; then printf "%s\n" "${SEED_LINES[@]}"; fi
    echo "# Auto-imported via --imports (${#IMPORT_LINES[@]}):"
    if [ ${#IMPORT_LINES[@]} -gt 0 ]; then printf "%s\n" "${IMPORT_LINES[@]}"; fi
    if [ -n "$IGNORE_SOURCES_DESC" ]; then
        echo "# Ignored duplicates (${#IGNORED_LINES[@]}) from $IGNORE_SOURCES_DESC:"
        if [ ${#IGNORED_LINES[@]} -gt 0 ]; then printf "%s\n" "${IGNORED_LINES[@]}"; fi
    fi
    echo "-------------------------------------------------------------------"
    echo "Total: ${#FINAL_FILES[@]} file(s) (${#FULL_FILES[@]} full, ${#OUTLINE_FILES[@]} outline, ${#TREE_FILES[@]} tree-only) -> $OUTPUT_FILE"

    if [ "$AUTO_CONFIRM" = false ]; then
        COPIED=false
        while true; do
            if [ "$COPIED" = false ]; then
                printf "Generate '%s'? [y]es / [n]o / [c]opy paths to clipboard: " "$OUTPUT_FILE"
            else
                printf "Generate '%s'? [y]es / [n]o: " "$OUTPUT_FILE"
            fi

            if [ -t 0 ]; then
                read -r REPLY
            elif [ -e /dev/tty ]; then
                read -r REPLY </dev/tty
            else
                echo "❌ Error: Interactive confirmation required when using --imports (pass -y to skip)." >&2
                exit 1
            fi

            case "$REPLY" in
            [yY] | [yY][eE][sS])
                break
                ;;
            [nN] | [nN][oO])
                echo "❌ Cancelled. No output file was generated."
                exit 0
                ;;
            [cC] | [cC][oO][pP][yY])
                if [ "$COPIED" = false ]; then
                    ALL_PATHS_TEXT=$(printf "%s\n" "${FINAL_FILES[@]}")
                    if copy_to_clipboard "$ALL_PATHS_TEXT"; then
                        echo "📋 Copied ${#FINAL_FILES[@]} path(s) to clipboard!"
                        COPIED=true
                    fi
                else
                    echo "ℹ️  Already copied. Enter 'y' to generate or 'n' to cancel."
                fi
                ;;
            *)
                echo "Please enter y, n, or c."
                ;;
            esac
        done
    fi
else
    while IFS=$'\t' read -r status fmode fpath; do
        [ -z "$fpath" ] && continue
        if [ "$status" = "SKIP" ]; then
            IGNORED_LINES+=("$fpath")
            continue
        fi
        FINAL_FILES+=("$fpath")
        case "$fmode" in
        outline) OUTLINE_FILES+=("$fpath") ;;
        tree) TREE_FILES+=("$fpath") ;;
        *) FULL_FILES+=("$fpath") ;;
        esac
    done < <(printf "%s\n" "${EXPANDED_ENTRIES[@]}" | normalize_paths 0 | tag_ignored_rows "$IGNORED_TMP" 2)

    if [ ${#FINAL_FILES[@]} -eq 0 ]; then
        echo "ℹ️  All matched files (${#IGNORED_LINES[@]}) were excluded by --ignore ($IGNORE_SOURCES_DESC). No output file was generated."
        exit 0
    fi

    if [ ${#IGNORED_LINES[@]} -gt 0 ]; then
        echo "ℹ️  Ignored ${#IGNORED_LINES[@]} duplicate file(s) from $IGNORE_SOURCES_DESC."
    fi
fi

if [ -f "$OUTPUT_FILE" ]; then
    TIMESTAMP=$(date +"%Y%m%d-%H%M%S")
    OUTPUT_FILE="bundles/${BUNDLE_NAME}-${TIMESTAMP}.xml"
    echo "ℹ️  File existed, saving as $OUTPUT_FILE"
fi

# Fast path: everything is full
if [ ${#OUTLINE_FILES[@]} -eq 0 ] && [ ${#TREE_FILES[@]} -eq 0 ]; then
    printf "%s\n" "${FULL_FILES[@]}" |
        pnpm dlx repomix -c repomix.custom.json -o "$OUTPUT_FILE" --stdin
else
    TMP_DIR=$(mktemp -d)

    MERGE_ARGS=(--out "$OUTPUT_FILE")

    if [ ${#FULL_FILES[@]} -gt 0 ]; then
        printf "%s\n" "${FULL_FILES[@]}" |
            pnpm dlx repomix -c repomix.custom.json -o "$TMP_DIR/full.xml" --stdin
        MERGE_ARGS+=(--full-xml "$TMP_DIR/full.xml")
    fi

    if [ ${#OUTLINE_FILES[@]} -gt 0 ]; then
        printf "%s\n" "${OUTLINE_FILES[@]}" |
            pnpm dlx repomix -c repomix.custom.json --compress -o "$TMP_DIR/outline.xml" --stdin
        MERGE_ARGS+=(--outline-xml "$TMP_DIR/outline.xml")
    fi

    if [ ${#TREE_FILES[@]} -gt 0 ]; then
        # Filter out gitignored paths if inside a git repo
        if command -v git >/dev/null 2>&1 && git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
            printf "%s\n" "${TREE_FILES[@]}" >"$TMP_DIR/tree-all.txt"
            git check-ignore --stdin <"$TMP_DIR/tree-all.txt" >"$TMP_DIR/tree-ignored.txt" || true
            if [ -s "$TMP_DIR/tree-ignored.txt" ]; then
                grep -Fxv -f "$TMP_DIR/tree-ignored.txt" "$TMP_DIR/tree-all.txt" >"$TMP_DIR/tree.txt" || true
            else
                cat "$TMP_DIR/tree-all.txt" >"$TMP_DIR/tree.txt"
            fi
        else
            printf "%s\n" "${TREE_FILES[@]}" >"$TMP_DIR/tree.txt"
        fi
        MERGE_ARGS+=(--tree-list "$TMP_DIR/tree.txt")
    fi

    node "$SCRIPT_DIR/merge-bundle.mjs" "${MERGE_ARGS[@]}"
fi

finalize_bundle_metadata "$OUTPUT_FILE" "${#FINAL_FILES[@]}"
