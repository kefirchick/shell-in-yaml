# Spec Delta

## ADDED Requirements

### Requirement: CircleCI
Расширение SHALL в `.circleci/config.yml` или `.yaml` у заданий `jobs.*` с `docker` выбирать строковые `steps.*.run` и `steps.*.run.command`, если `run.shell` отсутствует или равен sh, bash либо абсолютному пути к ним.

#### Scenario: Команды CircleCI
- **WHEN** в `steps` есть `run: echo $A` и `run: {name: test, command: echo $B}`
- **THEN** выбраны обе команды без имени шага

#### Scenario: Границы правила CircleCI
- **WHEN** у `run.command` задан `shell: pwsh` или такой же шаг находится в `notes.yaml`
- **THEN** новое правило не выбирает эти значения

### Requirement: Bitbucket Pipelines
Расширение SHALL в `bitbucket-pipelines.yml` и `.yaml` выбирать строки списков `script` и `after-script` в `step` под `pipelines` и `definitions.steps`, включая шаги внутри `parallel` и `stage`.

#### Scenario: Команды Bitbucket Pipelines
- **WHEN** у шага `pipelines.default` в `script` есть `echo $TAG` и объект `pipe`, а в `after-script` есть `echo $END`
- **THEN** выбраны две строки без параметров `pipe`

#### Scenario: Границы правила Bitbucket Pipelines
- **WHEN** команды записаны в `step.name` или `pipe.variables`
- **THEN** новое правило не выбирает эти значения

### Requirement: AWS CodeBuild
Расширение SHALL в `buildspec.yml` или `.yaml` выбирать строки из списков `commands` и `finally` фаз `install`, `pre_build`, `build`, `post_build` под `phases`, если `env.shell` отсутствует или задан как `bash`, `sh` или `/bin/sh`.

#### Scenario: Команды AWS CodeBuild
- **WHEN** в фазе `build` команды `echo $A` и `echo $B` разнесены между двумя списками
- **THEN** выбраны обе строки

#### Scenario: Границы правила AWS CodeBuild
- **WHEN** указан `env.shell: powershell.exe` или список находится в `artifacts`
- **THEN** новое правило не выбирает эти значения

### Requirement: Drone CI
Расширение SHALL для `kind: pipeline` с `type: docker` в `.drone.yml` или `.yaml` выбирать строки списка `steps.*.commands`, если `platform.os` отсутствует или равен `linux`.

#### Scenario: Команды Drone CI
- **WHEN** два шага Linux содержат `echo $A` и `echo $B`
- **THEN** выбраны обе команды

#### Scenario: Границы правила Drone CI
- **WHEN** указан `platform.os: windows` либо `commands` находится в `settings`
- **THEN** новое правило не выбирает эти значения

### Requirement: Buildkite
Расширение SHALL в `.buildkite/pipeline.yml` и `.yaml` выбирать строку или список строк `command` и `commands` в элементах `steps` и их группах `steps.*.steps`, если у шага не задан `plugins` и нет явного указания `agents.os` вне `linux` и `darwin`.

#### Scenario: Команды Buildkite
- **WHEN** у обычного шага `command: echo $A`, у сгруппированного `commands: [echo $B]`
- **THEN** выбраны обе команды

#### Scenario: Границы правила Buildkite
- **WHEN** текст находится в `label` или команда относится к шагу с `plugins`
- **THEN** новое правило не выбирает эти значения
