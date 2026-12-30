# Proposal

## Why

В workflow без локального `shell` пропускаются шаги с унаследованным Bash. В GitLab и Azure часть команд находится глубже поддерживаемых секций.

## What Changes

- Учитывать настройки запуска GitHub Actions и статический Linux runner.
- Поддержать GitLab `hooks.pre_get_sources_script` и явные шаги Bash Azure Pipelines.
- Оставить неоднозначные платформы без нового автоматического выбора.

## Capabilities

### New Capabilities

### Modified Capabilities

- `shell-detection` — дополнительные источники команд в трёх системах CI.

## Impact

Этап 3.1 после 2.3. Потребуются контекст файла из `src/extension.ts`, обход в `src/detection.ts` и тесты обоих уровней. Конфигурация пользователя сохраняется.
