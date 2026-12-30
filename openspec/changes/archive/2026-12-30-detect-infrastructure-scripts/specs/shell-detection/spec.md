# Spec Delta

## ADDED Requirements

### Requirement: Проверки Docker Compose
Расширение SHALL в `compose` и `docker-compose` с расширением YAML и необязательным суффиксом `.имя` выбирать `services.*.healthcheck.test` как целую строку или второй элемент пары `[CMD-SHELL, строка]`.

#### Scenario: Проверка сервиса
- **WHEN** в `compose.dev.yaml` заданы `test: echo $TAG` и у другого сервиса `test: [CMD-SHELL, echo $OK]`
- **THEN** выбраны обе команды без маркера

#### Scenario: Прямой запуск
- **WHEN** заданы `[CMD, echo, $TAG]`, `[NONE]` или `command: echo $TAG`
- **THEN** нового выбора нет

### Requirement: Запуск через env в Kubernetes
Расширение SHALL для `apiVersion: v1`, `kind: Pod` в `spec.containers.*` и `spec.initContainers.*` объединять списки `command` и необязательный `args`, пропускать начальный `/usr/bin/env` и следующие присваивания `ИМЯ=значение` с именами `[A-Za-z_][A-Za-z0-9_]*`, затем применять правило вызова sh или bash с опцией запуска.

#### Scenario: Разделённая команда
- **WHEN** у Pod заданы `command: [/usr/bin/env, MODE=test, bash]` и `args: [-ec, echo $MODE, worker]`
- **THEN** выбран только `echo $MODE`

#### Scenario: Неизвестный префикс
- **WHEN** перед `bash` стоит `env` с опцией `-S` либо такой же список с `/usr/bin/env` находится в `metadata`
- **THEN** префикс не снимается и аргумент не выбирается

### Requirement: Модуль shell Ansible
Расширение SHALL в корневом списке задач и в `tasks`, `pre_tasks`, `post_tasks`, `handlers` элементов списка playbook выбирать строку `ansible.builtin.shell` или её поле `cmd`. Для короткого `shell` требуется секция playbook с `hosts` либо путь `**/tasks/*.yml` или `.yaml`. Если задан `args.executable` или `executable` модуля, каждый заданный интерпретатор должен быть sh или bash по точному имени или абсолютному пути.

#### Scenario: Модуль задачи
- **WHEN** в playbook с `hosts: all` шаги `tasks` содержат `shell: echo $TAG` и `ansible.builtin.shell: {cmd: echo $B}`
- **THEN** выбраны обе команды

#### Scenario: Другой модуль
- **WHEN** задача использует `command: echo $TAG` или у `shell` указан `args.executable: /bin/fish`
- **THEN** команда не выбрана
