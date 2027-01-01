# Приёмка Shell in YAML 0.1.0 от 30 декабря 2026

**Рекомендация — отложить публикацию.** В обычных проектах базовая подсветка работает во всех шести конфигурациях. До выпуска стоит устранить задержки на повторных ссылках, потерю всей подсветки из-за одного неверного правила и ошибку активации без Shell Script. Для пользователей GitLab важна также ошибочная окраска `!reference`. Остаются [вопросы издателя, лицензии и репозитория](../release-checks.md).

Проверен существующий `shell-in-yaml-0.1.0.vsix` (619 936 байт, SHA-256 `271c0ac450a09cfdc0c0bd5bfeb05d68d4e620132549c3f4c06abe6a2c0d78ca`). Внутри установлены yaml 2.9.1, vscode-textmate 9.4.1, vscode-oniguruma 2.0.1. На Windows x64 с Node.js 24.24.0 команда `npm.cmd test` выполнила 96 тестов без ошибок. Скачанные YAML читались как текст. Команды, контейнеры и пайплайны из них не запускались.

## Что проверить после исправлений

| Приоритет | Как воспроизвести | Наблюдение и критерий приёмки |
|---|---|---|
| Высокий | Запросить 50 строк в файле на 1 000 строк с одним якорем и 999 ссылками. Генератор в [probe.js](probe.js). | p95 достиг 933 мс. Добиться p95 до 100 мс и единственной подсветки в определении. Проверить повторное определение одноимённого якоря в том же документе. |
| Высокий | В `edit.yml` из [prepare.js](prepare.js) при работающем `run` задать `"shellInYaml.rules": [{}]`. | Во всех шести профилях вместо четырёх токенов нет ответа. В Extension Host видна ошибка `TypeError: Cannot read properties of undefined (reading 'some')` из [фильтра правил](../../src/extension.ts#L29). Удаление настройки возвращает четыре токена. Игнорировать неверные элементы, сохраняя встроенные и остальные корректные правила. |
| Высокий | В отдельном окне 1.151.1 с VSIX и флагом `--disable-extension vscode.shellscript` открыть `edit.yml`. | Активация завершается ошибкой `Cannot read properties of undefined (reading 'extensionPath')` в [activate](../../src/extension.ts#L12). Проверять наличие расширения и грамматики. При их отсутствии сохранить YAML и дать понятное объяснение без исключения. |
| Средний | В GitLab под `before_script` добавить `- !reference [.base, script]`, затем `- echo $TAG`. | Обе части ссылки получают тип `function`. В двух реальных файлах это 38 токенов на 19 строках. [GitLab определяет тег как ссылку](https://docs.gitlab.com/ci/yaml/yaml_optimization/#reference-tags). Пропускать такой узел при обходе списков в [select](../../src/detection.ts), сохранить подсветку соседнего echo. |
| Средний | Открыть отдельный YAML в Restricted Mode на 1.151.1, сравнить с тем же файлом в тестовом окне с активным расширением. | В первом окне у Redis строка 47 одноцветная, журнал не содержит активации. В [манифесте](../../package.json) нет `capabilities.untrustedWorkspaces`. Описать ограничение в README и оценить поддержку по [руководству VS Code](https://code.visualstudio.com/api/extension-guides/workspace-trust). Не предлагать пользователю отключать защиту. |
| Низкий | Посмотреть журнал Extension Host при запросах в тестовом профиле. | VS Code предупреждает о чтении настроек уровня окна для ресурса. В базовом прогоне 1.90.2 было 89 таких предупреждений от Shell in YAML. Согласовать `scope` обеих настроек с чтением по документу, проверить две папки с различными правилами. Количество предупреждений относится к Extension Development Host. |

### Производительность

В VS Code 1.151.1 с установленным VSIX первая строка в обеих сериях — `base: &s echo $TAG`. Далее в каждой строке отдельный job с `script: echo $TAG` или `script: *s`. На каждую серию 5 прогревов и 50 измерений `vscode.provideDocumentRangeSemanticTokens` для меняющегося диапазона из 50 строк. Время отрисовки исключено. p95 — 48-е значение по возрастанию.

| Строк | Прямые команды, p95, мс | Ссылки, p95, мс |
|---:|---:|---:|
| 250 | 21,44 | 67,44 |
| 500 | 35,16 | 238,27 |
| 1 000 | 59,31 | 932,59 |

В первом прогоне на 1 000 строк p95 был 398,87 и 966,12 мс соответственно. При повторе медианные значения составили около 52 и 702 мс. Замеры зависят от нагрузки, но задержка на ссылках повторилась. Порог 100 мс взят из [проверки выпуска](../release-checks.md) для другого набора в 1 000 строк. Этот стресс-сценарий стоит добавить отдельно. Для профилирования начать с повторных вызовов `node.resolve(document)` в [detection.ts](../../src/detection.ts) и полного пересчёта в [rangeTokens](../../src/highlighting.ts). Это гипотеза о причине задержки.

## Совместимость

Ручная проверка в обычных окнах VS Code 1.151.1 с темой Default Dark+ дополнена запросами API в шести изолированных профилях. Во всех профилях VSIX активировался автоматически. В профилях с дополнительными расширениями проверено, что они активны. Временное расширение для запуска тестов не регистрирует поставщиков.

| VS Code | Node.js в Extension Host | Дополнения к VSIX | Результат |
|---|---|---|---|
| 1.90.2 | 20.9.0 | Нет | Базовые сценарии пройдены |
| 1.90.2 | 20.9.0 | Red Hat YAML 1.15.0 и Prettier 11.0.0 | После форматирования четыре ожидаемых токена |
| 1.151.1 | 24.22.3 | Нет | База сравнения и замеры |
| 1.151.1 | 24.22.3 | GitHub Actions 0.32.3 | В режиме `github-actions-workflow` границы и типы сохранены |
| 1.152.0-insider | 24.24.0 | Нет | Совпадает с базой |
| 1.152.0-insider | 24.24.0 | Red Hat YAML 2.0.0 и Prettier 12.4.0 | После форматирования четыре ожидаемых токена |

Для 37 общих запросов на профиль совпали количество и SHA-256 от типов легенды и всех чисел закодированных токенов, включая позиции. Для отсутствующего ответа сравнивалось отсутствие ответа. Совпадение включает общие ошибки. Пересечений и выходов за длину строки не обнаружено. В [результатах](results.json) сохранены сводка сравнения, контрольные примеры, хеши файловых результатов и 300 отдельных замеров повторного прогона. Поле `count: null` означает отсутствие ответа, `0` — получен пустой список.

### Ручная проверка и граничные случаи

- В инспекторе Developer: Inspect Editor Tokens and Scopes на строке 47 Redis у `echo` тип function и длина 4, у `$GITHUB_ENV` variable и длина 11, у выражения GitHub семантического типа нет. При прокрутке в задание ARM строка 90 остаётся обычной YAML-строкой.
- В GitLab frontend на строке 54 инспектор подтвердил для `.compile-assets-base` тип function и длину 20. На строке 56 вручную заменили `after_script` на `after_sript`. Подсветка команд на строках 57–58 исчезла. Ctrl+Z восстановил её до сохранения.
- Через API проверены UTF-8 с BOM, CRLF, кириллица и эмодзи перед переменной, блок `|2-`, незакрытая кавычка во втором документе, повторный и циклический алиасы. В первом документе сохранился `$OK`, обе проверки ссылок дали одну пару токенов на определении.
- При `bash → python → bash` токены изменились с 4 до 0 и обратно. Частичный запрос внутри переменной вернул ровно `TAG`. Скрипт Python с shebang не получил токенов shell. Для `.txt` нет ответа. В `command` и `args` выделен только нужный аргумент.
- Для файла deploy правило добавило 4 токена, исключение worker оставило 2, исключение plaintext убрало все, замена исключений на `[{}]` вернула 4. В Compose осталась переменная shell из `$$TAG`, в Azure подсвечено `date -u`, макрос пропущен.

## Проверка 15 открытых YAML

Во всех 15 файлах (362 902 байта) парсер не сообщил ошибок синтаксиса. В одном профиле суммарно 4 468 семантических токенов. Числа показывают объём результата, их нельзя считать оценкой полноты подсветки. Проверялись конкретные участки, включая отрицательные примеры.

| Файл с привязкой к ревизии | Токенов | Что наблюдалось |
|---|---:|---|
| [Tekton git-clone](https://github.com/tektoncd/catalog/blob/112374ce1262b133a77300bd8133445722605e04/task/git-clone/0.9/git-clone.yaml#L173) | 289 | Shebang, условие и переменные внутри большого скрипта |
| [Taskfile](https://github.com/go-task/task/blob/4c185856d69ca9924e9d7340b9aa2489a62ee4fe/Taskfile.yml#L25) | 122 | Команды распознаны. Шаблон Go `{{.CLI_ARGS}}` получил тип string |
| [Apache Airflow](https://github.com/apache/airflow/blob/054fa5f2f67653b970f2075ec3b40e7a8fc104bd/airflow-core/docs/howto/docker-compose/docker-compose.yaml#L210) | 54 | CMD-SHELL и `bash -c` работают. Блок с раздельными `entrypoint: /bin/bash` и `command: [-c, …]` пропущен |
| [Actions Runner](https://github.com/actions/runner/blob/55f52e57985ab40b2bce0e5747564787525abaae/.github/workflows/build.yml#L40) | 16 | Два шага npm на Ubuntu. Динамическая матрица пропущена |
| [Ansible](https://github.com/ansible/ansible/blob/c27ae0968dfa143a908519e396b89db35d1a12bd/test/integration/targets/command_shell/tasks/main.yml#L419) | 38 | Heredoc и простые задачи shell. Блок с динамическим executable пропущен |
| [Docker Build Push](https://github.com/docker/build-push-action/blob/37a9a50a6e0ab3f85e96699f7746522ae80dce0c/.github/workflows/ci.yml#L95) | 439 | Команды docker и условия вокруг выражений GitHub |
| [Apache Superset](https://github.com/apache/superset/blob/b636ff04d7774cceba9cdbd55a28086834174e64/docker-compose.yml#L75) | 96 | Присваивания и строки многострочного запуска |
| [Argo Workflows](https://github.com/argoproj/argo-workflows/blob/f36a86d1ad691ae13c34143e54d87028f304c8b7/examples/scripts-bash.yaml#L29) | 4 | `args` на строке 40 распознан. Блок `source` с `[sh, -c]` пропущен |
| [Sentry](https://github.com/getsentry/self-hosted/blob/e74234498c217e0e6511cd6cda9609e8cefa3194/docker-compose.yml#L168) | 59 | Строковые проверки и CMD-SHELL. Подстановка Compose исключена |
| [GitLab CI](https://github.com/gitlabhq/gitlabhq/blob/d7b9a6176ab4e279465ba3ee09922cde2b74de47/.gitlab-ci.yml#L44) | 510 | Хук pre_get_sources_script, условия и переменные |
| [Kubernetes Pod](https://github.com/kubernetes/website/blob/206106c5948a76f27beeca13b91716e0de06ec89/content/en/examples/pods/inject/dapi-envars-pod.yaml#L11) | 22 | Цикл в многострочном аргументе после `sh -c` |
| [uv](https://github.com/astral-sh/uv/blob/26bb5c78b06c26b55bf29f766eeb5ab703ad0f1d/.github/workflows/ci.yml#L338) | 0 | Пропущены все семь run. Нестандартные runner и `bash -eo pipefail {0}` |
| [Redis](https://github.com/redis/redis/blob/2c5cf6da318c4f6ba4d9ad4528ce8f401c336ec0/.github/workflows/daily.yml#L47) | 1915 | Шаги ubuntu-latest распознаны. Три задания ubuntu-24.04-arm пропущены |
| [GitLab Rails](https://github.com/gitlabhq/gitlabhq/blob/d7b9a6176ab4e279465ba3ee09922cde2b74de47/.gitlab/ci/rails.gitlab-ci.yml#L143) | 551 | Включены 24 ошибочных токена на 12 строках !reference |
| [GitLab frontend](https://github.com/gitlabhq/gitlabhq/blob/d7b9a6176ab4e279465ba3ee09922cde2b74de47/.gitlab/ci/frontend.gitlab-ci.yml#L54) | 353 | Включены 14 ошибочных токенов на 7 строках !reference |

Пропуски в uv, Argo, Airflow и Redis соответствуют границам [текущих правил](../../openspec/specs/shell-detection/spec.md). Для расширения покрытия приоритетны [статические ARM runner GitHub](https://docs.github.com/en/actions/reference/runners/github-hosted-runners), явные Bash с опциями и две раздельные формы запуска из таблицы. Динамическая матрица сама по себе не доказывает использование Bash.

## Как повторить

Из корня проекта в PowerShell при наличии Node.js 20+ и команды `code`. Для Insiders заменить `code` на `code-insiders`. [prepare.js](prepare.js) создаёт временный каталог, загружает файлы по [списку](corpus.txt), проверяет SHA-256 и сохраняет исходные пути. Запускать [probe.js](probe.js) только в созданном каталоге с отдельным профилем. Он меняет тестовые документы и настройки. Параметр Workspace Trust применяется только к тестовому процессу.

```powershell
$dir = node docs/qa/prepare.js
if ($LASTEXITCODE -ne 0) { throw 'Не удалось подготовить YAML' }
$profile = "--user-data-dir=$dir/profile"
$extensions = "--extensions-dir=$dir/extensions"
code $profile $extensions --install-extension "$PWD/shell-in-yaml-0.1.0.vsix"
$env:SIY_RESULTS = "$dir/report.json"
$env:SIY_PERF = '1'
code $profile $extensions --disable-workspace-trust --disable-updates --skip-welcome --skip-release-notes --extensionDevelopmentPath="$dir/driver" --extensionTestsPath="$PWD/docs/qa/probe.js" "$dir/data"
```

Для повторения матрицы использовать отдельный каталог для каждой конфигурации. Перед запуском добавить через `code $profile $extensions --install-extension` соответствующие идентификаторы с версией из [results.json](results.json), например `redhat.vscode-yaml@2.0.0` и `esbenp.prettier-vscode@12.4.0`. В профилях с Prettier выбрать его как `editor.defaultFormatter` для `[yaml]`. Для быстрого прогона задать `SIY_PERF` равным `0`. После закрытия тестового окна сверить `cases` с таблицей и `checks`, проверить `autoActive` и журнал в `profile/logs`. Успешный выход скрипта означает завершение сбора данных. Исправления должны менять ожидаемо ошибочные результаты.

Не проверялись Linux, macOS, веб-редактор, SSH, WSL и Dev Containers. До публикации отдельно проверить Linux и удалённый Extension Host, разные настройки папок в multi-root, обновление поверх старой версии с сохранением правил и финальный подписанный пакет после заполнения метаданных.
