#!/usr/bin/env bash
# Run from the repo root. Hook payloads are piped into guard-git.sh; gh and bunx are shims, so nothing reaches a remote.
hook="$PWD/.claude/hooks/guard-git.sh"
shim=$(mktemp -d)
pass=0 fail=0

run() {
  local expected=$1 cmd=$2 path=${3:-$PATH}
  local got
  jq -n --arg c "$cmd" --arg d "$PWD" '{tool_name:"Bash",cwd:$d,tool_input:{command:$c}}' |
    PATH="$path" "$hook" >/dev/null 2>/tmp/hook.err
  got=$?
  if [[ $got == "$expected" ]]; then
    pass=$((pass + 1))
  else
    fail=$((fail + 1))
    echo "FAIL expected=$expected got=$got :: $cmd :: $(head -1 /tmp/hook.err)"
  fi
}

# Deny (exit 2)
run 2 'git push origin main'
run 2 'git push -u origin main'
run 2 'git push --force origin main'
run 2 'git push origin HEAD:main'
run 2 'git push origin feature:refs/heads/main'
run 2 'git push origin +feature:main'
run 2 'git push origin :main'
run 2 'git push --all origin'
run 2 'git push --mirror'
run 2 'git -C /tmp/x push origin main'
run 2 'cd apps && git push origin main'
run 2 'git status; git push origin main'
run 2 'FOO=1 git push origin main'
run 2 'gh pr create --title x --body y'
run 2 'gh pr create --base main --title x'
run 2 'gh pr create -B main'
run 2 'gh pr create --base=main'
run 2 'gh pr edit 12 --base main'

# Allow (exit 0)
run 0 'git push origin chore/agent-harness'
run 0 'git push -u origin HEAD'
run 0 'git push origin main:backup-main'
run 0 'git push'
run 0 'git log main'
run 0 'git diff origin/main...HEAD'
run 0 'git checkout main'
run 0 'git status'
run 0 'gh pr create --base dev --assignee maulanaadil --title x'
run 0 'gh pr create -B dev'
run 0 'gh pr create --base=dev'
run 0 'gh pr create --title "a; b" --base dev'
run 0 'gh pr edit 12 --title x'
run 0 'gh pr view 12'
run 0 'echo git push origin main'
run 0 'grep -rn "gh pr create" docs'

# Findings from the backend-reviewer pass: quoted prose is not a command
run 0 'echo "fix: x; git push origin main is blocked"'
run 0 'gh pr create --base dev --title "feat(x): a | b; git push origin main"'
run 0 'gh pr create --base dev --body "do not use -B main"'
run 2 'gh pr create --base main --body "Run with --base dev"'
run 0 'cat <<EOF
git push origin main
gh pr create --base main
EOF'
run 0 "echo \"\$(cat <<'EOF'
chore: x

git push origin main
EOF
)\""
run 2 'git push origin "main"'
run 2 "git push origin 'main'"
run 0 'git push origin "chore/x"'

# Findings from the backend-reviewer pass: ordinary spellings are still matched
run 2 'GH_TOKEN=x gh pr create --base main'
run 2 'command git push origin main'
run 2 '/usr/bin/git push origin main'
run 2 'git --no-pager push origin main'
run 2 '(git push origin main)'
run 2 'git -c user.name="A B" push origin main'

# Merge: gh answers from a shim, so no network call and no merge happens
real_path=$PATH
cat >"$shim/gh" <<'SHIM'
#!/usr/bin/env bash
echo "$*" >>"${FAKE_GH_LOG:-/dev/null}"
[[ -n ${FAKE_GH_FAIL:-} ]] && exit 1
echo "${FAKE_BASE:-dev}"
SHIM
chmod +x "$shim/gh"
FAKE_BASE=main run 2 'gh pr merge 12 --squash' "$shim:$real_path"
FAKE_BASE=main run 2 'gh pr merge --squash' "$shim:$real_path"
FAKE_BASE=main run 2 'gh pr merge --squash 12' "$shim:$real_path"
FAKE_BASE=main run 2 'GH_TOKEN=x gh pr merge --subject "a b" 12' "$shim:$real_path"
FAKE_BASE=dev run 0 'gh pr merge 12 --squash' "$shim:$real_path"
FAKE_GH_FAIL=1 run 2 'gh pr merge 12' "$shim:$real_path"
export FAKE_GH_LOG=/tmp/hook-gh.log
rm -f "$FAKE_GH_LOG"
FAKE_BASE=dev run 0 'gh pr merge --subject "a b" --squash -R o/r 12' "$shim:$real_path"
grep -q 'pr view 12 --repo o/r' "$FAKE_GH_LOG" && pass=$((pass + 1)) || { fail=$((fail + 1)); echo "FAIL merge target: $(cat "$FAKE_GH_LOG")"; }
unset FAKE_GH_LOG

# Commit gate: turbo answers from a shim that passes, then fails
cat >"$shim/bunx" <<'SHIM'
#!/usr/bin/env bash
echo "turbo called: $*"
exit "${FAKE_TURBO_EXIT:-0}"
SHIM
chmod +x "$shim/bunx"
FAKE_TURBO_EXIT=0 run 0 'git commit -m "chore: x"' "$shim:$real_path"
FAKE_TURBO_EXIT=1 run 2 'git commit -m "chore: x"' "$shim:$real_path"
FAKE_TURBO_EXIT=1 run 2 'git add -A && git commit --amend --no-edit' "$shim:$real_path"
FAKE_TURBO_EXIT=1 run 0 'git log --grep commit' "$shim:$real_path"
echo "--- deny message on a failing commit:"
jq -n --arg d "$PWD" '{cwd:$d,tool_input:{command:"git commit -m x"}}' | FAKE_TURBO_EXIT=1 PATH="$shim:$real_path" "$hook" 2>&1 | head -3

echo "hook cases: pass=$pass fail=$fail"
rm -rf "$shim"
