# Spec Delta

## ADDED Requirements

### Requirement: Подсветка скриптов независимо от языкового режима VS Code
Расширение SHALL подсвечивать скрипты по встроенным правилам и `shellInYaml.rules` только в файлах `.yml` и `.yaml` при любом языковом режиме VS Code. Расширение сохраняет выбранный режим документа.

#### Scenario: Первым в окне открыт файл GitHub Actions
- **WHEN** пользователь первым в новом окне VS Code открывает `.github/workflows/build.yml` в режиме `github-actions-workflow`
- **AND** один шаг содержит `shell: bash` и `run: echo "$TAG"`
- **THEN** команда `echo` и переменная `$TAG` подсвечены без открытия других файлов
- **AND** документ остаётся в режиме `github-actions-workflow`

#### Scenario: Пользовательское правило после смены режима
- **WHEN** для файла `ci/deploy.yaml` в папке проекта задано правило `shellInYaml.rules` с маской `**/deploy.yaml`, путём `services.*.startup` и языком `bash`
- **AND** пользователь меняет режим этого файла с `yaml` на `plaintext`
- **THEN** команда `echo "$TAG"` в поле `services.api.startup` сохраняет подсветку shell
- **AND** документ остаётся в режиме `plaintext`

#### Scenario: Файл с другим расширением в режиме YAML
- **WHEN** пользователь открывает `build.txt` со строкой `script: echo "$TAG"` и выбирает режим `yaml`
- **THEN** Shell in YAML не добавляет подсветку shell
