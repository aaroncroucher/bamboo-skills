"""Shell-command checks for the bamboo hooks.

    python3 shell_guard.py merge      # exit 2 if the command may merge a GitHub PR
    python3 shell_guard.py decisions  # print an "ask" decision if it may write to a decisions folder

Both read the PreToolUse hook's JSON on stdin and share one parser. A quote-aware
scan first removes comments and lifts heredoc bodies out (a body fed to a shell
is parsed as commands); the rest is tokenised once and split into simple
commands at shell operators. Command substitutions, `bash -c`, `eval` and
`xargs` are looked through. If the command can't be parsed (an unbalanced
quote), both modes fail closed.

- merge looks for `gh ... pr merge`, or gh/curl/wget with a merge or auto-merge
  endpoint argument, at any position in a command, so no wrapper can hide it.
- decisions is an allowlist: when a pipeline names a decisions folder, every
  simple command in it must be a known read-only program with no output
  redirect to a file; anything else asks. A pipeline that only reads may sit
  beside writes elsewhere in the command, since it can't pass them the path.
  Where a path could travel between commands (cd, a variable, a substitution,
  compound syntax), every simple command in the whole command must be
  read-only.

The plugin uses this file directly; projects keep a copy as a backstop for a
stale plugin. Cases are in tests/test_shell_guard.py.
"""
import json, os, re, shlex, sys

ENDPOINT = re.compile(r"\S*pulls/[^/\s]+/(merge|ccr/auto_merge)([?/#]\S*)?")
GRAPHQL = re.compile(r"\b(mergePullRequest|enablePullRequestAutoMerge)\s*\(")
OPERATORS = sorted([";;", "&&", "||", "|&", ">>", "&>>", "&>", ">|", ">&", "<&", "<>", "<<", "<",
                    ">", "|", "&", ";", "(", ")"], key=len, reverse=True)
SEPARATORS = {";", "&", "&&", "|", "||", "(", ")", ";;", "|&", "`"}
REDIRECTS = {">", ">>", ">|", "&>", "&>>", ">&", "<>"}
SHELLS = {"bash", "sh", "zsh", "dash", "ksh"}
GH_VALUE_FLAGS = {"-R", "--repo", "--hostname"}
KEYWORDS = {"!", "{", "}", "then", "do", "done", "else", "elif", "fi", "if", "while", "until",
            "for", "in", "case", "esac", "$", "time"}
# Programs that only read, so a command made of them never changes a decisions file.
READ_ONLY = {"cat", "head", "tail", "wc", "ls", "stat", "du",
             "grep", "egrep", "fgrep", "rg", "ag", "diff", "cmp", "comm", "sort", "uniq", "cut",
             "tr", "nl", "column", "jq", "echo", "printf", "cd", "pwd", "true", "false",
             "test", "[", "[[", "realpath", "readlink", "basename", "dirname", "which", "type",
             "md5sum", "sha256sum", "shasum", "date", "sleep"}
# git subcommands that never change files in the working tree.
GIT_READ = {"status", "log", "diff", "show", "blame", "grep", "ls-files", "ls-tree", "rev-parse",
            "rev-list", "cat-file", "describe", "shortlog", "whatchanged", "fetch", "remote",
            "add", "commit", "push", "branch", "tag"}
GIT_VALUE_OPTS = {"-C", "-c", "--git-dir", "--work-tree", "--namespace"}


class Unparsable(Exception):
    pass


def escaped(text, i):
    # Whether text[i] is escaped by an odd run of backslashes before it.
    k = i - 1
    while k >= 0 and text[k] == "\\":
        k -= 1
    return (i - 1 - k) % 2 == 1


def lift(text):
    """Strip comments and lift heredoc bodies out of the code parts of a
    command, tracking nested quotes, $( ), $(( )) and backticks. Text inside
    quotes is kept whole: a substitution in it is parsed again on its own.
    Returns the command text (unquoted newlines turned into `;`) and the
    bodies as (text, delimiter_was_quoted), each referenced by __HEREDOC_n__."""
    out, bodies, pending = [], [], []
    stack = ["top"]  # contexts: top, ', ", $(, $((, `
    i, n = 0, len(text)
    while i < n:
        c, ctx = text[i], stack[-1]
        quoted = "'" in stack or '"' in stack
        if ctx == "'":
            if c == "'":
                stack.pop()
            out.append(c); i += 1
        elif c == "\\" and i + 1 < n:
            out.append(text[i:i + 2]); i += 2
        elif ctx == "$((":
            if text.startswith("))", i):
                stack.pop(); out.append("))"); i += 2
            else:
                out.append(c); i += 1
        elif text.startswith("$((", i):
            stack.append("$(("); out.append("$(("); i += 3
        elif text.startswith("$(", i):
            stack.append("$("); out.append("$("); i += 2
        elif c == "`":
            if ctx == "`":
                stack.pop()
            else:
                stack.append("`")
            out.append(c); i += 1
        elif ctx == '"':
            if c == '"':
                stack.pop()
            out.append(c); i += 1
        elif c in "'\"":
            stack.append(c); out.append(c); i += 1
        elif c == ")" and ctx == "$(":
            stack.pop(); out.append(c); i += 1
        elif quoted:
            out.append(c); i += 1  # code inside a quoted substitution: re-parsed later
        elif c == "#" and (i == 0 or (text[i - 1] in " \t\n;|&()" and not escaped(text, i - 1))):
            while i < n and text[i] != "\n":
                i += 1
        elif text.startswith("<<<", i):
            out.append("<<<"); i += 3
        elif text.startswith("<<", i):
            m = re.match(r"<<(-?)\s*(['\"]?)([A-Za-z_][A-Za-z0-9_]*)\2", text[i:])
            if not m:
                out.append("<<"); i += 2
                continue
            pending.append((m.group(3), bool(m.group(2)), bool(m.group(1))))
            out.append(f"<< __HEREDOC_{len(bodies) + len(pending) - 1}__")
            i += m.end()
        elif c == "\n":
            out.append(" ; "); i += 1  # an unquoted newline ends a command
            for end, was_quoted, strip_tabs in pending:
                body = []
                while i < n:
                    j = text.find("\n", i)
                    j = n if j == -1 else j
                    line, i = text[i:j], j + 1
                    if (line.lstrip("\t") if strip_tabs else line) == end:
                        break
                    body.append(line)
                bodies.append(("\n".join(body), was_quoted))
            pending = []
        else:
            out.append(c); i += 1
    if stack != ["top"]:
        raise Unparsable("unbalanced quote or substitution")
    bodies.extend(("", q) for _, q, _ in pending)
    return "".join(out), bodies


def split_operators(word):
    # shlex joins a run of operator characters (`&&(`, `)>`): split it back up.
    parts, i = [], 0
    while i < len(word):
        for op in OPERATORS:
            if word.startswith(op, i):
                parts.append(op)
                i += len(op)
                break
        else:
            parts.append(word[i])
            i += 1
    return parts


def tokens(text):
    """The words and operators of a command, the heredoc bodies, and the lifted
    raw text (quotes intact, for reading substitutions)."""
    text, bodies = lift(text.replace("\\\n", " "))
    raw = text
    # Mask substitutions (checked separately from raw) so shlex never sees
    # quotes nested inside them.
    for a, b in reversed(list(substitution_spans(text))):
        a, b = (a - 2, b + 1) if text[a - 2:a] == "$(" else (a - 1, b + 1)
        text = text[:a] + "__SUB__" + text[b:]  # the whole $( ) or `...` is one word
    text = text.replace("`", " ` ")
    lex = shlex.shlex(text, posix=True, punctuation_chars=True)
    lex.whitespace_split = True
    lex.commenters = ""
    try:
        words = list(lex)
    except ValueError as e:
        raise Unparsable(str(e))
    parts = [p for w in words for p in (split_operators(w) if w and set(w) <= set("();<>|&") else [w])]
    return parts, bodies, raw


def parse(text):
    """Simple commands (lists of words), the heredoc bodies, and the lifted raw
    text (quotes intact, for reading substitutions)."""
    parts, bodies, raw = tokens(text)
    cmds, cmd = [], []
    for part in parts:
        if part in SEPARATORS:
            if cmd:
                cmds.append(cmd)
            cmd = []
        else:
            cmd.append(part)
    if cmd:
        cmds.append(cmd)
    return cmds, bodies, raw


def substitutions(texts):
    """The outermost $( ) and backtick spans in each text, read from the raw
    text so quotes inside them survive. Single-quoted text is literal."""
    for text in texts:
        for a, b in substitution_spans(text):
            yield text[a:b]


def substitution_spans(text):
    # (start, end) of each outermost $( ) or backtick span, skipping single
    # quotes (literal) and $(( )) arithmetic, and following nested quotes.
    stack, start, i, n = [], None, 0, len(text)
    in_sub = lambda: any(x in ("$(", "`") for x in stack)
    while i < n:
        c, ctx = text[i], (stack[-1] if stack else None)
        if ctx == "'":
            if c == "'":
                stack.pop()
            i += 1
        elif c == "\\":
            i += 2
        elif ctx == "$((":
            if text.startswith("))", i):
                stack.pop(); i += 2
            else:
                i += 1
        elif text.startswith("$((", i):
            stack.append("$(("); i += 3
        elif text.startswith("$(", i):
            if not in_sub():
                start = i + 2
            stack.append("$("); i += 2
        elif c == "`":
            if ctx == "`":
                stack.pop()
                if not in_sub():
                    yield start, i
            else:
                if not in_sub():
                    start = i + 1
                stack.append("`")
            i += 1
        elif c == ")" and ctx == "$(":
            stack.pop()
            if not in_sub():
                yield start, i
            i += 1
        elif c == '"':
            if ctx == '"':
                stack.pop()
            else:
                stack.append('"')
            i += 1
        elif c == "'" and ctx != '"':
            stack.append("'"); i += 1  # inside double quotes an apostrophe is just a character
        else:
            i += 1


def name(word):
    return os.path.basename(word.lstrip("\\"))


def body_code(bodies, shell_fed):
    # Text in heredoc bodies that the shell runs: the whole body when it is fed
    # to a shell, and $( ) / backtick spans in a body with an unquoted delimiter.
    for text, was_quoted in bodies:
        if shell_fed:
            yield text
        if not was_quoted:
            yield from substitutions([text])


def inner_commands(cmd):
    # Command text this command runs: bash -c '...', eval ..., xargs CMD, $( ).
    names = [name(w) for w in cmd]
    for k, nm in enumerate(names):
        rest = cmd[k + 1:]
        if nm in SHELLS and "-c" in rest and rest.index("-c") + 1 < len(rest):
            yield rest[rest.index("-c") + 1]
        if nm == "eval":
            yield " ".join(rest)
        if nm == "xargs":
            inner = xargs_command(rest)
            if inner:
                yield " ".join(inner)


XARGS_VALUE_OPTS = {"-n", "-I", "-P", "-L", "-s", "-d", "-E", "-a", "--max-args", "--max-procs",
                    "--max-lines", "--max-chars", "--delimiter", "--arg-file", "--eof", "--replace"}


def xargs_command(args):
    # The command xargs runs, with its own options intact.
    i = 0
    while i < len(args) and args[i].startswith("-"):
        i += 2 if args[i] in XARGS_VALUE_OPTS else 1
    return args[i:]


def gh_subcommand(args):
    words, skip = [], False
    for a in args:
        if skip:
            skip = False
        elif a in GH_VALUE_FLAGS:
            skip = True
        elif not a.startswith("-"):
            words.append(a)
            if len(words) == 2:
                break
    return words


RAW_MERGE = re.compile(r"\bgh\b(\s+-\S+(\s+[^-\s]\S*)?)*\s+pr\b(\s+-\S+(\s+[^-\s]\S*)?)*\s+merge\b")


def is_merge(text, depth=0):
    try:
        cmds, bodies, raw = parse(text)
    except Unparsable:
        # Can't parse: fall back to a plain text check rather than block everything.
        return bool(RAW_MERGE.search(text) or ENDPOINT.search(text) or GRAPHQL.search(text))
    for cmd in cmds:
        for k, w in enumerate(cmd):
            nm = name(w)
            if nm == "gh" and gh_subcommand(cmd[k + 1:]) == ["pr", "merge"]:
                return True
            if nm in {"gh", "curl", "wget", "http", "https"} and any(
                    ENDPOINT.fullmatch(a) or GRAPHQL.search(a) for a in cmd[k + 1:]):
                return True
        if depth < 4 and any(is_merge(t, depth + 1) for t in inner_commands(cmd)):
            return True
    if depth < 4 and any(is_merge(t, depth + 1) for t in substitutions([raw])):
        return True
    shell_fed = any(name(w) in SHELLS for cmd in cmds for w in cmd)
    return depth < 4 and any(is_merge(t, depth + 1) for t in body_code(bodies, shell_fed))


GH_READ = {"pr": {"view", "list", "status", "checks", "diff", "create", "edit", "comment", "review", "ready"},
           "issue": {"view", "list", "status", "create", "edit", "comment"},
           "repo": {"view"}, "run": {"view", "list", "watch"}, "release": {"view", "list"},
           "auth": {"status"}, "search": None, "browse": None}
GH_FIELD_FLAGS = ("-f", "-F", "--field", "--raw-field", "--input")


def gh_read_only(args):
    words = gh_subcommand(args)
    if words[:1] == ["api"]:
        method = None
        for k, a in enumerate(args):
            if a in {"-X", "--method"} and k + 1 < len(args):
                method = args[k + 1]
            elif a.startswith("--method="):
                method = a.split("=", 1)[1]
            elif a.startswith("-X") and len(a) > 2:
                method = a[2:]
        if method is None and any(a == f or a.startswith(f + "=") or (len(f) == 2 and a.startswith(f) and len(a) > 2)
                                  for a in args for f in GH_FIELD_FLAGS):
            method = "POST"  # gh api sends a POST when fields are given
        return (method or "GET").upper() == "GET"
    if not words:
        return True
    allowed = GH_READ.get(words[0], set())
    return allowed is None or (len(words) > 1 and words[1] in allowed)


def git_read_only(args):
    if any(a in {"-c", "--config-env", "--ext-diff"} or a.startswith(
            ("--output", "--config-env=", "--upload-pack", "--receive-pack", "--exec", "-O",
             "--open-files-in-pager")) for a in args):
        return False  # config, external diff or an output file can run commands or write
    skip = False
    for a in args:
        if skip:
            skip = False
        elif a in GIT_VALUE_OPTS:
            skip = True
        elif not a.startswith("-"):
            return a in GIT_READ
    return True


def read_only(cmd):
    if any(re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*=.*", w) for w in cmd[:1]):
        return False  # an environment prefix can change what a program does
    words = [w for w in cmd if w not in KEYWORDS]
    if not words:
        return True
    prog, args = name(words[0]), words[1:]
    flags = [a for a in args if a.startswith("-")]
    if prog == "find":
        return not any(a.startswith(("-delete", "-exec", "-ok", "-fprint", "-fls")) for a in args)
    if prog == "sort":
        return not any(re.fullmatch(r"-[A-Za-z]*o.*", a) or a.startswith("--o") for a in flags)
    if prog == "uniq":
        return len([a for a in args if not a.startswith("-")]) < 2  # a second operand is the output file
    if prog == "tree":
        return not any(re.fullmatch(r"-[A-Za-z]*o.*", a) or a.startswith("--o") for a in flags)
    if prog in {"rg", "ag"}:
        return not any(a.startswith("--pre") for a in flags)
    if prog == "git":
        return git_read_only(args)
    if prog == "gh":
        return gh_read_only(args)
    if prog == "xargs":
        inner = xargs_command(args)
        return not inner or read_only(inner)
    return prog in READ_ONLY


def redirects_to_file(words):
    for k, w in enumerate(words):
        if w in REDIRECTS:
            target = words[k + 1] if k + 1 < len(words) else ""
            if w == ">&" and (target.isdigit() or target == "-"):
                continue  # >&2, >&- duplicate or close a descriptor
            if target not in {"/dev/null", "&"}:
                return True
    return False


def may_write(text, depth=0):
    try:
        cmds, bodies, raw = parse(text)
    except Unparsable:
        return True  # fail closed: ask
    for cmd in cmds:
        if redirects_to_file(cmd) or not read_only(cmd):
            return True
        if depth < 4 and any(may_write(t, depth + 1) for t in inner_commands(cmd)):
            return True
    if depth < 4 and any(may_write(t, depth + 1) for t in substitutions([raw])):
        return True
    return depth < 4 and any(may_write(t, depth + 1) for t in body_code(bodies, False))


MENTION = re.compile(r"\bdecisions\b")
# Ends one pipeline: what runs after it gets nothing from it but its exit status.
LIST_SEPARATORS = {";", "&", "&&", "||", ";;"}
# Shell syntax that carries words between commands: loops, branches, groups,
# functions, subshells and process substitution.
COMPOUND = {"(", ")", "{", "}", "while", "until", "for", "select", "if", "case", "function", "do", "then"}
HEREDOC = re.compile(r"__HEREDOC_(\d+)__")


def pipelines(parts):
    # Simple commands grouped into pipelines; None when compound syntax is used.
    groups, group, cmd = [], [], []
    for part in parts:
        if part in COMPOUND or (not cmd and part in KEYWORDS - {"!", "time", "$"}):
            return None
        if part in SEPARATORS:
            if cmd:
                group.append(cmd)
            cmd = []
            if part in LIST_SEPARATORS and group:
                groups.append(group)
                group = []
        else:
            cmd.append(part)
    if cmd:
        group.append(cmd)
    if group:
        groups.append(group)
    return groups


def names_decisions(cmd, bodies):
    # A command's words, and any heredoc it reads, mention a decisions folder.
    texts = list(cmd) + [bodies[int(m.group(1))][0] for w in cmd for m in HEREDOC.finditer(w)
                         if int(m.group(1)) < len(bodies)]
    return any(MENTION.search(t) for t in texts)


def command_may_write(cmd):
    if redirects_to_file(cmd) or not read_only(cmd):
        return True
    return any(may_write(t, 1) for t in inner_commands(cmd))


def decisions_ask(text):
    """Whether a shell command may write to a decisions folder, so the human is asked.

    Only a pipeline that names a decisions folder and has a command that may
    write can write there: a reader elsewhere in the same command (`cat` of an
    ADR, then a commit of code) can't hand the path to a later writer. Where
    the path could travel by other means (cd, a variable, a substitution, a
    loop or group), the whole command is judged as one, as before."""
    if not MENTION.search(text):
        return False
    try:
        parts, bodies, raw = tokens(text)
    except Unparsable:
        return True  # fail closed: ask
    groups = pipelines(parts)
    cmds = [cmd for group in groups or [] for cmd in group]
    passes_path_on = groups is None or any(
        MENTION.search(t) for t in substitutions([raw] + [b for b, quoted in bodies if not quoted])) or any(
        names_decisions(cmd, bodies) and (
            name(cmd[0]) in {"cd", "pushd", "export", "declare", "typeset", "local", "readonly", "read", "alias"}
            or (name(cmd[0]) == "printf" and any(w.startswith("-v") for w in cmd[1:]))
            or re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*\+?=.*", cmd[0]))
        for cmd in cmds if cmd)
    if passes_path_on:
        return may_write(text)
    return any(any(names_decisions(cmd, bodies) for cmd in group) and any(command_may_write(cmd) for cmd in group)
               for group in groups)


ASK = {"hookSpecificOutput": {
    "hookEventName": "PreToolUse",
    "permissionDecision": "ask",
    "permissionDecisionReason": "This shell command mentions a decisions folder and may change it. "
        "ADRs are written only via the bamboo:adr skill, after the human approves the text.",
}}

if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else ""
    if mode not in {"merge", "decisions"}:
        sys.exit(f"unknown mode {mode!r}")
    cmd = json.load(sys.stdin).get("tool_input", {}).get("command", "")
    if mode == "merge" and is_merge(cmd):
        print("Blocked: merge PRs only with mcp__github__merge_pull_request, so the bamboo "
              "merge guard checks them (see the bamboo:pr skill). If this command does not "
              "merge, its quoting could not be parsed: fix the quotes.", file=sys.stderr)
        sys.exit(2)
    if mode == "decisions" and decisions_ask(cmd):
        print(json.dumps(ASK))
