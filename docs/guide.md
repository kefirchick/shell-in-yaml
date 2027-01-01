# Shell in YAML guide

Shell in YAML highlights Bash and sh scripts in `.yml` and `.yaml` files without changing the VS Code language mode. It reads the source text without running commands, evaluating variables or loading other configuration files.

[Examples](#supported-formats) · [Configuration](#configuration) · [Troubleshooting](#troubleshooting)

## Getting started

Use VS Code 1.90 or later. To install a local build, choose **Install from VSIX…** in the Extensions view menu and select the `.vsix` file.

Open the [GitLab CI example](examples/deploy.yml) to try the script shown in the [README](../README.md). No configuration is required.

## Supported formats

The first five patterns work across YAML formats. The remaining examples rely on the file name, document structure or both. These minimal snippets demonstrate highlighting and may need more fields to run in their respective tools.

Replace each literal `\n` with a line break. Look for highlighting on `echo` and `$TAG` in each example.

| Pattern or format | File | YAML |
|---|---|---|
| Shell invocation | `a.yml` | `command: [sh, -c, echo $TAG]` |
| Explicit shell | `a.yml` | `{shell: bash, run: echo $TAG}` |
| File contents | `a.yml` | `{path: start.sh, content: echo $TAG}` |
| .sh key | `a.yml` | `start.sh: echo $TAG` |
| Shebang | `a.yml` | `body: \|\n  #!/bin/sh\n  echo $TAG` |
| GitLab CI | `ci.yml` | `job: {hooks: {pre_get_sources_script: [echo $TAG]}}` |
| GitHub Actions | `.github/workflows/a.yml` | `jobs: {a: {runs-on: ubuntu-latest, steps: [{run: echo $TAG}]}}` |
| Azure Pipelines | `azure-pipelines.yml` | `steps: [{bash: echo $TAG}]` |
| Docker Compose | `compose.yml` | `services: {api: {healthcheck: {test: [CMD-SHELL, echo $$TAG]}}}` |
| Kubernetes | `pod.yml` | `{apiVersion: v1, kind: Pod, spec: {containers: [{command: [/usr/bin/env, bash], args: [-c, echo $TAG]}]}}` |
| Ansible | `tasks/main.yml` | `- shell: echo $TAG` |
| CircleCI | `.circleci/config.yml` | `jobs: {a: {docker: [], steps: [{run: echo $TAG}]}}` |
| Bitbucket Pipelines | `bitbucket-pipelines.yml` | `pipelines: {default: [{step: {script: [echo $TAG]}}]}` |
| AWS CodeBuild | `buildspec.yml` | `phases: {build: {commands: [echo $TAG]}}` |
| Drone CI | `.drone.yml` | `{kind: pipeline, type: docker, steps: [{commands: [echo $TAG]}]}` |
| Buildkite | `.buildkite/pipeline.yml` | `steps: [{commands: [echo $TAG]}]` |
| Taskfile | `Taskfile.yml` | `{version: 3, tasks: {a: echo $TAG}}` |
| cloud-init | `cloud.yml` | `#cloud-config\nruncmd: [echo $TAG]` |
| Argo Workflows | `argo.yml` | `{apiVersion: argoproj.io/v1alpha1, kind: Workflow, spec: {templates: [{script: {command: [bash], source: echo $TAG}}]}}` |
| Tekton | `task.yml` | `{apiVersion: tekton.dev/v1, kind: Task, spec: {steps: [{script: echo $TAG}]}}}` |

### Shell commands

Shell in YAML recognizes `sh` and `bash`, including absolute paths, with `-c`, `-ec` or `-lc`. It handles separate `command` and `args` lists as well as strings such as `bash -c 'echo $TAG' worker`. Only the script argument gets shell highlighting. A shebang for a different language prevents automatic detection.

### YAML anchors and aliases

Try this in `build.yml`.

```yaml
shared: &build
  - echo "$TAG"
  - |
    if test -n "$TAG"; then
      echo "ready"
    fi

job:
  script: *build
```

The script is highlighted at the anchor definition. Anchor names, aliases, block indicators and indentation keep their YAML styling. Repeated aliases in the same document do not duplicate tokens.

Each object determines how it uses a shared list.

```yaml
shared: &list [sh, -c, echo $TAG]
a: {command: *list}
b: {command: [python], args: *list}
```

Only `a` runs a shell. Removing `a` leaves the Python arguments with YAML styling.

### CI and deployment rules

- **GitLab CI** recognizes `before_script`, `script` and `after_script` in jobs, hidden templates and `default`, regardless of file name. A `!reference` tag, its contents and aliases to it keep their YAML styling. The extension does not resolve references to other configuration sections.
- **GitHub Actions** uses the step's `shell` first, then job and workflow defaults. An explicit `bash -eo pipefail {0}` template also works with an absolute path to Bash. Without an explicit shell, the runner must be a static `ubuntu-latest`, `ubuntu-NN.NN`, `ubuntu-22.04-arm` or `ubuntu-24.04-arm`. Dynamic runners and custom labels require an explicit shell.
- **Azure Pipelines** also supports `Bash@3` with `targetType: inline`.
- **CircleCI** requires a job with `docker`. **Drone CI** requires a Docker pipeline without an explicit non-Linux OS.
- **Taskfile** requires version 3. **cloud-init** argument lists require an explicit shell invocation.
- **Ansible** supports `ansible.builtin.shell` and the short form in task directories or playbook sections with `hosts`.
- **Tekton** also supports tasks embedded in a Pipeline.

### Docker Compose

Health checks support a string or a `CMD-SHELL` pair. Regular container commands need an explicit shell invocation.

Within one service, you can combine `entrypoint: /bin/bash` with `command: [-c, 'echo $$TAG']`. The entrypoint can also be a list such as `[sh, -ec]`. Local aliases work. Only the script argument gets shell highlighting. Later arguments keep their YAML styling. This split form requires a list for `command` and does not follow a merged `entrypoint`.

In `compose.yml`, both services below share one highlighted command. Shell highlighting starts at the second dollar in `$$TAG`. Compose handles `$APP`, so it keeps its YAML styling.

```yaml
x-shared: &list [sh, -c, echo $$TAG $APP]
services:
  web: {command: *list}
  api: {command: *list}
```

### Argo Workflows

For `script.source`, use `command: [sh]` or `command: [sh, -c]`. Bash, absolute shell paths, `-ec` and `-lc` also work. For example, `script: {command: [sh, -c], source: echo $TAG}` highlights the entire source value. Extra command arguments or a shebang for another language prevent this match.

### Template expressions

The extension leaves template expressions to your theme or other extensions.

- In GitHub Actions, `echo "${{ github.ref }} $TAG"` keeps `${{ github.ref }}` separate from the shell variable.
- GitLab CI preserves `$[[ inputs.name ]]`. Ansible preserves `{{ name }}`, `{% if ok %}` and `{# note #}`.
- Azure Pipelines treats `$(date)` as a macro and `$(date -u)` as command substitution.
- Docker Compose treats `$TAG` as interpolation. Use `$$TAG` to pass a variable to the shell.

An unclosed template expression can suppress highlighting for the rest of the script. Helm templates are unsupported.

## Configuration

To highlight a custom field such as `services.api.startup` in `ci/deploy.yaml`, open the project folder and add these settings to `.vscode/settings.json`.

```json
{
  "shellInYaml.rules": [
    { "files": ["**/deploy.yaml"], "paths": ["services.*.startup"], "language": "bash" }
  ],
  "shellInYaml.exclusions": [
    { "files": ["**/deploy.yaml"], "paths": ["services.worker.startup"] },
    { "languageIds": ["plaintext"] },
    { "files": ["vendor/**"] }
  ]
}
```

Try the following in `ci/deploy.yaml`.

```yaml
services:
  api:
    startup: echo $TAG
  worker:
    startup: echo $TAG
```

In YAML mode, only the API command gets shell highlighting. Replace `worker` with `*` in the exclusion to disable highlighting for both services. Changes apply to open documents immediately.

### Rules and exclusions

- Each `shellInYaml.rules` entry requires `files` patterns relative to the workspace folder, dot-separated `paths` and a `language` of `bash` or `sh`. A path segment of `*` matches one key or array index.
- Each `shellInYaml.exclusions` entry needs at least one of `files`, `paths` or `languageIds`. All specified fields must match, and any item within each field can match. Entries apply independently.
- Exclusions override built-in and custom rules for the entire matching subtree. Excluding an alias leaves other uses of the anchor intact. Excluding the definition affects all uses.
- In multi-root workspaces, settings follow the folder containing the file. Outside a workspace folder, you can still exclude paths and language IDs.
- Rule arrays for `files` and `paths` each need at least one nonblank string. Invalid entries such as `{}` are skipped. A setting of the wrong list type acts as an empty list. Valid rules and built-in detection continue to work.

Exclusions also apply to intermediate aliases. List indices start at zero.

```yaml
body: &cmd echo $TAG
shared: &list [-c, *cmd]
job: {command: [sh], args: *list}
```

Any one of `job.args.1`, `shared`, `shared.1` or `body` in an exclusion's `paths` hides this command. If you add `other: {script: *cmd}`, excluding `shared` still allows highlighting through `other`. Excluding `body` hides the command for both jobs.

## Troubleshooting

1. Check that the file ends in `.yml` or `.yaml` and matches a [supported pattern](#supported-formats) or a custom rule. Restricted Mode is supported. You can leave workspace trust unchanged.
2. Make sure the built-in **Shell Script** extension is enabled. If it is disabled, Shell in YAML displays a warning. Enable it and reload the window.
3. Check `editor.semanticHighlighting.enabled` and your color theme. Colors depend on the theme. A semantic token provider for a specific language or file can take precedence and suppress shell highlighting throughout the document. Use **Developer: Inspect Editor Tokens and Scopes** to inspect token types.
4. If the shell grammar or WASM fails to load, check the **Shell in YAML** output channel. It logs the error without the YAML contents. Repair the VS Code and extension installations, then reload the window.
