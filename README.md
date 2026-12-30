# CodeFixer — Online Code Fixer

Paste broken code, pick **Fix**, **Review** or **Explain**, and get back corrected code, a line-by-line diff, a list of issues and a clear explanation.

- **Works instantly with zero setup** — a built-in, deterministic rules engine fixes common bugs in JavaScript, TypeScript, Python, HTML, CSS, JSON and SQL.
- **Optional AI superpowers** — add any OpenAI-compatible API key to `.env` and an LLM handles deeper semantic fixes, reviews and explanations. If the AI call fails, the server automatically falls back to the local rules engine and tells you why.
- **No database, no accounts** — history is saved in your browser's `localStorage` only.

![stack](https://img.shields.io/badge/stack-Node.js%20%2B%20Express%20%2B%20vanilla%20JS-6d8bff)

## Features

| Area | What you get |
| --- | --- |
| Editor | Code editor with line numbers, Tab-to-indent, `Ctrl+Enter` to run, auto-detect language, 6 broken sample snippets |
| Actions | **Fix** (rewrite the code), **Review** (find problems, never edits code), **Explain** (walk through the code, never edits code) |
| Results | Fixed code, colored line diff with add/remove counts, severity-tagged issue list, markdown explanation |
| Output tools | Copy to clipboard, download as a file, "Use as input" to apply the fix back into the editor |
| History | Last 12 runs saved locally; click a card to restore its code and results |
| Engine status | Live pill showing "AI ready · model" or "Local rules mode" |
| Safety | Input validation, size limits, HTML-escaped rendering of all results, API keys stay server-side |

## Quick start

Requires **Node.js 20.12+** (Node 24 recommended).

```bash
npm install
npm start
```

Open <http://localhost:3000>. No API key is needed — you start in **Local rules mode**.

> On Windows PowerShell, if `npm` is blocked by the execution policy, use `npm.cmd install` and `npm.cmd start` instead.

## Enable AI (optional)

1. Copy `.env.example` to `.env`.
2. Set your key and, if needed, the provider details:

```ini
PORT=3000
OPENAI_API_KEY=sk-...
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-4o-mini
```

3. Restart the server. The pill in the header should now read **AI ready · gpt-4o-mini**.

`OPENAI_BASE_URL` accepts any OpenAI-compatible chat completions endpoint — OpenAI, OpenRouter, Groq, Together, DeepSeek, Ollama (`http://localhost:11434/v1`), LM Studio, etc. For local Ollama you can set any non-empty `OPENAI_API_KEY`.

**Fallback behavior:** if the AI provider errors, times out (60 s), returns invalid JSON or is unreachable, the request still succeeds using the local rules engine, with a yellow notice explaining what happened.

## Actions

| Action | Behaviour |
| --- | --- |
| **Fix** | Returns the complete corrected code. Local mode applies safe deterministic rewrites; AI mode makes minimal semantic fixes. |
| **Review** | Returns issues + an assessment. The code is **never** modified in either mode (the server enforces this, even if the model tries). |
| **Explain** | Explains what the code does and notes bugs. The code is **never** modified. |

## What the local rules engine fixes

| Language | Auto-fixes | Findings / warnings |
| --- | --- | --- |
| JavaScript / TypeScript | `var` → `let` → `const` when never reassigned, `==`/`!=` → `===`/`!==` (keeps `== null`), removes `debugger`, whitespace tidy | `console.log` left in code, assignment inside `if`/`while`, unbalanced brackets |
| Python | Missing `:` on block statements, `== None` → `is None`, Python 2 `print` → `print()`, bare `except:` → `except Exception:`, tabs → 4 spaces | Mutable default arguments, `eval`/`exec`, unbalanced brackets |
| HTML | Missing `<!DOCTYPE html>`, missing `lang` on `<html>`, missing `alt` on `<img>`, blank-line/whitespace tidy | Unclosed/mismatched tags, inline event handlers, missing viewport meta |
| CSS | Missing semicolons, duplicate semicolons, whitespace tidy | Unbalanced braces |
| JSON | Formats valid JSON; repairs comments, trailing commas, single quotes, unquoted keys, `True/False/None` | Explains exactly what was repaired, or the parse error if it can't be fixed |
| SQL | Uppercases keywords, adds the terminating semicolon | `DELETE`/`UPDATE` without `WHERE`, `SELECT *` |

String literals, template literals, regex literals and comments are masked out before regex-based rules run, so code inside them is not rewritten. Review the **Diff** tab after every fix.

Detection of language works when set to **Auto-detect**; you can always pick a language explicitly.

## API

### `GET /api/health`

```json
{ "ok": true, "engine": "ai", "aiConfigured": true, "model": "gpt-4o-mini" }
```

### `POST /api/fix`

Request:

```json
{
  "code": "var x = 1;\nconsole.log(x == 1);\n",
  "language": "auto",
  "action": "fix"
}
```

- `code` — required, non-empty string, max 60,000 characters.
- `language` — `auto` (default), `javascript`, `typescript`, `python`, `html`, `css`, `json`, `sql`, `plaintext`.
- `action` — `fix` (default), `review`, `explain`.

Response (`200`):

```json
{
  "engine": "local",
  "language": "javascript",
  "action": "fix",
  "fixedCode": "const x = 1;\nconsole.log(x === 1);\n",
  "changed": true,
  "issues": [
    { "severity": "warning", "message": "Replaced loose equality '==' with strict '==='.", "line": 2 }
  ],
  "explanation": "Applied **2** groups of local fixes:\n\n- ..."
}
```

In AI mode the response also contains `"model"`, and `"engine": "ai"`. On fallback it contains `"engine": "local"` plus a `"notice"` explaining the AI failure. Review/explain responses additionally include `"wouldChange"`.

Errors use standard HTTP status codes with `{ "error": "message" }` — `400` for validation problems, `413` for oversized code or payload, `404` for unknown API routes, `500` for unexpected failures.

## Project structure

```
server.js                 Express server, static hosting, /api routes, validation, AI->local fallback
src/
  aiFixer.js              OpenAI-compatible chat completions client + strict JSON parsing
  localFixer.js           Orchestrator: language detection, action handling, explanations
  local/
    utils.js              line/offset helpers, edit application, bracket balance, whitespace tidy
    maskers.js            JS/Python/CSS/SQL/JSON string & comment maskers
    js.js                 JavaScript / TypeScript rules
    python.js             Python rules
    html.js               HTML rules + tag balance checker
    css.js                CSS rules
    json.js               JSON formatter + repair pipeline
    sql.js                SQL rules
public/
  index.html              App shell
  styles.css              Dark responsive theme
  samples.js              Broken sample snippets
  render.js               Safe markdown renderer + LCS line diff
  app.js                  UI logic, API calls, history
test/
  localFixer.test.mjs     Unit tests for every language (node:test)
  api.smoke.mjs           HTTP smoke test against a running server
  mock-ai.mjs             Mock OpenAI-compatible server for tests
  ai.smoke.mjs            AI path + fallback smoke test
.env.example              Configuration template
```

## Testing

```bash
npm test
```

Runs 15 unit tests covering all local rules (including masking of strings/comments, multi-line CSS values, JSON repair, review/explain immutability and language detection).

Manual smoke tests against a running server:

```bash
# terminal 1
PORT=3210 npm start
# terminal 2
node test/api.smoke.mjs http://localhost:3210
```

AI-path smoke test (mock provider, no real key needed):

```bash
# terminal 1
node test/mock-ai.mjs 4599
# terminal 2 (PowerShell: $env:PORT='3211'; $env:OPENAI_API_KEY='test-key'; ...)
PORT=3211 OPENAI_API_KEY=test-key OPENAI_BASE_URL=http://localhost:4599/v1 OPENAI_MODEL=mock-model npm start
# terminal 3
node test/ai.smoke.mjs http://localhost:3211
```

## Limitations & notes

- The local engine is a deterministic helper, not a compiler or full linter. It does not type-check, run code, or understand program semantics — that is what the AI mode is for.
- Local rules are deliberately conservative (for example, `let` → `const` is skipped for multi-declarator statements and reassigned variables), but always review the diff before shipping fixed code.
- The AI provider receives the code you submit; don't paste secrets unless you trust the provider.
- The server stores nothing. History lives in the browser's `localStorage` and can be cleared from the UI.
- The API has no authentication; it is meant to run locally or behind your own auth/reverse proxy. If you deploy it publicly, add rate limiting and keep the API key in server-side environment variables.
