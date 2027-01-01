# Shell in YAML

VS Code highlights YAML and Bash out of the box, but it typically treats Bash scripts embedded in YAML as plain strings. **Shell in YAML** automatically highlights Bash and sh syntax inside YAML files across 15 formats. No setup required.

![GitLab CI in VS Code with shell highlighting for the if condition, echo, deploy.sh and the CI_COMMIT_TAG variable inside script](https://raw.githubusercontent.com/kefirchick/shell-in-yaml/main/docs/examples/deploy.png)

## Supported formats

- **CI/CD** — GitHub Actions, GitLab CI, Azure Pipelines, CircleCI, Bitbucket Pipelines, AWS CodeBuild, Drone CI, Buildkite
- **Infrastructure** — Docker Compose, Kubernetes, Ansible, cloud-init
- **Tasks and workflows** — Taskfile, Argo Workflows, Tekton

In any `.yml` or `.yaml` file, Shell in YAML also recognizes explicit shell commands, shell shebangs, `.sh` keys, `run` with `shell`, and `content` with a `.sh` path.

Using your own YAML structure? [Configure custom fields and exclusions](https://github.com/kefirchick/shell-in-yaml/blob/main/docs/guide.md#configuration).

[Guide and examples](https://github.com/kefirchick/shell-in-yaml/blob/main/docs/guide.md) · [Troubleshooting](https://github.com/kefirchick/shell-in-yaml/blob/main/docs/guide.md#troubleshooting)
