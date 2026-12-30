# Shell in YAML

Расширение VS Code подсвечивает встроенные команды Bash и sh в исходном YAML. Файл остаётся в выбранном языковом режиме. Расширение не исполняет команды, не вычисляет переменные и не загружает другие файлы конфигурации.

## Быстрый старт

В VS Code 1.90 или новее откройте меню панели расширений и выберите **Install from VSIX…**. Укажите файл `shell-in-yaml-0.1.0.vsix`. Откройте `build.yml` и вставьте пример. Настройки для него не нужны.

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

Подсветка появится в определении якоря. Имя якоря, ссылки, индикатор блока и отступы останутся частью YAML. Повторные ссылки в одном документе не дублируют токены.

## Где появляется подсветка

В таблице приведены минимальные примеры для проверки подсветки. Это фрагменты для редактора, для запуска соответствующей системы могут понадобиться другие поля. Замените буквальный `\n` в примерах на перенос строки. Все примеры выделяют команду `echo` и переменную `$TAG`.

| Признак | Файл | YAML |
|---|---|---|
| Общий вызов | `a.yml` | `command: [sh, -c, echo $TAG]` |
| Запуск | `a.yml` | `{shell: bash, run: echo $TAG}` |
| Содержимое файла | `a.yml` | `{path: start.sh, content: echo $TAG}` |
| Ключ .sh | `a.yml` | `start.sh: echo $TAG` |
| Shebang | `a.yml` | `body: \|\n  #!/bin/sh\n  echo $TAG` |
| GitLab CI | `ci.yml` | `job: {hooks: {pre_get_sources_script: [echo $TAG]}}` |
| GitHub Actions | `.github/workflows/a.yml` | `jobs: {a: {runs-on: ubuntu-latest, steps: [{run: echo $TAG}]}}` |
| Azure Pipelines | `azure-pipelines.yml` | `steps: [{bash: echo $TAG}]` |
| Compose | `compose.yml` | `services: {api: {healthcheck: {test: [CMD-SHELL, echo $$TAG]}}}` |
| Kubernetes | `pod.yml` | `{apiVersion: v1, kind: Pod, spec: {containers: [{command: [/usr/bin/env, bash], args: [-c, echo $TAG]}]}}` |
| Ansible | `tasks/main.yml` | `- shell: echo $TAG` |
| CircleCI | `.circleci/config.yml` | `jobs: {a: {docker: [], steps: [{run: echo $TAG}]}}` |
| Bitbucket Pipelines | `bitbucket-pipelines.yml` | `pipelines: {default: [{step: {script: [echo $TAG]}}]}` |
| CodeBuild | `buildspec.yml` | `phases: {build: {commands: [echo $TAG]}}` |
| Drone CI | `.drone.yml` | `{kind: pipeline, type: docker, steps: [{commands: [echo $TAG]}]}` |
| Buildkite | `.buildkite/pipeline.yml` | `steps: [{commands: [echo $TAG]}]` |
| Taskfile | `Taskfile.yml` | `{version: 3, tasks: {a: echo $TAG}}` |
| cloud-init | `cloud.yml` | `#cloud-config\nruncmd: [echo $TAG]` |
| Argo Workflows | `argo.yml` | `{apiVersion: argoproj.io/v1alpha1, kind: Workflow, spec: {templates: [{script: {command: [bash], source: echo $TAG}}]}}` |
| Tekton | `task.yml` | `{apiVersion: tekton.dev/v1, kind: Task, spec: {steps: [{script: echo $TAG}]}}}` |

- Для `sh` и `bash` поддерживаются абсолютные пути, `-c`, `-ec`, `-lc`, раздельные списки `command` и `args` и строка вида `bash -c 'echo $TAG' worker`. Выбирается только аргумент со скриптом. Явный shebang другого языка исключает автоматический выбор.
- В GitLab CI распознаются также `before_script`, `script` и `after_script` в заданиях, скрытых шаблонах и `default`, независимо от имени файла. В GitHub Actions локальный `shell` имеет приоритет над настройками задания и workflow. Без них нужен статический Ubuntu runner. В Azure распознаётся также `Bash@3` с `targetType: inline`.
- Compose поддерживает строковый тест и пару `CMD-SHELL`. Обычная команда контейнера требует явного запуска оболочки. Ansible поддерживает `ansible.builtin.shell` и короткую форму в каталогах задач или секциях playbook с `hosts`.
- Для CircleCI требуется задание с `docker`, для Drone — конвейер Docker без указания другой ОС, для Taskfile — версия 3. Списки аргументов cloud-init требуют явного вызова shell. В Tekton поддерживаются также встроенные задачи Pipeline.

## Шаблоны

В шаге GitHub Actions `echo "${{ github.ref }} $TAG"` расширение оставляет выражение `${{ github.ref }}` теме или другому расширению. В GitLab CI аналогично обрабатывается `$[[ inputs.name ]]`, в Ansible — `{{ name }}`, `{% if ok %}` и `{# note #}`. В Azure краткое `$(date)` считается макросом, а `$(date -u)` остаётся командой. В Compose `$TAG` относится к шаблону, а `$$TAG` позволяет выделить переменную shell. Незакрытое выражение может скрыть остаток скрипта. Поддержка Helm не заявлена.

## Настройки

Для собственного поля `services.api.startup` в `ci/deploy.yaml` откройте папку проекта и добавьте в `.vscode/settings.json` следующие настройки.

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

```yaml
services:
  api:
    startup: echo $TAG
  worker:
    startup: echo $TAG
```

В режиме YAML подсвечивается только команда API. Чтобы отключить и её, замените `worker` на `*` в исключении. Изменения настроек применяются к открытым документам.

В правилах нужны маска файла относительно папки, путь через точку и язык `bash` или `sh`. Звёздочка в пути означает один ключ или индекс. Для исключения достаточно одного поля. Внутри объекта должны совпасть все указанные группы, в группе достаточно одного элемента. Объекты действуют независимо. Исключения приоритетнее правил и охватывают поддерево. Исключение ссылки оставляет другие использования якоря, исключение определения убирает их все. Без папки проекта доступны исключения по режиму и пути.

## Если подсветка не появилась

Проверьте расширение файла (`.yml` или `.yaml`), настройку `editor.semanticHighlighting.enabled` и активную тему. Цвета зависят от темы. Поставщик семантических токенов для конкретного языка или файла имеет приоритет, при конфликте подсветка shell может отсутствовать во всём документе. Типы токенов можно проверить командой **Developer: Inspect Editor Tokens and Scopes**.
