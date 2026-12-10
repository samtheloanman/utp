#!/usr/bin/env bash
# Regression tests for scripts/pre-commit-diff-guard.sh. Each case builds a
# throwaway repo, stages something the guard must reject, and expects exit 1.
set -uo pipefail
GUARD="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/pre-commit-diff-guard.sh"
FAKE_KEY="AKIA$(printf 'Q%.0s' {1..16})"
fails=0

new_repo() {
  local d; d="$(mktemp -d)"
  git -C "$d" init -q
  git -C "$d" config user.email t@example.com
  git -C "$d" config user.name t
  mkdir -p "$d/scripts"; cp "$GUARD" "$d/scripts/"
  echo "$d"
}

expect_reject() {
  local name="$1" dir="$2" out
  # PATH without gitleaks so the regex fallback is what is exercised.
  if out="$(cd "$dir" && PATH=/usr/bin:/bin bash scripts/pre-commit-diff-guard.sh 2>&1)"; then
    echo "FAIL: $name (guard accepted)"; fails=$((fails + 1))
  else
    echo "ok: $name"
  fi
  [[ -n "${VERBOSE:-}" ]] && echo "$out"
  rm -rf "$dir"
}

# 1. Renamed file with an added secret must still be scanned.
d="$(new_repo)"
for i in $(seq 1 40); do echo "export const v$i = $i;"; done > "$d/old.ts"
git -C "$d" add -A && git -C "$d" commit -qm init
git -C "$d" mv old.ts new.ts
printf 'export const k = "%s";\n' "$FAKE_KEY" >> "$d/new.ts"
git -C "$d" add new.ts
expect_reject "rename with secret" "$d"

# 2. Secret at the top of a large diff must not slip through via SIGPIPE.
d="$(new_repo)"
git -C "$d" commit -q --allow-empty -m init
{ printf 'k = "%s"\n' "$FAKE_KEY"; for i in $(seq 1 200000); do echo "line $i padding padding padding"; done; } > "$d/big.txt"
git -C "$d" add big.txt
expect_reject "secret at start of large diff" "$d"

# 3. Partially staged TS: staged copy has a violation, working tree hides it.
d="$(new_repo)"
mkdir -p "$d/node_modules/.bin"
cat > "$d/node_modules/.bin/eslint" <<'SH'
#!/bin/sh
# Fake eslint: fails if any given file (working tree) contains ": any".
for a in "$@"; do case "$a" in -*|*:*|*'{'*) ;; *) [ -f "$a" ] && grep -q ': any' "$a" && exit 1;; esac; done
exit 0
SH
chmod +x "$d/node_modules/.bin/eslint"
printf 'node_modules\n' > "$d/.gitignore"
printf 'export const a: number = 1;\n' > "$d/x.ts"
git -C "$d" add -A && git -C "$d" commit -qm init
printf 'export const a: any = 1;\n' > "$d/x.ts"; git -C "$d" add x.ts
printf 'export const a: number = 1;\n' > "$d/x.ts"
expect_reject "partially staged TS hides violation" "$d"

[[ $fails -eq 0 ]] || { echo "$fails case(s) failed"; exit 1; }
echo "all guard tests passed"
