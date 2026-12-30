# Spec Delta

## ADDED Requirements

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
