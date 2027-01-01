# Проверка расширения в VS Code

Запускайте команды из корня проекта в PowerShell с Node.js 20+ и командой
`code`. Укажите путь к проверяемому VSIX. Для Insiders используйте `code-insiders`.

[prepare.js](prepare.js) создаёт временную папку, скачивает 15 YAML из
[списка](corpus.txt) и сверяет SHA-256. Для локальной копии задайте
`SIY_CORPUS_SOURCE` с путём к каталогу с той же структурой файлов.
[probe.js](probe.js) меняет документы и настройки. Запускайте его только
в созданной папке с отдельным профилем. Отключение Workspace Trust
действует только для тестового процесса.

```powershell
$vsix = Resolve-Path -ErrorAction Stop ./shell-in-yaml-0.1.1.vsix
$dir = node tests/qa/prepare.js
if ($LASTEXITCODE -ne 0) { throw 'Не удалось подготовить YAML' }
$userData = "--user-data-dir=$dir/profile"
$extensions = "--extensions-dir=$dir/extensions"
code $userData $extensions --install-extension "$vsix"
if ($LASTEXITCODE -ne 0) { throw 'Не удалось установить VSIX' }
$env:SIY_RESULTS = "$dir/report.json"
$env:SIY_PERF = '0'
code $userData $extensions --disable-workspace-trust --disable-updates --skip-welcome --skip-release-notes --extensionDevelopmentPath="$dir/driver" --extensionTestsPath="$PWD/tests/qa/probe.js" "$dir/data"
```

Для замеров задайте `SIY_PERF=1` перед запуском. Проверьте код завершения,
`autoActive`, `cases` и возможную ошибку `failure` в отчёте, а также журнал
в `$dir/profile/logs`. [expectations.js](expectations.js) сравнивает
результаты с [эталоном](baseline.json) с учётом исправленных сценариев.
Сохраняйте новые отчёты во временной папке или в `qa-results/` в корне проекта.

Для повторения [матрицы приёмки](../../openspec/release-checks.md) подготовьте
отдельные профили, расширения и копии данных для шести конфигураций
из [matrix.ps1](matrix.ps1). В профилях с Prettier задайте
`esbenp.prettier-vscode` как `editor.defaultFormatter` для `[yaml]`.
Скрипт ожидает пакет `release-0.1.1.vsix` в каталоге матрицы.
После прогона выполните `node tests/qa/summarize.js <каталог-матрицы> <путь-к-VSIX>`.
Сводка появится в `results.json` в каталоге матрицы.
