# Proposal

## Why

Инструкции Taskfile, cloud-init и контейнерных workflow хранят текст в разных полях. Для некоторых из них список задаёт аргументы процесса.

## What Changes

- Поддержать строковые задачи Taskfile и cloud-init.
- Учитывать интерпретатор в Argo Workflows и Tekton.

## Capabilities

### New Capabilities

### Modified Capabilities

- `shell-detection` — задачи и скрипты контейнеров.

## Impact

Этап 5.2 следует за 5.1. Изменятся проверки структуры в `src/detection.ts` и тестовые примеры.
