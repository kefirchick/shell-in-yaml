# Spec Delta

## ADDED Requirements

### Requirement: Шаги GitHub Actions
Расширение SHALL в `.github/workflows/*.{yml,yaml}` выбирать строку `jobs.*.steps.*.run` по первому заданному `shell` шага, `defaults.run.shell` задания или workflow. Допустимы точные bash, sh и абсолютные пути к ним. При отсутствии всех трёх достаточно строкового `runs-on` задания вида `ubuntu-latest` или `ubuntu-NN.NN`.

#### Scenario: Наследование
- **WHEN** у workflow задан `pwsh`, у задания по умолчанию `bash`, в шаге `run: echo $TAG`
- **THEN** выбрана вся команда, локальный `shell: python` снимает выбор

#### Scenario: Платформа
- **WHEN** шаг без настроек shell запускается на `ubuntu-24.04`
- **THEN** команда выбрана, замена на `windows-latest` или выражение матрицы убирает выбор

#### Scenario: Неизвестная оболочка
- **WHEN** при `ubuntu-latest` задан динамический `defaults.run.shell`
- **THEN** новое правило пропускает шаг

### Requirement: Хуки GitLab CI
Расширение SHALL выбирать строки и вложенные списки `hooks.pre_get_sources_script` у заданий, скрытых шаблонов и `default` на верхнем уровне по тем же ограничениям имён, что для `before_script`.

#### Scenario: Подготовка исходников
- **WHEN** `.base.hooks.pre_get_sources_script` и `default.hooks.pre_get_sources_script` ссылаются на список с `echo $TAG`
- **THEN** команда выбрана один раз в определении

#### Scenario: Переменные
- **WHEN** такое поле находится внутри `variables.hooks`
- **THEN** поле пропущено

### Requirement: Шаги Bash Azure Pipelines
Расширение SHALL в файлах `azure-pipelines*.yml` и `azure-pipelines*.yaml` выбирать строку `bash` шага или `inputs.script` при `task: Bash@3` и `inputs.targetType: inline` в `steps` корня, `jobs.*` или `stages.*.jobs.*`.

#### Scenario: Два вида шага
- **WHEN** в `steps` есть `bash: echo $A` и встроенный скрипт `echo $B` задачи Bash@3
- **THEN** выбраны обе команды

#### Scenario: Файловая задача
- **WHEN** у Bash@3 указан `targetType: filePath` или шаг содержит только `pwsh`
- **THEN** ни путь, ни код PowerShell не выбраны
