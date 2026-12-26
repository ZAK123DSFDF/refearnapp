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
INCLUDE_MODIFIED=false
IGNORE_MODIFIED=false
MODIFIED_ONLY=false
MODIFIED_TARGET=""
GIT_MODIFIED_FILES=()
COMMIT_SPECS=()
IGNORE_COMMIT_SPECS=()
GIT_COMMIT_FILES=()
GIT_COMMIT_LABELS=()
# Windows filesystems are case-insensitive; deduplicate case-insensitively there
ICASE=0
case "$(uname -s 2>/dev/null || true)" in
MINGW* | MSYS* | CYGWIN*) ICASE=1 ;;
esac
[ "${OS:-}" = "Windows_NT" ] && ICASE=1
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

# Collect git modified, staged, renamed/copied (new path), and untracked non-ignored files.
# Populates GIT_MODIFIED_FILES (sorted, deduplicated, existing files only).
collect_git_modified() {
    GIT_MODIFIED_FILES=()
    if ! command -v git >/dev/null 2>&1 || ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
        echo "❌ Error: Not inside a git repository (required for --modified / --ignore-modified / --modified-only)." >&2
        exit 1
    fi

    local entry status path _orig
    local raw_list=()
    while IFS= read -r -d '' entry; do
        [ -z "$entry" ] && continue
        status="${entry:0:2}"
        path="${entry:3}"
        # In porcelain=v1 -z, R and C emit "XY <new>\0<old>\0" — consume and discard <old>
        if [[ "$status" == *R* || "$status" == *C* ]]; then
            IFS= read -r -d '' _orig || true
        fi
        path="${path//\\//}"
        [ -f "$path" ] && raw_list+=("$path")
    done < <(git status --porcelain=v1 -z -uall)

    if [ ${#raw_list[@]} -gt 0 ]; then
        local sorted_line
        while IFS= read -r sorted_line; do
            [ -n "$sorted_line" ] && GIT_MODIFIED_FILES+=("$sorted_line")
        done < <(printf "%s\n" "${raw_list[@]}" | awk -v icase="$ICASE" '
            {
                key = icase ? tolower($0) : $0
                if (!(key in seen)) {
                    seen[key] = 1
                    print $0
                }
            }' | LC_ALL=C sort)
    fi
}

# Append comma-separated commit hashes to COMMIT_SPECS or IGNORE_COMMIT_SPECS
add_commit_specs() {
    local target_var="$1"
    local raw="$2"
    local _arr=() _h
    IFS=',' read -ra _arr <<<"$raw"
    for _h in "${_arr[@]}"; do
        _h=$(trim "$_h")
        [ -z "$_h" ] && continue
        if [ "$target_var" = "ignore" ]; then
            IGNORE_COMMIT_SPECS+=("$_h")
        else
            COMMIT_SPECS+=("$_h")
        fi
    done
}

# Collect existing files changed in the given commit hash(es), restricted to current branch (HEAD).
# Populates GIT_COMMIT_FILES (sorted, deduplicated) and GIT_COMMIT_LABELS (unique short SHAs).
collect_git_commit_files() {
    local hashes=("$@")
    GIT_COMMIT_FILES=()
    GIT_COMMIT_LABELS=()

    if ! command -v git >/dev/null 2>&1 || ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
        echo "❌ Error: Not inside a git repository (required for --commit / --ignore-commit)." >&2
        exit 1
    fi

    local branch_name
    branch_name=$(git branch --show-current 2>/dev/null || true)
    [ -z "$branch_name" ] && branch_name="HEAD (detached)"

    local raw full_hash short_hash seen_shas=() already_seen s
    local raw_files=()
    local missing_seen=() missing_count=0 path key

    for raw in "${hashes[@]}"; do
        if ! full_hash=$(git rev-parse --verify "${raw}^{commit}" 2>/dev/null); then
            echo "❌ Error: Invalid git commit hash '$raw'." >&2
            exit 1
        fi

        # Enforce current-branch history only
        if ! git merge-base --is-ancestor "$full_hash" HEAD 2>/dev/null; then
            echo "❌ Error: Commit '$raw' is not on the current branch '$branch_name' (HEAD)." >&2
            exit 1
        fi

        # Deduplicate resolved SHAs (handles short + full hash pointing to same commit)
        already_seen=false
        for s in "${seen_shas[@]}"; do
            [ "$s" = "$full_hash" ] && already_seen=true && break
        done
        [ "$already_seen" = true ] && continue
        seen_shas+=("$full_hash")

        short_hash=$(git rev-parse --short "$full_hash")
        GIT_COMMIT_LABELS+=("$short_hash")

        # --root: handle initial commit; -m --first-parent: handle merge commits; --diff-filter=d: skip deletes
        while IFS= read -r -d '' path; do
            [ -z "$path" ] && continue
            path="${path//\\//}"
            if [ -f "$path" ]; then
                raw_files+=("$path")
            else
                key="$path"
                [ "$ICASE" = "1" ] && key=$(printf "%s" "$path" | tr '[:upper:]' '[:lower:]')
                local m_seen=false ms
                for ms in "${missing_seen[@]}"; do
                    [ "$ms" = "$key" ] && m_seen=true && break
                done
                if [ "$m_seen" = false ]; then
                    missing_seen+=("$key")
                    missing_count=$((missing_count + 1))
                fi
            fi
        done < <(git diff-tree --no-commit-id --name-only -r -z --root -m --first-parent --diff-filter=d "$full_hash")
    done

    if [ "$missing_count" -gt 0 ]; then
        echo "ℹ️  Skipped ${missing_count} file(s) from commit(s) that no longer exist in the working tree." >&2
    fi

    if [ ${#raw_files[@]} -gt 0 ]; then
        local sorted_line
        while IFS= read -r sorted_line; do
            [ -n "$sorted_line" ] && GIT_COMMIT_FILES+=("$sorted_line")
        done < <(printf "%s\n" "${raw_files[@]}" | awk -v icase="$ICASE" '
            {
                key = icase ? tolower($0) : $0
                if (!(key in seen)) {
                    seen[key] = 1
                    print $0
                }
            }' | LC_ALL=C sort)
    fi
}

# Resolve destination file path + optional insert line for --modified-only.
# Sets: TARGET_SPEC_FILE, TARGET_START_LINE
resolve_output_spec_target() {
    local raw="$1"
    TARGET_START_LINE=""

    if [[ "$raw" =~ ^(.+):([0-9]+)$ ]]; then
        raw="${BASH_REMATCH[1]}"
        TARGET_START_LINE="${BASH_REMATCH[2]}"
        if [ "$TARGET_START_LINE" -lt 1 ]; then
            echo "❌ Error: Invalid start line '$TARGET_START_LINE' (must be >= 1)." >&2
            exit 1
        fi
    fi

    if [ -f "$raw" ]; then
        TARGET_SPEC_FILE="$raw"
    elif [ -f "${raw}.repomix.sh" ]; then
        TARGET_SPEC_FILE="${raw}.repomix.sh"
    elif [ -f "$SPEC_DIR/$raw" ]; then
        TARGET_SPEC_FILE="$SPEC_DIR/$raw"
    elif [ -f "$SPEC_DIR/${raw}.repomix.sh" ]; then
        TARGET_SPEC_FILE="$SPEC_DIR/${raw}.repomix.sh"
    elif [[ "$raw" == */* || "$raw" == *\\* ]]; then
        TARGET_SPEC_FILE="${raw//\\//}"
        if [[ "$TARGET_SPEC_FILE" != *.repomix.sh && "$TARGET_SPEC_FILE" != *.sh ]]; then
            TARGET_SPEC_FILE="${TARGET_SPEC_FILE}.repomix.sh"
        fi
    elif [[ "$raw" == *.repomix.sh || "$raw" == *.sh ]]; then
        TARGET_SPEC_FILE="$SPEC_DIR/$raw"
    else
        TARGET_SPEC_FILE="$SPEC_DIR/${raw}.repomix.sh"
    fi
}

# Write/insert/append path lines into a .repomix.sh file and print the exact line range.
write_paths_to_spec_file() {
    local target="$1"
    local start_line="$2"
    shift 2
    local new_lines=("$@")
    local new_count=${#new_lines[@]}

    mkdir -p "$(dirname "$target")"

    local new_tmp out_tmp note_tmp range_info
    new_tmp=$(mktemp)
    out_tmp=$(mktemp)
    note_tmp=$(mktemp)
    printf "%s\n" "${new_lines[@]}" >"$new_tmp"

    if [ ! -f "$target" ] || [ ! -s "$target" ]; then
        if [ -n "$start_line" ] && [ "$start_line" -gt 1 ]; then
            echo "ℹ️  '$target' is new/empty; writing from line 1 instead of line $start_line." >&2
        fi
        cat "$new_tmp" >"$target"
        range_info="1-${new_count}"
        [ "$new_count" -eq 1 ] && range_info="1"
    else
        range_info=$(awk -v start_line="${start_line:-0}" -v out_file="$out_tmp" '
            FNR == NR {
                line = $0
                sub(/\r$/, "", line)
                existing[++en] = line
                next
            }
            {
                line = $0
                sub(/\r$/, "", line)
                added[++an] = line
            }
            END {
                if (an == 0) exit 0

                if (start_line > 0 && start_line <= en + 1) {
                    # Insert at start_line (shifting existing lines at/after start_line down)
                    for (i = 1; i < start_line; i++) print existing[i] > out_file
                    first = start_line
                    for (i = 1; i <= an; i++) print added[i] > out_file
                    last = start_line + an - 1
                    for (i = start_line; i <= en; i++) print existing[i] > out_file
                } else {
                    # Append after 1 blank line (unless the last line is already blank)
                    if (start_line > en + 1) {
                        print en > "/dev/stderr"
                    }
                    for (i = 1; i <= en; i++) print existing[i] > out_file
                    offset = en
                    if (en > 0 && existing[en] != "") {
                        print "" > out_file
                        offset++
                    }
                    first = offset + 1
                    for (i = 1; i <= an; i++) print added[i] > out_file
                    last = offset + an
                }
                close(out_file)
                if (first == last) {
                    printf "%d\n", first
                } else {
                    printf "%d-%d\n", first, last
                }
            }
        ' "$target" "$new_tmp" 2>"$note_tmp")

        if [ -s "$note_tmp" ]; then
            echo "ℹ️  '$target' only has $(cat "$note_tmp") line(s); appending after 1 blank line instead of line $start_line." >&2
        fi
        cat "$out_tmp" >"$target"
    fi

    rm -f "$new_tmp" "$out_tmp" "$note_tmp"

    local short_ref="${target#${SPEC_DIR}/}"
    short_ref="${short_ref%.repomix.sh}"
    echo "✅ Wrote ${new_count} path(s) to ${target}:${range_info}"
    echo "💡 Pack them:   pnpm run pack:custom ${short_ref}:${range_info}"
    echo "💡 Ignore them: pnpm run pack:custom <spec> --ignore ${short_ref}:${range_info}"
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
    --modified | --git-modified)
        INCLUDE_MODIFIED=true
        shift
        ;;
    --ignore-modified)
        IGNORE_MODIFIED=true
        shift
        ;;
    --commit | --commits)
        if [ -z "${2:-}" ]; then
            echo "❌ Error: $1 requires at least one commit hash (e.g. a1b2c3d or a1b2c3d,e4f5g6h)." >&2
            exit 1
        fi
        add_commit_specs "include" "$2"
        shift 2
        ;;
    --commit=* | --commits=*)
        _c_raw="${1#*=}"
        if [ -z "$_c_raw" ]; then
            echo "❌ Error: --commit requires a non-empty commit hash." >&2
            exit 1
        fi
        add_commit_specs "include" "$_c_raw"
        shift
        ;;
    --ignore-commit | --ignore-commits)
        if [ -z "${2:-}" ]; then
            echo "❌ Error: $1 requires at least one commit hash." >&2
            exit 1
        fi
        add_commit_specs "ignore" "$2"
        shift 2
        ;;
    --ignore-commit=* | --ignore-commits=*)
        _ic_raw="${1#*=}"
        if [ -z "$_ic_raw" ]; then
            echo "❌ Error: --ignore-commit requires a non-empty commit hash." >&2
            exit 1
        fi
        add_commit_specs "ignore" "$_ic_raw"
        shift
        ;;
    --modified-only)
        MODIFIED_ONLY=true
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

HAS_GIT_SOURCE=false
if [ "$INCLUDE_MODIFIED" = true ] || [ ${#COMMIT_SPECS[@]} -gt 0 ]; then
    HAS_GIT_SOURCE=true
fi

if [ "$MODIFIED_ONLY" = true ]; then
    if [ -n "$BUNDLE_NAME" ]; then
        MODIFIED_TARGET="$BUNDLE_NAME"
    elif [ $COUNT -eq 1 ]; then
        MODIFIED_TARGET="${POS_ARGS[0]}"
    elif [ $COUNT -eq 0 ]; then
        if [ ${#COMMIT_SPECS[@]} -gt 0 ] && [ "$INCLUDE_MODIFIED" = false ]; then
            MODIFIED_TARGET="commits"
        else
            MODIFIED_TARGET="modified"
        fi
    else
        echo "❌ Error: --modified-only accepts at most one target (e.g. -o modified or -o auth:10)." >&2
        exit 1
    fi
elif [ $COUNT -eq 0 ]; then
    if [ "$HAS_GIT_SOURCE" = true ]; then
        SPECS=()
    else
        SPECS=("$DEFAULT_FILE")
    fi
elif [ $COUNT -eq 1 ] &&
    [ -z "$BUNDLE_NAME" ] &&
    [[ ! "${POS_ARGS[0]}" =~ :[0-9]+(-[0-9]+)?$ ]] &&
    [[ "${POS_ARGS[0]}" != *.repomix.sh && "${POS_ARGS[0]}" != *.sh ]] &&
    ! resolve_spec_file "${POS_ARGS[0]}" >/dev/null; then
    # Single non-file arg: bundle name for default file (or for --modified)
    if [ "$HAS_GIT_SOURCE" = true ]; then
        SPECS=()
    else
        SPECS=("$DEFAULT_FILE")
    fi
    BUNDLE_NAME="${POS_ARGS[0]}"
else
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

# 1. Load and expand --ignore specs and/or --ignore-modified
IGNORE_SOURCES_DESC=""
IGNORE_DESC_PARTS=()
if [ ${#IGNORE_SPECS[@]} -gt 0 ] || [ "$IGNORE_MODIFIED" = true ] || [ ${#IGNORE_COMMIT_SPECS[@]} -gt 0 ]; then
    IGNORED_TMP=$(mktemp)
fi

if [ ${#IGNORE_SPECS[@]} -gt 0 ]; then
    load_specs "${IGNORE_SPECS[@]}"
    _spec_ign_desc=$(printf ", %s" "${PARSED_SOURCES[@]}")
    _spec_ign_desc="${_spec_ign_desc:2}"
    IGNORE_DESC_PARTS+=("$_spec_ign_desc")

    expand_stream_entries "$PARSED_STREAM" "full" "0"
    IGNORE_ENTRIES=("${PARSED_ENTRIES[@]}")
    IGNORE_HAS_IMPORTS="$PARSED_HAS_IMPORTS"

    if [ ${#IGNORE_ENTRIES[@]} -eq 0 ]; then
        echo "⚠️  Warning: --ignore matched no files ($_spec_ign_desc)." >&2
    elif [ "$IGNORE_HAS_IMPORTS" = true ]; then
        printf "%s\n" "${IGNORE_ENTRIES[@]}" |
            normalize_paths 1 |
            node "$SCRIPT_DIR/resolve-imports.mjs" --tagged "--import-mode=full" |
            awk -F'\t' '{ print $3 }' >>"$IGNORED_TMP"
    else
        printf "%s\n" "${IGNORE_ENTRIES[@]}" |
            normalize_paths 0 |
            awk -F'\t' '{ print $2 }' >>"$IGNORED_TMP"
    fi
fi

if [ "$IGNORE_MODIFIED" = true ]; then
    collect_git_modified
    IGNORE_DESC_PARTS+=("git modified")
    if [ ${#GIT_MODIFIED_FILES[@]} -eq 0 ]; then
        echo "⚠️  Warning: --ignore-modified found 0 modified/new git files." >&2
    else
        printf "%s\n" "${GIT_MODIFIED_FILES[@]}" >>"$IGNORED_TMP"
    fi
fi

if [ ${#IGNORE_COMMIT_SPECS[@]} -gt 0 ]; then
    collect_git_commit_files "${IGNORE_COMMIT_SPECS[@]}"
    _ign_clabels=$(printf ", %s" "${GIT_COMMIT_LABELS[@]}")
    _ign_clabels="${_ign_clabels:2}"
    IGNORE_DESC_PARTS+=("git commits (${_ign_clabels})")
    if [ ${#GIT_COMMIT_FILES[@]} -eq 0 ]; then
        echo "⚠️  Warning: --ignore-commit matched 0 existing files (${_ign_clabels})." >&2
    else
        printf "%s\n" "${GIT_COMMIT_FILES[@]}" >>"$IGNORED_TMP"
    fi
fi

if [ ${#IGNORE_DESC_PARTS[@]} -gt 0 ]; then
    IGNORE_SOURCES_DESC=$(printf ", %s" "${IGNORE_DESC_PARTS[@]}")
    IGNORE_SOURCES_DESC="${IGNORE_SOURCES_DESC:2}"
    if [ -s "$IGNORED_TMP" ]; then
        _ign_count=$(awk -v icase="$ICASE" '{ k = icase ? tolower($0) : $0; if (!(k in s)) { s[k]=1; c++ } } END { print c+0 }' "$IGNORED_TMP")
        echo "🔍 Ignore set loaded: ${_ign_count} file(s) from $IGNORE_SOURCES_DESC" >&2
    else
        echo "⚠️  Warning: --ignore resolved to 0 files ($IGNORE_SOURCES_DESC)." >&2
    fi
fi

# 1.5. Export-only mode: write git modified and/or commit paths into a .repomix.sh file and exit
if [ "$MODIFIED_ONLY" = true ]; then
    EXPORT_RAW_FILES=()

    # Include working-tree modified/new files when --modified is passed, OR when no --commit was given
    if [ "$INCLUDE_MODIFIED" = true ] || [ ${#COMMIT_SPECS[@]} -eq 0 ]; then
        collect_git_modified
        EXPORT_RAW_FILES+=("${GIT_MODIFIED_FILES[@]}")
    fi

    if [ ${#COMMIT_SPECS[@]} -gt 0 ]; then
        collect_git_commit_files "${COMMIT_SPECS[@]}"
        EXPORT_RAW_FILES+=("${GIT_COMMIT_FILES[@]}")
    fi

    if [ ${#EXPORT_RAW_FILES[@]} -eq 0 ]; then
        echo "ℹ️  No matching modified or commit files found."
        exit 0
    fi

    # Deduplicate and sort combined list
    EXPORT_DEDUP_FILES=()
    while IFS= read -r _ef; do
        [ -n "$_ef" ] && EXPORT_DEDUP_FILES+=("$_ef")
    done < <(printf "%s\n" "${EXPORT_RAW_FILES[@]}" | awk -v icase="$ICASE" '
        {
            key = icase ? tolower($0) : $0
            if (!(key in seen)) {
                seen[key] = 1
                print $0
            }
        }' | LC_ALL=C sort)

    MOD_OUT_LINES=()
    MOD_SKIPPED=0
    _mode_suffix=""
    if [ "$GLOBAL_MODE" = "outline" ] || [ "$GLOBAL_MODE" = "tree" ]; then
        _mode_suffix=" --$GLOBAL_MODE"
    fi

    while IFS=$'\t' read -r status mpath; do
        [ -z "$mpath" ] && continue
        if [ "$status" = "SKIP" ]; then
            MOD_SKIPPED=$((MOD_SKIPPED + 1))
            continue
        fi
        MOD_OUT_LINES+=("${mpath}${_mode_suffix}")
    done < <(printf "%s\n" "${EXPORT_DEDUP_FILES[@]}" | tag_ignored_rows "$IGNORED_TMP" 1)

    if [ ${#MOD_OUT_LINES[@]} -eq 0 ]; then
        echo "ℹ️  All matched files (${MOD_SKIPPED}) were excluded by --ignore ($IGNORE_SOURCES_DESC). Nothing written."
        exit 0
    fi
    if [ "$MOD_SKIPPED" -gt 0 ]; then
        echo "ℹ️  Ignored ${MOD_SKIPPED} duplicate file(s) from $IGNORE_SOURCES_DESC."
    fi

    resolve_output_spec_target "$MODIFIED_TARGET"
    write_paths_to_spec_file "$TARGET_SPEC_FILE" "$TARGET_START_LINE" "${MOD_OUT_LINES[@]}"
    exit 0
fi

# 2. Load and expand main specs (+ optional --modified)
STREAM=""
RESOLVED_SOURCES=()
UNIQUE_BASES=()

if [ ${#SPECS[@]} -gt 0 ]; then
    load_specs "${SPECS[@]}"
    STREAM="$PARSED_STREAM"
    RESOLVED_SOURCES=("${PARSED_SOURCES[@]}")
    UNIQUE_BASES=("${PARSED_BASES[@]}")
fi

MODIFIED_ENTRIES=()
MOD_HAS_IMPORTS=false
if [ "$INCLUDE_MODIFIED" = true ]; then
    collect_git_modified
    RESOLVED_SOURCES+=("git modified")
    _mod_mode="${GLOBAL_MODE:-full}"
    _mod_imports="${GLOBAL_IMPORTS:-0}"
    for _mf in "${GIT_MODIFIED_FILES[@]}"; do
        MODIFIED_ENTRIES+=("${_mod_imports}"$'\t'"${_mod_mode}"$'\t'"${_mf}")
    done
    if [ "$_mod_imports" != "0" ] && [ ${#MODIFIED_ENTRIES[@]} -gt 0 ]; then
        MOD_HAS_IMPORTS=true
    fi
    if [ ${#GIT_MODIFIED_FILES[@]} -eq 0 ]; then
        echo "ℹ️  --modified found 0 modified/new git files." >&2
    fi
fi

COMMIT_ENTRIES=()
COMMIT_HAS_IMPORTS=false
if [ ${#COMMIT_SPECS[@]} -gt 0 ]; then
    collect_git_commit_files "${COMMIT_SPECS[@]}"
    _clabels=$(printf ", %s" "${GIT_COMMIT_LABELS[@]}")
    _clabels="${_clabels:2}"
    RESOLVED_SOURCES+=("git commits (${_clabels})")
    _c_mode="${GLOBAL_MODE:-full}"
    _c_imports="${GLOBAL_IMPORTS:-0}"
    for _cf in "${GIT_COMMIT_FILES[@]}"; do
        COMMIT_ENTRIES+=("${_c_imports}"$'\t'"${_c_mode}"$'\t'"${_cf}")
    done
    if [ "$_c_imports" != "0" ] && [ ${#COMMIT_ENTRIES[@]} -gt 0 ]; then
        COMMIT_HAS_IMPORTS=true
    fi
    if [ ${#GIT_COMMIT_FILES[@]} -eq 0 ]; then
        echo "ℹ️  --commit (${_clabels}) found 0 existing files." >&2
    fi
fi

# Default bundle name if -o wasn't provided
if [ -z "$BUNDLE_NAME" ]; then
    if [ ${#UNIQUE_BASES[@]} -gt 0 ]; then
        BUNDLE_NAME="${UNIQUE_BASES[0]}"
    elif [ "$INCLUDE_MODIFIED" = true ]; then
        BUNDLE_NAME="modified"
    else
        BUNDLE_NAME="commits"
    fi
fi

RESOLVED_SPECS_DESC=$(printf ", %s" "${RESOLVED_SOURCES[@]}")
RESOLVED_SPECS_DESC="${RESOLVED_SPECS_DESC:2}"

OUTPUT_FILE="bundles/${BUNDLE_NAME}.xml"

EXPANDED_ENTRIES=()
HAS_IMPORTS="$MOD_HAS_IMPORTS"
if [ -n "$STREAM" ]; then
    expand_stream_entries "$STREAM" "${GLOBAL_MODE:-full}" "${GLOBAL_IMPORTS:-0}"
    EXPANDED_ENTRIES=("${PARSED_ENTRIES[@]}")
    [ "$PARSED_HAS_IMPORTS" = true ] && HAS_IMPORTS=true
fi

# Put git sources first so explicit lines in spec files win on mode/depth (last-match-wins)
if [ ${#MODIFIED_ENTRIES[@]} -gt 0 ]; then
    EXPANDED_ENTRIES=("${MODIFIED_ENTRIES[@]}" "${EXPANDED_ENTRIES[@]}")
fi

[ "$COMMIT_HAS_IMPORTS" = true ] && HAS_IMPORTS=true
if [ ${#COMMIT_ENTRIES[@]} -gt 0 ]; then
    EXPANDED_ENTRIES=("${COMMIT_ENTRIES[@]}" "${EXPANDED_ENTRIES[@]}")
fi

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
