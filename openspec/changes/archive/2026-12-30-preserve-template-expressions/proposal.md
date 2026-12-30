# Proposal

## Why

TextMate видит шаблон как часть Bash. Кавычки и переменные внутри выражения могут исказить подсветку следующей команды.

## What Changes

- Сохранить оформление шаблонов в GitHub Actions, GitLab CI, Jinja2, Azure Pipelines и Compose.
- Оставить обычные подстановки shell доступными в том же скрипте.

## Capabilities

### New Capabilities

### Modified Capabilities

- `shell-highlighting` — границы токенов рядом с шаблонами.

## Impact

Этап 4 после 3.2. Между выбором скрипта и `projectTokens` появится обработка интервалов. Затронуты `src/detection.ts`, `src/extension.ts`, `src/shell.ts` и тесты позиций.
