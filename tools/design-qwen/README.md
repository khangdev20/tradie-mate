# design-qwen

MCP server with one tool, `edit_design(file, instruction)`. It asks Qwen to rewrite a file in `design/` and returns only a short summary, so the HTML never passes through Claude.

## Setup

1. Get a DashScope (Alibaba Cloud Model Studio) API key.
2. Run a quick test from this folder:

   ```
   QWEN_API_KEY=sk-... node test.mjs Settings.dc.html "Add a toggle called Dark mode under Notifications"
   ```

3. Add it to Claude as a local MCP server (stdio):

   ```
   command: node
   args:    /Users/lenhutkhangvo/Developer/tradie-mate/tools/design-qwen/server.mjs
   env:     QWEN_API_KEY=sk-...   QWEN_MODEL=qwen-max
   ```

## Environment

| Variable | Default | Meaning |
|---|---|---|
| `QWEN_API_KEY` | none | Required |
| `QWEN_MODEL` | `qwen-max` | Any model name your account supports |
| `QWEN_BASE_URL` | `https://dashscope-intl.aliyuncs.com/compatible-mode/v1` | OpenAI-compatible endpoint (use the `dashscope` host for mainland China) |
| `DESIGN_DIR` | `../../design` | Folder with the `.dc.html` files |

## Safety

- Only `*.dc.html` files inside `design/` can be edited.
- The result is checked (x-dc wrapper, script block, balanced divs). If the check fails, the original is untouched and the output is saved as `<file>.rejected.html`.
- Every applied edit keeps a copy of the previous file in `design/.backup/`.
- Never commit your API key.

## Publishing

After an edit, ask Claude to publish the file with `publish_files` (patch mode) using the path in the tool's reply.
