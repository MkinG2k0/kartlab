# KartLab MCP

MCP-сервер даёт агенту живой доступ к открытой вкладке KartLab: создать проект, поставить трубы и узлы, связать узлы, включить подрезку стыков, снять скриншот и прочитать отчёт по материалу. Сервер не хранит геометрию. Геометрия живёт в браузере, сервер только пересылает команды.

Пользовательский редактор описан в [README](../README.md). Устройство кода — в [проекте](project.md).

## Когда это работает

Мост включается только если страница открыта с этой машины:

- http://127.0.0.1:5173/ подключается сама, порт **4177**;
- другой локальный адрес можно указать явно: `?mcpPort=4177`.

Сайт на Vercel к MCP не подключается. Страница по HTTPS не откроет `ws://127.0.0.1`. Нужны локальный `npm run dev` и локальный процесс сервера.

Если открыто несколько вкладок, команды получает последняя подключившаяся.

## Запуск

В двух терминалах из каталога `kartlab`:

```bash
npm run dev
npm run mcp
```

`npm run mcp` — это `node mcp/server.mjs`. Зависимостей у сервера нет, хватает Node.js 18+. Порт меняется переменной `KARTLAB_MCP_PORT` (по умолчанию 4177). Слушает только `127.0.0.1`.

Проверка, что процесс жив:

```bash
curl http://127.0.0.1:4177
```

Ответ: `ok`, имя `kartlab-mcp`, порт и число подключённых вкладок `connectedTabs`.

В редакторе кнопка MCP открывает журнал. Там видно связь, активный проект и каждый вызов с параметрами, временем и ошибкой. Скриншот в журнале показывается картинкой. Кнопка «Переподключить» рвёт сокет и пробует снова; без этого вкладка сама повторяет попытку каждые 3 секунды.

## Подключение в Cursor

Файл настроек MCP (глобально или в проекте):

```json
{
  "mcpServers": {
    "kartlab": {
      "command": "node",
      "args": ["C:/Users/mk/Documents/ChatGPT/cart/kartlab/mcp/server.mjs"]
    }
  }
}
```

Путь в `args` замените на фактический каталог. После сохранения конфига откройте локальный KartLab и убедитесь, что `kartlab_status` возвращает `"connected": true`.

## Как идёт команда

```mermaid
sequenceDiagram
  participant Agent as Агент
  participant MCP as mcp/server.mjs
  participant Tab as Вкладка KartLab
  Agent->>MCP: tools/call kartlab_add_line
  MCP->>Tab: WebSocket {id, method: add_line, params}
  Tab->>Tab: mcpBridge меняет проект
  Tab-->>MCP: {id, result}
  MCP-->>Agent: текст JSON или картинка PNG
```

1. Агент говорит с процессом по stdin/stdout, JSON-RPC 2.0, протокол MCP `2024-11-05`. Имя сервера `kartlab-mcp`, версия `1.1.0`. Одна JSON-строка — одно сообщение.
2. Процесс поднимает WebSocket на `ws://127.0.0.1:4177`. Вкладка при открытии шлёт `{ "type": "hello", "info": { "screen", "projectName" } }`.
3. Имя инструмента `kartlab_<метод>` превращается в метод без префикса и уходит во вкладку. Ответ вкладки возвращается агенту текстом JSON.
4. `kartlab_capture_screenshot` дополнительно кладёт в ответ блок `image` (PNG). Префикс `data:image/png;base64,` срезается.
5. Нет вкладки — ошибка с номером порта. Вкладка молчит дольше 15 секунд — ошибка таймаута. Ошибка инструмента приходит как `isError: true` и текст, а не как обрыв JSON-RPC.
6. `kartlab_status` без вкладки не падает: возвращает `{ "connected": false, "port": 4177 }`.

Сообщения журнала и stderr сервера на stdout не пишутся, чтобы не ломать поток MCP.

## Правила построения

Их же сервер отдаёт в `instructions` при `initialize`.

Координаты — миллиметры, оси как в [проекте](project.md#система-координат).

- Непрерывную цепь одного профиля делайте одним `contour`. Замкнутый периметр и петля маятника — `closed: true`. Лонжерон, дуга, портал, арка — `closed: false`.
- `line` оставляйте одиночным прямым кускам: поперечина, стойка, распорка, ось, тяга.
- Симметрию задавайте `mirrorAxis: 1` и `mirrorOrigin: [0, 0, 0]`, а не второй копией координат. Уже существующие детали зеркальте через `kartlab_mirror_parts` или `kartlab_merge_mirror`.
- В `kartlab_batch_add` передавайте `autoPin: true` и `autoJoints: true`, чтобы общие узлы ехали вместе и торцы подрезались.
- Плавный гиб — `kartlab_add_bezier` или `knots` / `smoothIndices` у контура. Разворот прямоугольного сечения — `rollDeg`.
- После сборки вызовите `kartlab_inspect` и `kartlab_capture_screenshot`.

Каждая правка геометрии — один шаг отмены в редакторе. `kartlab_undo` и `kartlab_redo` ходят по этой истории.

## Инструменты

Имена ниже — как их видит агент. Во вкладку уходит хвост после `kartlab_`.

### Связь и проекты

| Инструмент | Что делает |
|---|---|
| `kartlab_status` | Есть ли вкладка и краткая сводка активного проекта |
| `kartlab_list_projects` | Все сохранённые проекты. Работает и с главной, и из редактора |
| `kartlab_create_project` | Пустой проект и сразу редактор. Обязателен `name` |
| `kartlab_open_project` | Открыть по `id` или `name` |
| `kartlab_clear_project` | Удалить детали, объекты, группы, стыки и пины открытого проекта |
| `kartlab_get_project` | Полный JSON открытого проекта |
| `kartlab_get_report` | Метраж, куски, углы реза. `wastePct` — запас в процентах, по умолчанию 10 |

Команды, которые меняют сцену, требуют открытый редактор. Список и создание проекта доступны с главной.

### Геометрия труб

Общие поля профиля, если их не передать: `w = 30`, `h = 30`, `t = 2`, `round = false`, цвет `#ffbe18`. `group` — имя или id папки; пустая строка снимает группу. `mirrorAxis`: `0` = X, `1` = Y, `2` = Z.

| Инструмент | Обязательное | Заметки |
|---|---|---|
| `kartlab_add_line` | `start`, `end` | Один прямой отрезок |
| `kartlab_add_contour` | `pts` (от 2 точек) | `closed`, `knots`, `smoothIndices`, `route` |
| `kartlab_add_bezier` | 4 точки | Либо `pts` из 4 точек, либо `start`, `c1`, `c2`, `end` |
| `kartlab_batch_add` | `items` | Несколько line / contour / bezier одним коммитом. Плюс `autoPin`, `autoJoints`, `pinTolerance` (мм, по умолчанию 1) |
| `kartlab_update_part` | `id` или `targetName` | Меняет путь, профиль, имя, группу, `hidden`. Зеркало и пины синхронизируются |
| `kartlab_delete_parts` | `ids`, `names` или `group` | Удаляет и трубы, и объекты сцены. `includeMirrors` по умолчанию `true` |
| `kartlab_join_parts` | `ids` или `names` | Склеивает открытые куски одного профиля по совпавшим концам. `simplifyCollinear` по умолчанию `true` |
| `kartlab_split_contour` | `nodeIndex` плюс `id` или `name` | Режет открытый контур или размыкает замкнутый в этом узле |

Элемент `items` в пакете повторяет поля линии, контура или Безье и требует `kind`: `line`, `contour` или `bezier`.

`route` вместо стальной трубы: `brake_hose`, `wire`, `harness`, `fuel_hose`, `coolant_hose`, `cable`. Диаметр и вид фитинга берутся из каталога трасс.

Узел контура (`knots[i]`):

```json
{ "in": [0, 0, 20], "out": [0, 0, -20], "split": false }
```

`in` и `out` — смещения ручек от точки `pts[i]`. `smoothIndices` помечает номера узлов, которые надо сгладить автоматически.

### Объекты

| Инструмент | Что делает |
|---|---|
| `kartlab_add_object` | Примитив или узел. Обязателен `type`. Дальше `name`, `pos`, `rot` (градусы XYZ), `params`, `color`, `opacity` (0.05…1), `group`, `mirrorAxis`, `mirrorOrigin` |
| `kartlab_update_object` | Правка по `id` или `targetName`. Зеркальная пара обновляется сама |

Типы: `box`, `cylinder`, `torus`, `sphere`, `cone`, `capsule`, `prism`, `plate`, `wheel`, `shock`, `engine`, `gearbox`, `fuel_tank`, `steering`, `cv_joint`, `seat`, `pedals`, `brake`, `battery`, `light`, `bracket`, `a_arm`.

Ключи `params` — в [таблице ниже](#параметры-объектов). Непереданные ключи получают значения каталога.

### Группы, пины, симметрия, сдвиг

| Инструмент | Что делает |
|---|---|
| `kartlab_create_group` | Папка. Обязателен `name`. `partIds` сразу кладёт в неё трубы и объекты |
| `kartlab_pin_nodes` | Связать якоря. Либо `nodes` (от двух `{partId\|partName, index}`), либо деталь (`partId` / `partName` + `nodeIndex`), либо `coord`. `tol` в мм, по умолчанию 1. `bindMirrors` по умолчанию `true` |
| `kartlab_auto_pin` | Найти все совпавшие якоря. Можно сузить `ids`, `names`, `group` |
| `kartlab_unpin_nodes` | Снять связь. `all: true` чистит все пины. `nodeIndex` снимает один узел одной детали |
| `kartlab_mirror_parts` | Создать связанного близнеца. Ось по умолчанию Y |
| `kartlab_unlink_mirror` | Разорвать связь, чтобы стороны правились отдельно |
| `kartlab_merge_mirror` | Сшить деталь с близнецом в один контур, если концы встречаются на плоскости симметрии. `newName` задаёт имя результата |
| `kartlab_transform_parts` | `offset` в мм; поворот `axis` (`"X"`, `"Y"`, `"Z"` или вектор) и `degrees`; сдвиг одного узла через `nodeIndex`; `split` рвёт касательную; `rollDeg` задаёт абсолютный поворот профиля |
| `kartlab_duplicate_parts` | Копия со сдвигом. По умолчанию `[50, 0, 0]`. Внутренние зеркала копии сохраняются |

Выбор целей везде одинаковый: `ids`, `names` и/или `group`. Имя сравнивается без учёта регистра.

### Стыки, вид, проверка

| Инструмент | Что делает |
|---|---|
| `kartlab_set_auto_joints` | Авто-врез на всю раму. Обязателен `enabled`. `gap` в мм (0), `caps` (false) |
| `kartlab_set_joint_rule` | `mode`: `auto`, `mitre`, `butt`. Без `ids`/`names` — правило на всю раму, с ними — на выбранный узел. `clearAll: true` стирает все правила |
| `kartlab_undo` / `kartlab_redo` | Отмена и повтор |
| `kartlab_set_view` | `view`: `3D`, `XY`, `XZ`, `YZ`. Можно указать деталь и `frame` (по умолчанию вписать в кадр) |
| `kartlab_inspect` | Габариты рамы и групп, виды деталей, пары симметрии, число пинов, предупреждения стыков, пересечения середин. `measurePairs`: `{label, a, b}` считает расстояние между двумя точками |
| `kartlab_capture_screenshot` | PNG вьюпорта. `view`, `partId` или `partName` приближают нужную деталь |

`mitre` — рез на ус, `butt` — первая деталь целая, остальные подрезаются по ней. Смысл режимов тот же, что в редакторе, см. [проект](project.md#стыки).

## Параметры объектов

Размеры в миллиметрах, углы в градусах. В `params` уходят только нужные ключи.

### Примитивы

| `type` | Ключи |
|---|---|
| `box` | `w`, `d`, `h` — ширина X, глубина Y, высота Z |
| `cylinder` | `diameter`, `height`, `innerDiameter` (0 = сплошной), `segments` |
| `torus` | `outerDiameter`, `tubeDiameter`, `radialSegments`, `tubularSegments` |
| `sphere` | `diameter`, `segments` |
| `cone` | `bottomDiameter`, `topDiameter`, `height`, `segments` |
| `capsule` | `diameter`, `length` (общая длина со сферами), `segments` |
| `prism` | `sides` (3…16), `diameter`, `height`, `innerDiameter` |
| `plate` | `w`, `d`, `thickness`, `cornerRadius`, `holeDiameter` |

### Узлы карта

| `type` | Ключи |
|---|---|
| `wheel` | `diameter`, `width`, `rimDiameter`, `hubDiameter`, `offset` (вылет ET), `bolts` (3…8) |
| `shock` | `length` (по осям ушей), `springDiameter`, `wireDiameter`, `coils`, `bodyDiameter`, `rodDiameter`, `eyeDiameter`, `eyeWidth` |
| `engine` | `length`, `width`, `height`, `shaftDiameter`, `shaftLength`, `cylinderTilt` |
| `gearbox` | `length`, `width`, `height`, `centerDistance`, `shaftDiameter`, `shaftLength` |
| `fuel_tank` | `length`, `width`, `height`, `cornerRadius`, `capDiameter`, `capHeight` |
| `steering` | `rackWidth`, `shaftLength`, `wheelDiameter`, `columnAngle`, `shaftDiameter` |
| `cv_joint` | `jointDiameter`, `jointLength`, `shaftDiameter`, `shaftLength`, `articulationDeg` |
| `seat` | `width`, `depth`, `backHeight`, `reclineDeg`, `thickness` |
| `pedals` | `pedalsCount` (2…3), `width`, `pedalHeight`, `baseDepth`, `angleDeg`, `masterCyl` (1 = с ГТЦ) |
| `brake` | `discDiameter`, `discThickness`, `boreDiameter`, `caliperSize`, `caliperAngle` |
| `battery` | `length`, `width`, `height`, `terminalHeight`, `holdDown` (1 = прижимная рамка) |
| `light` | `style` (0 фара, 1 прямоугольный, 2 LED-балка), `width`, `height`, `depth`, `mountHeight` |
| `bracket` | `width`, `height`, `thickness`, `holeDiameter`, `gap` (0 = одно ухо, больше нуля = П-скоба) |
| `a_arm` | `mode` (0 нижний А-рычаг, 1 верхний U, 2 полный узел), `reach`, `upperReach`, `pivotWidth`, `armSpacing`, `tubeDiameter`, `shockOffset` (0 = без уха), `withHub` (1 = кулак и ступица 4×110), `side` (0 = +Y, 1 = −Y) |

Пример рычага на правой стороне:

```json
{
  "type": "a_arm",
  "name": "Подвеска правая",
  "pos": [-200, 280, 180],
  "rot": [0, 0, 0],
  "params": { "mode": 2, "reach": 190, "side": 0, "withHub": 1 }
}
```

## Пример пакета рамы

```json
{
  "autoPin": true,
  "autoJoints": true,
  "items": [
    {
      "kind": "contour",
      "name": "Нижний контур",
      "closed": true,
      "pts": [[-400, 0, 80], [200, 0, 80], [200, 0, 200], [-400, 0, 200]],
      "mirrorAxis": 1,
      "mirrorOrigin": [0, 0, 0]
    },
    {
      "kind": "line",
      "name": "Поперечина",
      "start": [-400, -150, 80],
      "end": [-400, 150, 80]
    }
  ]
}
```

Так вызывается `kartlab_batch_add`. Контур лежит в плоскости симметрии и зеркалится по Y; поперечина уже соединяет обе стороны, поэтому зеркала у неё нет.

## Если команда не доходит

| Что видно | Что сделать |
|---|---|
| `connected: false` или «Нет подключённой вкладки» | Запустить `npm run dev` и `npm run mcp`, открыть http://127.0.0.1:5173/ |
| Таймаут 15 с | Вкладка зависла на тяжёлом STEP. Повторить после того, как в редакторе спадёт прогресс стыков |
| «Не найдено деталей» | Сверить имя в `kartlab_get_project`. Регистр не важен, лишние пробелы важны |
| Вкладка на Vercel молчит | Это ожидаемо. MCP только у локального адреса |
| Порт занят | Закрыть второй `npm run mcp` или задать другой `KARTLAB_MCP_PORT` и тот же `?mcpPort=` в адресе вкладки |
