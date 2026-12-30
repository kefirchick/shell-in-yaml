# Shell in YAML

## Концепция

Shell in YAML автоматически подсвечивает встроенные скрипты Bash и sh в YAML в VS Code.
В большинстве распространённых случаев достаточно установить расширение, независимо
от технологического стека проекта.

## Принципы

- Не требовать изменений YAML, специальных комментариев или обязательной настройки.
- Определять скрипты по явным признакам интерпретатора, имени файла и структуре известных форматов. Не угадывать язык по синтаксису произвольного текста.
- При неоднозначности сохранять оформление YAML. Для нестандартных полей поддерживать пользовательские правила.
- Сохранять языковой режим документа и подсветку других расширений за пределами скрипта.
- Подсвечивать исходный текст без выполнения команд, вычисления подстановок и сборки итоговой конфигурации.

Линтинг, форматирование, автодополнение и подсветка других языков программирования пока вне рамок проекта.

## Этапы разработки

| Этап | Содержание | Статус |
| --- | --- | --- |
| [0](changes/archive/2026-12-29-add-shell-in-yaml-mvp/proposal.md) | MVP. GitLab CI, локальные якоря, shebang, ключи `.sh`, пользовательские правила и подсветка в исходных позициях YAML | Завершён |
| 1.1 | Явные вызовы `sh` и `bash` в списках, паре `command` и `args` и строках запуска ([`detect-shell-invocations`](changes/archive/2026-12-30-detect-shell-invocations/proposal.md)) | Завершён |
| До 1.2 | Автотесты распознавания скриптов, типов токенов и их позиций в исходном YAML ([`add-automated-tests`](changes/archive/2026-12-30-add-automated-tests/proposal.md)) | Завершён |
| 1.2 | Определение языка скрипта `run` по соседнему полю `shell` ([`detect-run-by-shell`](changes/archive/2026-12-30-detect-run-by-shell/proposal.md)) | Завершён |
| 1.3 | Определение скрипта в `content` по соседнему полю `path` с окончанием `.sh` ([`detect-content-by-path`](changes/archive/2026-12-30-detect-content-by-path/proposal.md)) | Завершён |
| 2.1 | Подсветка скриптов в файлах `.yml` и `.yaml` независимо от языкового режима VS Code ([`support-all-yaml-language-modes`](changes/archive/2026-12-30-support-all-yaml-language-modes/proposal.md)) | Завершён |
| [2.2](changes/archive/2026-12-30-preserve-existing-semantic-highlighting/proposal.md) | Сохранение подсветки других расширений VS Code при конфликте поставщиков | Завершён |
| [2.3](changes/add-highlighting-exclusions/proposal.md) | Исключения для полей, файлов и языковых режимов | Проверен |
| [3.1](changes/detect-ci-steps/proposal.md) | Шаги GitHub Actions и Azure Pipelines, хуки GitLab CI | Проверен |
| [3.2](changes/detect-infrastructure-scripts/proposal.md) | Проверки Docker Compose, команды Kubernetes и модули Ansible | Проверен |
| [4](changes/preserve-template-expressions/proposal.md) | Совместная подсветка shell и выражений GitHub Actions, GitLab CI, Jinja2, Azure Pipelines и Docker Compose | Проверен |
| [5.1](changes/detect-pipeline-commands/proposal.md) | CircleCI, Bitbucket Pipelines, AWS CodeBuild, Drone CI и Buildkite | Проверен |
| [5.2](changes/detect-task-and-container-scripts/proposal.md) | Taskfile, cloud-init, Argo Workflows и Tekton | Проверен |
| [5.3](changes/assess-helm-support/proposal.md) | Исследование Helm и критерии допуска отдельных сценариев | Проверен |
| [6.1](changes/verify-editor-resilience/proposal.md) | Производительность, незавершённый YAML, темы, совместимость и ложные срабатывания | Проверен |
| [6.2](changes/prepare-marketplace-package/proposal.md) | Руководство по поддерживаемым сценариям и проверка пакета VSIX перед публикацией в Marketplace | Проверен |

## Как продолжить работу

Задачи этапов 2.3–6.2 выполнены и проверены. Следующий шаг — проверить изменения
OpenSpec перед синхронизацией требований и архивированием в порядке таблицы.
Статус «Проверен» означает, что изменение остаётся открытым до архивирования.

- [Руководство и примеры](../README.md)
- [Результаты исследования Helm](../docs/helm-assessment.md)
- [Протокол испытаний и ограничения выпуска](../docs/release-checks.md)

Локальный VSIX проверен. Публикация в Marketplace ожидает подтверждения данных
издателя, репозитория и лицензии. Поддержка Helm требует отдельного решения.

Перед началом каждого этапа сверить его с действующими требованиями в `openspec/specs/`
и открытыми изменениями из `openspec list`. Для каждого нового правила добавлять
автотесты распознавания и исходных позиций вместе с реализацией.
После архивирования обновить ссылку, статус этапа и следующий шаг.
