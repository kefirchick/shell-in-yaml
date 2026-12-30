# Tasks

## 1. Taskfile

- [x] 1.1 Добавить правило в `src/detection.ts` и проверки в `tests/detection.test.js` по [спецификации](specs/shell-detection/spec.md). Через `npm test` проверить сценарии «Команды Taskfile», «Границы правила Taskfile».
- [x] 1.2 В `tests/highlighting.test.js` проверить тип и исходные позиции команды и переменной для примера «Команды Taskfile», отсутствие токенов на соседнем поле и отсутствие дублей. Выполнить `npm test`.

## 2. cloud-init

- [x] 2.1 Передать из поставщика признак первой строки только первому документу. В тестах проверить BOM, CRLF и сброс признака после разделителя документов.
- [x] 2.2 Добавить правило в `src/detection.ts` и проверки в `tests/detection.test.js` по [спецификации](specs/shell-detection/spec.md). Через `npm test` проверить сценарии «Команды cloud-init», «Границы правила cloud-init».
- [x] 2.3 В `tests/highlighting.test.js` проверить тип и исходные позиции команды и переменной для примера «Команды cloud-init», отсутствие токенов на соседнем поле и отсутствие дублей. Выполнить `npm test`.

## 3. Argo Workflows

- [x] 3.1 Добавить правило в `src/detection.ts` и проверки в `tests/detection.test.js` по [спецификации](specs/shell-detection/spec.md). Через `npm test` проверить сценарии «Команды Argo Workflows», «Границы правила Argo Workflows».
- [x] 3.2 В `tests/highlighting.test.js` проверить тип и исходные позиции команды и переменной для примера «Команды Argo Workflows», отсутствие токенов на соседнем поле и отсутствие дублей. Выполнить `npm test`.

## 4. Tekton

- [x] 4.1 Добавить правило в `src/detection.ts` и проверки в `tests/detection.test.js` по [спецификации](specs/shell-detection/spec.md). Через `npm test` проверить сценарии «Команды Tekton», «Границы правила Tekton».
- [x] 4.2 В `tests/highlighting.test.js` проверить тип и исходные позиции команды и переменной для примера «Команды Tekton», отсутствие токенов на соседнем поле и отсутствие дублей. Выполнить `npm test`.

## 5. Совместная работа правил

- [x] 5.1 Добавить регрессии для общего якоря, исключённого пути, Python в shebang и вложенного `sh -c`. Проверить `npm test` и исчезновение подсветки в VS Code при удалении единственного признака без сохранения.
