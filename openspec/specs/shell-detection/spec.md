# shell-detection Specification

## Purpose

Определять, какие значения YAML содержат команды Bash или sh, без обязательных комментариев и изменений в конфигурации проекта.

## Requirements

### Requirement: Команды GitLab CI
Расширение SHALL распознавать строки и элементы вложенных списков в полях `before_script`, `script` и `after_script` заданий и шаблонов GitLab CI в файлах `.yml` и `.yaml` независимо от имени файла. Правило распространяется на секции команд верхнего уровня и `default`.

#### Scenario: Шаблон в отдельном файле
- **WHEN** файл `ci/base-ci.yml` содержит скрытое задание `.deploy-dev:base` со списком `before_script`, строкой `script` и вложенным списком в `after_script`
- **THEN** расширение распознаёт команды из всех трёх полей без корневого `stages` и без открытия основного пайплайна

#### Scenario: Команды по умолчанию
- **WHEN** в `defaults.yaml` есть `default.before_script` и корневой `after_script`
- **THEN** команды обеих секций получают подсветку shell

### Requirement: Определения локальных якорей
Расширение SHALL находить исходные команды по алиасам в секциях скриптов того же YAML-документа, включая ссылки внутри вложенных списков. Повторные ссылки на один участок дают одну подсветку в месте определения. Глубокие цепочки и циклические ссылки не прерывают выбор доступных команд.

#### Scenario: Общая сборка образа
- **WHEN** два задания содержат `- *build_image` в `before_script`, а `.build_image: &build_image` определяет список из строки `- echo "$IMAGE_NAME"` и блока `- |` с командами сборки
- **THEN** обе команды подсвечены в определении `.build_image`
- **AND** имя якоря и оба алиаса сохраняют оформление YAML

#### Scenario: Вложенная ссылка
- **WHEN** задание ссылается на список команд, содержащий алиас другого списка
- **THEN** команды из обоих списков подсвечены там, где они записаны

#### Scenario: Длинная цепочка
- **WHEN** после `a0: &x0 [echo $TAG]` идут 3000 списков, каждый с алиасом предыдущего, и `job: {script: *x3000}`
- **THEN** команда выбрана один раз в a0, независимо от глубины цепочки

#### Scenario: Цикл и соседняя команда
- **WHEN** документ содержит `script: &s [*s, echo $OK]` и `job: {script: echo $NEXT}`
- **THEN** обход завершается, обе команды выбраны по одному разу

### Requirement: Признаки встроенного скрипта
Расширение SHALL распознавать строку по первой строке с shebang для Bash или sh либо по ключу с окончанием `.sh`. Явный shebang другого интерпретатора исключает автоматическое определение shell.

#### Scenario: Скрипт без известного поля
- **WHEN** произвольно названный блок начинается с `#!/bin/bash`, `#!/bin/sh`, `#!/usr/bin/env bash` или `#!/usr/bin/env sh`
- **THEN** расширение распознаёт содержимое блока как shell

#### Scenario: Файлы в одной конфигурации
- **WHEN** поле `data` содержит `start.sh` без shebang, `config.json` и `other.sh` с первой строкой `#!/usr/bin/env python`
- **THEN** только значение `start.sh` получает подсветку shell

### Requirement: Выбор скриптов по настройкам
Расширение SHALL поддерживать правила `shellInYaml.rules` с масками файлов `files`, путями `paths` и языком `language` (`bash` или `sh`). Для применения правила требуется совпадение хотя бы одной маски и одного пути. Символ `*` в пути обозначает один ключ или индекс списка.

#### Scenario: Пользовательская секция
- **WHEN** для `**/deploy*.yml` задан путь `services.*.startup` и язык `bash`
- **THEN** в `ci/deploy-dev.yml` подсвечены команды в `services.api.startup` и `services.worker.startup`
- **AND** поле `services.api.description` и аналогичный путь в `ci/settings.yml` без других признаков скрипта сохраняют оформление YAML

### Requirement: Обычные данные YAML
Расширение SHALL сохранять оформление YAML у значений без признаков скрипта и подходящих правил независимо от наличия символов shell, маркеров блока или списка.

#### Scenario: Похожие на команды строки
- **WHEN** в одном задании есть `tags`, `variables`, многострочное описание с текстом `docker build && echo "$HOME"` и секция `script`
- **THEN** подсветка shell применяется только к командам секции `script`

### Requirement: Явный вызов shell в списке аргументов
Расширение SHALL распознавать в списке YAML вызов `sh` или `bash` по точному имени или абсолютному пути в первом элементе. Скриптом считается только строковый аргумент сразу после опции `-c`, в том числе в сочетаниях `-ec` и `-lc`. Имя файла YAML и путь к списку значения не имеют.

#### Scenario: Вызов в произвольном поле
- **WHEN** в `startup: ["/bin/sh", "-c", "echo $HOME", "worker", "data"]` переданы дополнительные аргументы
- **THEN** только `echo $HOME` распознаётся как скрипт

#### Scenario: Блочный аргумент
- **WHEN** в списке отдельными элементами записаны `bash`, `-ec` и блок `|-` с несколькими командами
- **THEN** весь блок распознаётся как один скрипт

#### Scenario: Нет явного вызова со скриптом
- **WHEN** в документе есть списки `[python, -c, "print(1)"]`, `[sh, start.sh]`, `[bash, -c]` и `[echo, sh, -c, "echo $HOME"]` без других признаков скрипта
- **THEN** все четыре списка сохраняют оформление YAML

### Requirement: Разделение вызова между command и args
Расширение SHALL рассматривать списки `command` и `args` одного объекта как последовательность аргументов в указанном порядке независимо от порядка ключей в документе. Каждый список может быть задан напрямую или через алиас на якорь в том же YAML-документе. Повторные ссылки дают одну подсветку скрипта в месте его определения. Участие списка в одной паре не подавляет самостоятельный вызов в другом объекте.

#### Scenario: Опция в args
- **WHEN** у контейнера заданы `command: ["/bin/sh"]` и `args: ["-c", "exec ./app"]`
- **THEN** скриптом считается только `exec ./app`

#### Scenario: Опция в command
- **WHEN** в одном объекте перед `command: ["/usr/bin/bash", "-lc"]` записано `args: ["echo $USER", "worker"]`
- **THEN** скриптом считается только `echo $USER`

#### Scenario: Алиас на список command
- **WHEN** определён `shell: &shell [sh, -c]`, а в одном объекте заданы `command: *shell` и `args: ["echo $TAG"]`
- **THEN** только `echo $TAG` в `args` получает подсветку shell

#### Scenario: Алиас на список args
- **WHEN** определён `shared: &args ["-c", "echo $TAG"]`, а в одном объекте заданы `command: [sh]` и `args: *args`
- **THEN** только `echo $TAG` в определении `&args` получает подсветку shell

#### Scenario: Алиасы на оба списка
- **WHEN** определены `shell: &shell [sh]` и `shared: &args ["-c", "echo $TAG"]`, а два объекта содержат `command: *shell` и `args: *args`
- **THEN** только `echo $TAG` в определении `&args` получает подсветку shell один раз
- **AND** имена якорей и алиасы сохраняют оформление YAML

#### Scenario: Дополнительные аргументы в списке с якорем
- **WHEN** определён `shared: &args [-c, 'echo "$TAG"', "sh -c 'echo EXTRA'"]`, а в одном объекте заданы `command: [sh]` и `args: *args`
- **THEN** только `echo "$TAG"` в определении `&args` получает подсветку shell
- **AND** дополнительный аргумент `sh -c 'echo EXTRA'` сохраняет оформление YAML, как и при прямой записи списка в `args`

#### Scenario: Независимые объекты
- **WHEN** у одного элемента списка есть только `command: [sh, -c]`, а у другого только `args: ["echo $HOME"]`
- **THEN** расширение не объединяет их в вызов

#### Scenario: Один список в двух ролях
- **WHEN** после `shared: &list [sh, -c, echo $TAG]` записаны `a: {command: *list}` и `b: {command: [python], args: *list}` в любом порядке
- **THEN** вызов в a выбирает `echo $TAG` один раз в shared
- **AND** удаление b сохраняет результат, а удаление только a оставляет одни аргументы Python без подсветки

### Requirement: Явный вызов shell в строке запуска
Расширение SHALL распознавать отдельный вызов `sh` или `bash` в начале строкового значения по тем же именам и опциям, что и в списке. Аргумент со скриптом должен иметь однозначные границы одного слова или строки в парных одинарных либо двойных кавычках. Поиск вызовов внутри произвольного текста исключён.

#### Scenario: Скрипт в кавычках
- **WHEN** в YAML записано `command: /bin/sh -c 'echo "$HOME" && ./start.sh'` или `entrypoint: bash -lc "npm run build"`
- **THEN** скриптами считаются соответственно `echo "$HOME" && ./start.sh` и `npm run build`

#### Scenario: Одно слово без кавычек
- **WHEN** значение поля равно `sh -c ./start.sh worker`
- **THEN** только `./start.sh` считается скриптом

#### Scenario: Упоминание в описании или незакрытая кавычка
- **WHEN** значения полей равны `Example: sh -c 'echo ok'` и `bash -c 'echo ok` без других признаков скрипта
- **THEN** оба значения сохраняют оформление YAML

### Requirement: Совместимость с выбором целого скрипта
Расширение SHALL сохранять выбор целого значения по действующим правилам и исключать повторную подсветку вложенного вызова. Явный shebang другого языка в аргументе исключает его автоматическую подсветку.

#### Scenario: Вызов внутри готового скрипта
- **WHEN** строка `sh -c 'echo ok'` входит в `job.script` или выбрана целиком по `shellInYaml.rules`
- **THEN** вся строка обрабатывается один раз как единый скрипт

#### Scenario: Другой интерпретатор в начале блока
- **WHEN** третьим элементом после `sh` и `-c` указан блок с первой строкой `#!/usr/bin/env python` без пользовательского правила
- **THEN** блок сохраняет оформление YAML

### Requirement: Выбор скрипта run по соседнему полю shell
Расширение SHALL распознавать строковое значение `run` целиком, если в том же объекте YAML значение `shell` равно `bash`, `sh` или абсолютному пути к одному из них. Порядок ключей, путь к объекту и имя файла значения не имеют. Оба поля могут ссылаться на локальные якоря. При отсутствии подходящей пары действуют остальные правила распознавания.

#### Scenario: Команда и описание
- **WHEN** в одном объекте заданы `shell: bash`, `run: echo "$TAG"` и `description: echo "$HOME"`
- **THEN** только `echo "$TAG"` в поле `run` получает подсветку shell

#### Scenario: Интерпретатор после блока
- **WHEN** в элементе списка за многострочным блоком `run` следует поле `shell: /bin/sh` того же элемента
- **THEN** все команды блока распознаются как один скрипт

#### Scenario: Разные объекты
- **WHEN** в одном элементе списка есть только `shell: sh`, а в другом только `run: echo ok`
- **THEN** оба элемента сохраняют оформление YAML

#### Scenario: Нет точного имени интерпретатора
- **WHEN** рядом с `run: echo ok` записано `shell: fish`, `shell: bash -e` или `shell: [sh]`
- **THEN** команда сохраняет оформление YAML

#### Scenario: Список вместо строки
- **WHEN** в одном объекте заданы `shell: bash` и `run: [echo one, echo two]`
- **THEN** обе строки списка сохраняют оформление YAML

#### Scenario: Общий скрипт по ссылке
- **WHEN** определены `interpreter: &interp /usr/bin/bash` и `body: &cmd echo "$TAG"`, а два объекта содержат `shell: *interp` и `run: *cmd`
- **THEN** команда подсвечена один раз в определении `&cmd`
- **AND** имена якорей и алиасы сохраняют оформление YAML

#### Scenario: Другой язык в shebang
- **WHEN** при `shell: sh` блок `run` начинается с `#!/usr/bin/env python` и пользовательское правило отсутствует
- **THEN** блок сохраняет оформление YAML

#### Scenario: Вложенный вызов
- **WHEN** при `shell: bash` значение `run` равно `sh -c 'echo ok'`
- **THEN** расширение выбирает всю строку один раз
- **AND** после удаления `shell` скриптом остаётся только аргумент `echo ok`

### Requirement: Выбор скрипта content по соседнему полю path
Расширение SHALL распознавать строковое значение `content` целиком, если в том же объекте YAML строковое значение `path` оканчивается на `.sh`. Порядок ключей, вложенность объекта и имя файла YAML значения не имеют. Оба поля могут ссылаться на локальные якоря. При отсутствии подходящей пары действуют остальные правила распознавания.

#### Scenario: Имя файла и команда
- **WHEN** в одном объекте заданы `path: start.sh`, `content: echo "$TAG"` и `description: echo "$HOME"`
- **THEN** только `echo "$TAG"` в поле `content` получает подсветку shell

#### Scenario: Путь после блока
- **WHEN** в элементе списка после многострочного блока `content` указано `path: /opt/bin/start.sh`
- **THEN** все команды блока распознаются как один скрипт

#### Scenario: Поля в разных объектах
- **WHEN** в одном элементе списка есть только `path: scripts/start.sh`, а в другом только `content: echo ok`
- **THEN** оба элемента сохраняют оформление YAML

#### Scenario: Другое окончание пути
- **WHEN** рядом с `content: echo ok` указано `path: start.sh.bak`, `path: scripts.sh/config` или `path: start.SH`
- **THEN** содержимое сохраняет оформление YAML

#### Scenario: Список вместо строки
- **WHEN** один объект содержит `path: [start.sh]` и `content: echo ok`, а другой содержит `path: start.sh` и `content: [echo one, echo two]`
- **THEN** все три команды сохраняют оформление YAML

#### Scenario: Общий скрипт по ссылке
- **WHEN** определены `file: &file scripts/start.sh` и `body: &body echo "$TAG"`, а два объекта содержат `path: *file` и `content: *body`
- **THEN** команда подсвечена один раз в определении `&body`
- **AND** путь, имена якорей и алиасы сохраняют оформление YAML

#### Scenario: Другой интерпретатор в содержимом
- **WHEN** при `path: start.sh` блок `content` начинается с `#!/usr/bin/env python` и пользовательское правило отсутствует
- **THEN** блок сохраняет оформление YAML

#### Scenario: Смена расширения файла
- **WHEN** при `path: start.sh` значение `content` равно `sh -c 'echo ok'`
- **THEN** расширение выбирает всю строку один раз
- **AND** после замены пути на `start.txt` скриптом остаётся только аргумент `echo ok`

### Requirement: Шаги GitHub Actions
Расширение SHALL в `.github/workflows/*.{yml,yaml}` выбирать строку `jobs.*.steps.*.run` по первому заданному `shell` шага, `defaults.run.shell` задания или workflow. Допустимы точные bash, sh, абсолютные пути к ним и шаблон запуска bash по отдельному требованию. При отсутствии всех трёх достаточно строкового `runs-on` задания вида `ubuntu-latest`, `ubuntu-NN.NN`, `ubuntu-22.04-arm` или `ubuntu-24.04-arm`.

#### Scenario: Наследование
- **WHEN** у workflow задан `pwsh`, у задания по умолчанию `bash`, в шаге `run: echo $TAG`
- **THEN** выбрана вся команда, локальный `shell: python` снимает выбор

#### Scenario: Платформа
- **WHEN** шаг без настроек shell запускается на `ubuntu-24.04`
- **THEN** команда выбрана, замена на `windows-latest` или выражение матрицы убирает выбор

#### Scenario: Неизвестная оболочка
- **WHEN** при `ubuntu-latest` задан динамический `defaults.run.shell`
- **THEN** новое правило пропускает шаг

#### Scenario: Статический runner ARM
- **WHEN** у задания без настроек shell указан `ubuntu-22.04-arm` или `ubuntu-24.04-arm`, а шаг содержит `run: echo $TAG`
- **THEN** команда выбрана
- **AND** произвольные `github-ubuntu-24.04-x86_64-2`, массив меток self-hosted и выражение матрицы без явного shell не дают нового совпадения

#### Scenario: Явная оболочка при динамической платформе
- **WHEN** при динамическом `runs-on` первый заданный shell равен `bash -eo pipefail {0}`
- **THEN** строка run выбрана независимо от runner
- **AND** явный shell другого языка на шаге блокирует наследование bash из задания

### Requirement: Хуки GitLab CI
Расширение SHALL выбирать строки и вложенные списки `hooks.pre_get_sources_script` у заданий, скрытых шаблонов и `default` на верхнем уровне по тем же ограничениям имён, что для `before_script`.

#### Scenario: Подготовка исходников
- **WHEN** `.base.hooks.pre_get_sources_script` и `default.hooks.pre_get_sources_script` ссылаются на список с `echo $TAG`
- **THEN** команда выбрана один раз в определении

#### Scenario: Переменные
- **WHEN** такое поле находится внутри `variables.hooks`
- **THEN** поле пропущено

### Requirement: Шаги Bash Azure Pipelines
Расширение SHALL в файлах `azure-pipelines*.yml` и `azure-pipelines*.yaml` выбирать строку `bash` шага или `inputs.script` при `task: Bash@3` и `inputs.targetType: inline` в `steps` корня, `jobs.*` или `stages.*.jobs.*`.

#### Scenario: Два вида шага
- **WHEN** в `steps` есть `bash: echo $A` и встроенный скрипт `echo $B` задачи Bash@3
- **THEN** выбраны обе команды

#### Scenario: Файловая задача
- **WHEN** у Bash@3 указан `targetType: filePath` или шаг содержит только `pwsh`
- **THEN** ни путь, ни код PowerShell не выбраны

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

### Requirement: CircleCI
Расширение SHALL в `.circleci/config.yml` или `.yaml` у заданий `jobs.*` с `docker` выбирать строковые `steps.*.run` и `steps.*.run.command`, если `run.shell` отсутствует или равен sh, bash либо абсолютному пути к ним.

#### Scenario: Команды CircleCI
- **WHEN** в `steps` есть `run: echo $A` и `run: {name: test, command: echo $B}`
- **THEN** выбраны обе команды без имени шага

#### Scenario: Границы правила CircleCI
- **WHEN** у `run.command` задан `shell: pwsh` или такой же шаг находится в `notes.yaml`
- **THEN** новое правило не выбирает эти значения

### Requirement: Bitbucket Pipelines
Расширение SHALL в `bitbucket-pipelines.yml` и `.yaml` выбирать строки списков `script` и `after-script` в `step` под `pipelines` и `definitions.steps`, включая шаги внутри `parallel` и `stage`.

#### Scenario: Команды Bitbucket Pipelines
- **WHEN** у шага `pipelines.default` в `script` есть `echo $TAG` и объект `pipe`, а в `after-script` есть `echo $END`
- **THEN** выбраны две строки без параметров `pipe`

#### Scenario: Границы правила Bitbucket Pipelines
- **WHEN** команды записаны в `step.name` или `pipe.variables`
- **THEN** новое правило не выбирает эти значения

### Requirement: AWS CodeBuild
Расширение SHALL в `buildspec.yml` или `.yaml` выбирать строки из списков `commands` и `finally` фаз `install`, `pre_build`, `build`, `post_build` под `phases`, если `env.shell` отсутствует или задан как `bash`, `sh` или `/bin/sh`.

#### Scenario: Команды AWS CodeBuild
- **WHEN** в фазе `build` команды `echo $A` и `echo $B` разнесены между двумя списками
- **THEN** выбраны обе строки

#### Scenario: Границы правила AWS CodeBuild
- **WHEN** указан `env.shell: powershell.exe` или список находится в `artifacts`
- **THEN** новое правило не выбирает эти значения

### Requirement: Drone CI
Расширение SHALL для `kind: pipeline` с `type: docker` в `.drone.yml` или `.yaml` выбирать строки списка `steps.*.commands`, если `platform.os` отсутствует или равен `linux`.

#### Scenario: Команды Drone CI
- **WHEN** два шага Linux содержат `echo $A` и `echo $B`
- **THEN** выбраны обе команды

#### Scenario: Границы правила Drone CI
- **WHEN** указан `platform.os: windows` либо `commands` находится в `settings`
- **THEN** новое правило не выбирает эти значения

### Requirement: Buildkite
Расширение SHALL в `.buildkite/pipeline.yml` и `.yaml` выбирать строку или список строк `command` и `commands` в элементах `steps` и их группах `steps.*.steps`, если у шага не задан `plugins` и нет явного указания `agents.os` вне `linux` и `darwin`.

#### Scenario: Команды Buildkite
- **WHEN** у обычного шага `command: echo $A`, у сгруппированного `commands: [echo $B]`
- **THEN** выбраны обе команды

#### Scenario: Границы правила Buildkite
- **WHEN** текст находится в `label` или команда относится к шагу с `plugins`
- **THEN** новое правило не выбирает эти значения

### Requirement: Taskfile
Расширение SHALL в `Taskfile.yml`, `Taskfile.yaml` и вариантах `Taskfile.dist` с теми же расширениями при `version: '3'` или `version: 3` выбирать строку `tasks.*`, строки `tasks.*.cmds.*` и строковое поле `cmd` этих элементов.

#### Scenario: Команды Taskfile
- **WHEN** список `cmds` содержит `echo $A`, объект `{cmd: echo $B}` и `{task: other}`
- **THEN** подсвечены обе команды, имя другой задачи пропущено

#### Scenario: Границы правила Taskfile
- **WHEN** `echo $TAG` находится в `desc`, `vars` или в `cmds` файла `data.yml`
- **THEN** новое правило не выбирает эти значения

### Requirement: cloud-init
Расширение SHALL в YAML с первой строкой `#cloud-config` выбирать только строковые элементы корневых списков `bootcmd` и `runcmd`. Для вложенных списков сохраняется общее правило явного вызова.

#### Scenario: Команды cloud-init
- **WHEN** в `runcmd` записаны `echo $A` и `[sh, -c, echo $B]`
- **THEN** выбраны первая строка и только аргумент `echo $B`

#### Scenario: Границы правила cloud-init
- **WHEN** есть вложенный `[echo, $A]` либо строка `bootcmd` в документе без заголовка
- **THEN** новое правило не выбирает эти значения

### Requirement: Argo Workflows
Расширение SHALL в группе `argoproj.io/` для `Workflow`, `WorkflowTemplate` и `ClusterWorkflowTemplate` выбирать строку `spec.templates.*.script.source` при `script.command` из sh, bash или абсолютного пути к ним с необязательным вторым элементом `-c`, `-ec` или `-lc`.

#### Scenario: Команды Argo Workflows
- **WHEN** у шаблона `command: [/bin/bash]` и `source: echo $TAG`
- **THEN** выбран только `source`

#### Scenario: Границы правила Argo Workflows
- **WHEN** указан `[python]` или одноимённое поле находится в `inputs`
- **THEN** новое правило не выбирает эти значения

#### Scenario: Оболочка с опцией запуска
- **WHEN** в допустимом шаблоне command равен `[sh, -c]`, `[bash, -ec]` или `[/bin/bash, -lc]`, а source содержит `echo $TAG`
- **THEN** выбран только source целиком
- **AND** `[sh, -c, worker]`, `[python, -c]` и source с shebang Python не получают нового совпадения

### Requirement: Tekton
Расширение SHALL для `apiVersion` из группы `tekton.dev/` и `kind: Task` выбирать строки `spec.steps.*.script` без `command` и без shebang другого интерпретатора. Для `kind: Pipeline` применять то же правило к `spec.tasks.*.taskSpec.steps`.

#### Scenario: Команды Tekton
- **WHEN** шаг Task и встроенный шаг Pipeline содержат `script: echo $TAG`
- **THEN** подсвечены обе строки

#### Scenario: Границы правила Tekton
- **WHEN** блок начинается с `#!/usr/bin/python` либо задан `command: [pwsh]`
- **THEN** новое правило не выбирает эти значения

### Requirement: Устойчивость к некорректным пользовательским правилам
Расширение SHALL принимать rules как массив объектов с непустыми массивами непустых строк files и paths и языком bash или sh. Значение другого типа эквивалентно пустому массиву. Некорректный элемент игнорируется целиком без влияния на встроенные и корректные правила. Изменения применяются без сохранения YAML.

#### Scenario: Смешанный список
- **WHEN** рядом с корректным правилом для `services.*.startup` находятся `{}`, null, строки, объекты без files, с пустыми paths, нестроковым элементом массива или языком python
- **THEN** корректное правило и встроенная подсветка run при shell bash продолжают работать без ошибки поставщика

#### Scenario: Неверный тип и восстановление
- **WHEN** rules меняют с корректного списка на null или объект, затем на `[{}]` и обратно на корректный список
- **THEN** встроенная подсветка сохраняется на каждом шаге, а пользовательская исчезает и возвращается согласно действующим корректным правилам

### Requirement: Ссылочные теги GitLab
Расширение SHALL оставлять узел с YAML-тегом `!reference` и его содержимое без токенов shell при автоматическом и пользовательском выборе, включая алиасы на такой узел. Ссылки не разрешаются как пути конфигурации. Соседние команды и обычные локальные якоря обрабатываются независимо.

#### Scenario: Ссылка рядом с командой
- **WHEN** список script, before_script, after_script или pre_get_sources_script содержит `!reference [.base, script]` и `echo $TAG`
- **THEN** ни тег, ни имена внутри ссылки не получают токенов shell, а echo и $TAG подсвечены

#### Scenario: Вложение и явное правило
- **WHEN** выбранный пользовательским правилом список содержит вложенный список с алиасом на `&ref !reference [.base, script]`
- **THEN** определение ссылки сохраняет оформление YAML без токенов shell
- **AND** обычный якорь с командой в том же документе подсвечивается по прежним правилам

### Requirement: Шаблон запуска Bash в GitHub Actions
Расширение SHALL распознавать shell вида `bash -eo pipefail {0}` и с абсолютным путём к bash только в контексте workflow GitHub Actions, включая defaults задания и workflow. Между словами допустимы пробелы или табуляция. Иные опции, дополнительные слова, выражения и операторы не входят в это правило.

#### Scenario: Наследование шаблона
- **WHEN** workflow задаёт `defaults.run.shell: bash -eo pipefail {0}`, задание наследует его и шаг содержит run
- **THEN** выбрана строка run с сохранением исключений и границ выражений GitHub

#### Scenario: Однозначные границы
- **WHEN** shell равен `bash -eo pipefail {0} && echo extra`, `bash -c {0}`, `bash -eo pipefail ${{ inputs.file }}` или `pwsh -File {0}`
- **THEN** новый шаблон не выбирает run
- **AND** вне workflow общее правило shell/run по-прежнему не принимает `shell: bash -e`

### Requirement: Раздельный запуск shell в Compose
Расширение SHALL в файлах Compose, допустимых для правила healthcheck, объединять entrypoint и command одного services.* только при entrypoint как точном имени sh или bash, абсолютном пути к ним либо непустом списке строк и command как списке строк. Для последовательности применяется действующее правило аргумента после -c, -ec или -lc. Алиасы разрешены только внутри документа.

#### Scenario: Интерпретатор в entrypoint
- **WHEN** сервис содержит `entrypoint: /bin/bash` и `command: [-c, 'echo $$TAG $APP', worker]`
- **THEN** выбран только аргумент echo с контекстом Compose, $TAG подсвечено со второго доллара, $APP пропущено
- **AND** entrypoint, опции и worker не получают токенов shell

#### Scenario: Опция и аргументы через якоря
- **WHEN** один сервис содержит `entrypoint: [sh, -ec]` и command через локальный алиас на список `['echo $$TAG', worker]`
- **THEN** команда выделена один раз в определении списка независимо от порядка полей
- **AND** исключение пути использования или определения сохраняет действующий приоритет

#### Scenario: Неоднозначная форма
- **WHEN** задана строка `command: echo $TAG`, entrypoint python, отсутствующий entrypoint или поля находятся в разных сервисах
- **THEN** новое правило не выбирает команду
- **AND** существующий явный вызов `command: [sh, -c, 'echo $$TAG']` продолжает распознаваться
