# Tasks

## 1. CircleCI

- [x] 1.1 Добавить правило в `src/detection.ts` и проверки в `tests/detection.test.js` по [спецификации](specs/shell-detection/spec.md). Через `npm test` проверить сценарии «Команды CircleCI», «Границы правила CircleCI».
- [x] 1.2 В `tests/highlighting.test.js` проверить тип и исходные позиции команды и переменной для примера «Команды CircleCI», отсутствие токенов на соседнем поле и отсутствие дублей. Выполнить `npm test`.

## 2. Bitbucket Pipelines

- [x] 2.1 Добавить правило в `src/detection.ts` и проверки в `tests/detection.test.js` по [спецификации](specs/shell-detection/spec.md). Через `npm test` проверить сценарии «Команды Bitbucket Pipelines», «Границы правила Bitbucket Pipelines».
- [x] 2.2 В `tests/highlighting.test.js` проверить тип и исходные позиции команды и переменной для примера «Команды Bitbucket Pipelines», отсутствие токенов на соседнем поле и отсутствие дублей. Выполнить `npm test`.

## 3. AWS CodeBuild

- [x] 3.1 Добавить правило в `src/detection.ts` и проверки в `tests/detection.test.js` по [спецификации](specs/shell-detection/spec.md). Через `npm test` проверить сценарии «Команды AWS CodeBuild», «Границы правила AWS CodeBuild».
- [x] 3.2 В `tests/highlighting.test.js` проверить тип и исходные позиции команды и переменной для примера «Команды AWS CodeBuild», отсутствие токенов на соседнем поле и отсутствие дублей. Выполнить `npm test`.

## 4. Drone CI

- [x] 4.1 Добавить правило в `src/detection.ts` и проверки в `tests/detection.test.js` по [спецификации](specs/shell-detection/spec.md). Через `npm test` проверить сценарии «Команды Drone CI», «Границы правила Drone CI».
- [x] 4.2 В `tests/highlighting.test.js` проверить тип и исходные позиции команды и переменной для примера «Команды Drone CI», отсутствие токенов на соседнем поле и отсутствие дублей. Выполнить `npm test`.

## 5. Buildkite

- [x] 5.1 Добавить правило в `src/detection.ts` и проверки в `tests/detection.test.js` по [спецификации](specs/shell-detection/spec.md). Через `npm test` проверить сценарии «Команды Buildkite», «Границы правила Buildkite».
- [x] 5.2 В `tests/highlighting.test.js` проверить тип и исходные позиции команды и переменной для примера «Команды Buildkite», отсутствие токенов на соседнем поле и отсутствие дублей. Выполнить `npm test`.

## 6. Совместная работа правил

- [x] 6.1 Добавить регрессии для общего якоря, исключённого пути, Python в shebang и вложенного `sh -c`. Проверить `npm test` и исчезновение подсветки в VS Code при удалении единственного признака без сохранения.
