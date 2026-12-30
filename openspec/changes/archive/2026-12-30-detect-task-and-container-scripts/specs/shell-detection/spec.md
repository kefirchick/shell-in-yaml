# Spec Delta

## ADDED Requirements

### Requirement: Taskfile
Расширение SHALL в `Taskfile.yml`, `Taskfile.yaml` и вариантах `Taskfile.dist` с теми же расширениями при `version: '3'` или `version: 3` выбирать строку `tasks.*`, строки `tasks.*.cmds.*` и строковое поле `cmd` этих элементов.

#### Scenario: Команды Taskfile
- **WHEN** список `cmds` содержит `echo $A`, объект `{cmd: echo $B}` и `{task: other}`
- **THEN** подсвечены обе команды, имя другой задачи пропущено

#### Scenario: Границы правила Taskfile
- **WHEN** `echo $TAG` находится в `desc`, `vars` или в `cmds` файла `data.yml`
- **THEN** новое правило не выбирает эти значения

### Requirement: cloud-init
Расширение SHALL в YAML с первой строкой `#cloud-config` выбирать только строковые элементы корневых списков `bootcmd` и `runcmd`. Для вложенных списков сохраняется общее правило явного вызова.

#### Scenario: Команды cloud-init
- **WHEN** в `runcmd` записаны `echo $A` и `[sh, -c, echo $B]`
- **THEN** выбраны первая строка и только аргумент `echo $B`

#### Scenario: Границы правила cloud-init
- **WHEN** есть вложенный `[echo, $A]` либо строка `bootcmd` в документе без заголовка
- **THEN** новое правило не выбирает эти значения

### Requirement: Argo Workflows
Расширение SHALL в группе `argoproj.io/` для `Workflow`, `WorkflowTemplate` и `ClusterWorkflowTemplate` выбирать строку `spec.templates.*.script.source` при одноэлементном `script.command` с sh, bash или абсолютным путём к ним.

#### Scenario: Команды Argo Workflows
- **WHEN** у шаблона `command: [/bin/bash]` и `source: echo $TAG`
- **THEN** выбран только `source`

#### Scenario: Границы правила Argo Workflows
- **WHEN** указан `[python]` или одноимённое поле находится в `inputs`
- **THEN** новое правило не выбирает эти значения

### Requirement: Tekton
Расширение SHALL для `apiVersion` из группы `tekton.dev/` и `kind: Task` выбирать строки `spec.steps.*.script` без `command` и без shebang другого интерпретатора. Для `kind: Pipeline` применять то же правило к `spec.tasks.*.taskSpec.steps`.

#### Scenario: Команды Tekton
- **WHEN** шаг Task и встроенный шаг Pipeline содержат `script: echo $TAG`
- **THEN** подсвечены обе строки

#### Scenario: Границы правила Tekton
- **WHEN** блок начинается с `#!/usr/bin/python` либо задан `command: [pwsh]`
- **THEN** новое правило не выбирает эти значения
