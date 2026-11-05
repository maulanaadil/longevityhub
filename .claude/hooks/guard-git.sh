#!/usr/bin/env bash
# Enforces AGENTS.md: agents never push or merge to main, PRs target dev, commits pass lint and types.
# A guardrail for honest mistakes, not a security boundary.
set -uo pipefail

input=$(cat)
cwd=$(jq -r '.cwd // "."' <<<"$input")

# Drops heredoc bodies and quoted prose so message text is never judged as a command.
# Single-word quotes stay because they can name a branch.
command=$(jq -r '.tool_input.command // ""' <<<"$input" | perl -0pe '
  s/<<-?\s*["\x27]?(\w+)["\x27]?[^\n]*\n.*?\n\s*\1\b//gs;
  s/("(?:[^"\\]|\\.)*"|\x27[^\x27]*\x27)/ my $q = $1; $q =~ m{[\s;&|]} ? "\"\"" : $q /ge;
')

deny() {
  echo "$1" >&2
  exit 2
}

current_branch() {
  git -C "$cwd" branch --show-current 2>/dev/null
}

check_push() {
  local -a args
  local positional=0 refspecs=0 seen_push=0 arg target
  read -ra args <<<"${1//[\"\'()]/}"
  for arg in "${args[@]}"; do
    if [[ $seen_push == 0 ]]; then
      [[ $arg == push ]] && seen_push=1
      continue
    fi
    case "$arg" in
      --all | --mirror) deny "Blocked: $arg would push main. Agents never push to main (AGENTS.md)." ;;
      -*) continue ;;
    esac
    positional=$((positional + 1))
    [[ $positional == 1 ]] && continue
    refspecs=$((refspecs + 1))
    target=${arg##*:}
    target=${target#+}
    target=${target#refs/heads/}
    [[ $target == HEAD ]] && target=$(current_branch)
    [[ $target == main ]] && deny "Blocked: pushing to main. main is production; open a PR into dev (AGENTS.md)."
  done
  if [[ $refspecs == 0 && $(current_branch) == main ]]; then
    deny "Blocked: this push would update main. Branch from origin/dev first (AGENTS.md)."
  fi
}

pr_base() {
  grep -oE -- "(--base|-B)[= ]+[\"']?[A-Za-z0-9._/-]+" <<<"$command" | tail -1 | sed -E "s/^(--base|-B)[= ]+[\"']?//"
}

check_pr_merge() {
  local -a tokens repo=()
  local seen_merge=0 value_of="" target="" token base
  read -ra tokens <<<"${1//[\"\'()]/}"
  for token in "${tokens[@]}"; do
    if [[ $seen_merge == 0 ]]; then
      [[ $token == merge ]] && seen_merge=1
      continue
    fi
    if [[ -n $value_of ]]; then
      [[ $value_of == repo ]] && repo=(--repo "$token")
      value_of=""
      continue
    fi
    case "$token" in
      -R | --repo) value_of=repo ;;
      --repo=*) repo=("$token") ;;
      -t | --subject | -b | --body | -F | --body-file | -A | --author-email | --match-head-commit) value_of=other ;;
      -*) ;;
      *) [[ -z $target ]] && target=$token ;;
    esac
  done
  base=$(cd "$cwd" && gh pr view ${target:+"$target"} ${repo[@]+"${repo[@]}"} --json baseRefName --jq .baseRefName 2>/dev/null)
  [[ -n $base ]] || deny "Blocked: could not confirm this PR's base branch, so it may target main (AGENTS.md)."
  [[ $base == main ]] && deny "Blocked: this PR targets main. Promoting dev to main is done by Adil only (AGENTS.md)."
}

check_commit() {
  local root output
  root=$(git -C "$cwd" rev-parse --show-toplevel 2>/dev/null) || return 0
  if ! output=$(cd "$root" && bunx turbo run lint check-types --ui=stream --output-logs=errors-only 2>&1); then
    deny "Blocked: lint or check-types failed, fix them before committing.
$(tail -n 40 <<<"$output")"
  fi
}

segments=${command//&&/$'\n'}
segments=${segments//||/$'\n'}
segments=${segments//;/$'\n'}
segments=${segments//|/$'\n'}

invocation='^[[:space:](]*([A-Za-z_][A-Za-z0-9_]*=[^[:space:]]*[[:space:]]+)*(command[[:space:]]+)?([^[:space:]]*/)?'
git_prefix="${invocation}git([[:space:]]+(-[cC][[:space:]]+[^[:space:]]+|--[^[:space:]]+))*[[:space:]]+"
gh_prefix="${invocation}gh[[:space:]]+pr[[:space:]]+"

while IFS= read -r segment; do
  if [[ $segment =~ ${git_prefix}push([[:space:]]|\)|$) ]]; then
    check_push "$segment"
  elif [[ $segment =~ ${git_prefix}commit([[:space:]]|\)|$) ]]; then
    check_commit
  elif [[ $segment =~ ${gh_prefix}create([[:space:]]|\)|$) ]]; then
    [[ $(pr_base) == dev ]] || deny "Blocked: open the PR with --base dev. main is promoted by Adil only (AGENTS.md)."
  elif [[ $segment =~ ${gh_prefix}edit([[:space:]]|\)|$) ]]; then
    base=$(pr_base)
    [[ -z $base || $base == dev ]] || deny "Blocked: PRs target dev, not $base (AGENTS.md)."
  elif [[ $segment =~ ${gh_prefix}merge([[:space:]]|\)|$) ]]; then
    check_pr_merge "$segment"
  fi
done <<<"$segments"

exit 0
