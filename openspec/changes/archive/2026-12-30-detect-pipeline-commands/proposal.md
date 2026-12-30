# Proposal

## Why

Ключи `run`, `commands` и `script` встречаются и вне CI. Контекст пайплайна позволяет добавить пять форматов без глобального расширения списка ключей.

## What Changes

- Распознавать шаги CircleCI, Bitbucket Pipelines и AWS CodeBuild.
- Добавить команды Drone CI и Buildkite, сохраняя границы строк и списков.

## Capabilities

### New Capabilities

### Modified Capabilities

- `shell-detection` — шаги пяти дополнительных систем сборки.

## Impact

Этап 5.1 использует механизм выбора и проекции этапов 3–4. Изменятся детектор и тесты, без новых настроек.
