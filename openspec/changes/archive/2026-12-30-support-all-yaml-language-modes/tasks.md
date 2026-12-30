# Tasks

## 1. Активация и выбор документов

- [x] 1.1 В `package.json` заменить события для `yaml` и `gitlab-ci` общим событием `onLanguage`. Проверить через `npm pkg get activationEvents`, что в списке осталось только `onLanguage` без идентификатора языка.
- [x] 1.2 В `src/extension.ts` зарегистрировать поставщика семантических токенов с фильтром `{ pattern: '**/*.{yml,yaml}' }` без поля `language`. Выполнить `npm test` и убедиться, что компиляция и существующие тесты проходят.

## 2. Проверка в VS Code

- [x] 2.1 Первым в новом окне открыть `.github/workflows/build.yml` из [сценария GitHub Actions](specs/shell-highlighting/spec.md). Убедиться, что в `run` подсвечены `echo` и `$TAG`, а режим остался `github-actions-workflow`.
- [x] 2.2 Для `ci/deploy.yaml` задать правило `shellInYaml.rules` из спецификации и сменить режим с `yaml` на `plaintext`. Проверить, что команда в `services.api.startup` сохранила подсветку, а документ остался в режиме `plaintext`.
- [x] 2.3 Для `build.txt` со строкой `script: echo "$TAG"` выбрать режим `yaml`. Убедиться, что Shell in YAML не добавляет подсветку shell.
