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

## Подключение в Codex

В каталоге `kartlab` сервер можно зарегистрировать через PowerShell.

```powershell
codex mcp add kartlab -- (Get-Command node).Source (Resolve-Path mcp/server.mjs).Path
codex mcp get kartlab
```

При запуске через Codex отдельный `npm run mcp` на том же порту не нужен. Перед правкой проверьте `projectId` из `kartlab_status`. Для тестовых вкладок есть параметр `?mcpPort=0`, который отключает мост.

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

1. Агент говорит с процессом по stdin/stdout, JSON-RPC 2.0, протокол MCP `2024-11-05`. Имя сервера `kartlab-mcp`, версия `1.4.0`, поддерживается `tools.listChanged`. Одна JSON-строка — одно сообщение.
2. Процесс поднимает WebSocket на `ws://127.0.0.1:4177`. Вкладка при открытии шлёт `{ "type": "hello", "info": { "screen", "projectName" }, "catalog": { "objects", "routes" } }`. При подключении вкладки сервер обновляет схемы типов объектов, полей `params` и трасс напрямую из редактора и отправляет `notifications/tools/list_changed`.
3. Имя инструмента `kartlab_<метод>` превращается в метод без префикса и уходит во вкладку. Ответ вкладки возвращается агенту текстом JSON.
4. `kartlab_capture_screenshot` дополнительно кладёт в ответ блок `image` (PNG). Префикс `data:image/png;base64,` срезается.
5. Нет вкладки — ошибка с номером порта. Вкладка молчит дольше 15 секунд (180 секунд для `kartlab_export`) — ошибка таймаута. Ошибка инструмента приходит как `isError: true` и текст, а не как обрыв JSON-RPC.
6. `kartlab_status` и `kartlab_capabilities` работают и без открытой вкладки: `kartlab_status` возвращает `{ "connected": false, "port": 4177, "catalogSource": "bundled", ... }`.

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

### Связь, каталог и проекты

| Инструмент | Что делает |
|---|---|
| `kartlab_capabilities` | Все 56 команд, типы объектов и трасс, статус подключения и `catalogSource` (`editor` или `bundled`). Фильтры `search` и `details` |
| `kartlab_status` | Есть ли вкладка и краткая сводка активного проекта |
| `kartlab_list_templates` | Список встроенных шаблонов (`Arachnid 01`, `Sprint Kart`, `Cross Buggy`) |
| `kartlab_list_projects` | Все сохранённые проекты. Работает и с главной, и из редактора |
| `kartlab_create_project` | Пустой проект или копия шаблона по `templateId` и сразу редактор. Обязателен `name` |
| `kartlab_open_project` | Открыть по `id` или `name` |
| `kartlab_clear_project` | Удалить детали, объекты, группы, стыки и пины открытого проекта |
| `kartlab_get_project` | Состояние открытого проекта, включая `date` и `links` |
| `kartlab_apply_geometry` | Пакет правок с одной отменой. Передайте `projectId` и `date` из текущего снимка, массив `updates` с координатами существующих объектов и деталей, включая зеркальные пары. Необязательный `links` заменяет весь список связей. При смене проекта или даты команда отклоняется |
| `kartlab_get_report` | Метраж, заготовки, оценка закупки хлыстов, углы реза и сводка трасс. `wastePct` — запас по метражу, по умолчанию 10%; `cutPlanningMode`: `authored` (как STEP) или `suggested` (автопредложение, по умолчанию) |
| `kartlab_export` | Запуск скачивания в браузере: `json`, `step`, `glb`, `stl`, `csv`, `txt` (`wastePct` и `cutPlanningMode` для CSV/TXT). Возвращает запрошенное имя файла |

Команды, которые меняют сцену, требуют открытый редактор. `kartlab_capabilities`, `kartlab_status`, `kartlab_list_projects`, `kartlab_list_templates`, `kartlab_create_project`, `kartlab_open_project` и `kartlab_get_catalog` доступны и с главной страницы.

В отчёте `totalBars6m` и `profiles[].bars6m` остаются числами: это оценка с запасом только для заготовок, которые помещаются в 6 м. `stock6m.packedBars` показывает результат приближённой раскладки без запаса; `lengthOnlyLowerBoundBars` — нижняя граница только по метражу, не план закупки. Принят пропил 3 мм между заготовками без торцевой подрезки. При `stock6m.overlengthQty > 0` чисел закупки недостаточно для всего проекта; размеры и количества исключённых заготовок перечислены в `profiles[].stock6m.overlength`.

### Свои объекты

| Команда | Действие |
|---|---|
| `kartlab_list_custom_objects` | Показывает шаблоны, их ID и экземпляры в проектах |
| `kartlab_get_custom_object` | Возвращает полное определение шаблона и его версию `date` |
| `kartlab_create_custom_object` | Создаёт шаблон из `definition` в локальных координатах или захватывает геометрию из активного проекта по `selection.ids` / `selection.group` |
| `kartlab_update_custom_object` | Обновляет общее определение по `id` и актуальной `date`. Переданные массивы заменяются целиком |

Библиотека доступна с главной страницы. Для захвата геометрии нужен открытый проект. `preview: true` проверяет определение перед сохранением. Чтобы вставить экземпляр, вызовите `kartlab_add_object` с `type: "custom"` и `customId`. Каталог с фильтром `types: ["custom"]` показывает параметры и точки привязки шаблонов. Значения из `params` принадлежат конкретному экземпляру, остальные берутся из шаблона.

Точки пользовательского объекта имеют стабильный `snapId`: `point:<id>` для точки шаблона и `origin` для центра экземпляра. При замене списка связей через `kartlab_apply_geometry` сохраняйте `snapId`, если он есть в результате `kartlab_get_project`. Поле `node` и аргументы команд по-прежнему принимают названия. Переименование не разрывает связь, а скрытая или удалённая точка остаётся в записи как недоступная: `kartlab_inspect` показывает `unavailable: true`, и связь не переносится на новую точку с тем же названием.

Параметр из `paramDefs` может менять несколько свойств через `bindings`. Например, один параметр вылета меняет координату втулки и точку крепления, толщина управляет свойством трубы `partT`, а переключатель управляет свойством `visible`. Формула `expr` может использовать ключи параметров и `val` для значения текущего параметра. Для действующих связей сохраняйте названия точек крепления.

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
| `kartlab_fillet_corner` | `nodeIndex` плюс `id`/`name` | Скругляет угол контура или стык двух труб (`peerId`). Без `radius` возвращает допустимый диапазон |
| `kartlab_edit_path` | `nodeIndex`, `action` | Правка узла контура: `insert`, `remove`, `smooth`, `corner` |
| `kartlab_bind_endpoint` | `partId`, `end`, `objectId` | Привязывает/отвязывает конец рулевой тяги или тормозного шланга к узлу объекта (`node`) |

Элемент `items` в пакете повторяет поля линии, контура или Безье и требует `kind`: `line`, `contour` или `bezier`.

`route` вместо стальной трубы: `brake_hose`, `wire`, `harness`, `fuel_hose`, `coolant_hose`, `cable`. Диаметр и вид фитинга берутся из каталога трасс.

Узел контура (`knots[i]`):

```json
{ "in": [0, 0, 20], "out": [0, 0, -20], "split": false }
```

`in` и `out` — смещения ручек от точки `pts[i]`. `smoothIndices` помечает номера узлов, которые надо сгладить автоматически.

### Объекты и привод

| Инструмент | Что делает |
|---|---|
| `kartlab_get_catalog` | Схемы примитивов, сборок и трасс. Фильтр `types`, компактный режим `summary`, точки привязки `snapPoints: true` |
| `kartlab_add_object` | Примитив или узел. Обязателен `type`. Дальше `name`, `pos`, `rot` (градусы XYZ), `endpoints`, `params`, `color`, `opacity` (0.05…1), `group`, `sourcePartIds`/`sourcePartNames`, `linkTo`, `mirrorAxis`, `mirrorOrigin` |
| `kartlab_update_object` | Правка по `id` или `targetName`. Зеркальная пара и связанные узлы обновляются сами |
| `kartlab_get_drive` | Центры, звёзды, валы, передаточное отношение, натянутая/смоделированная длина цепи, число звеньев, провис и предупреждения (`inspectionPose: true` учитывает кинематику) |
| `kartlab_bind_drive` | Привязывает звезду к валу (`shaftId`) или цепь к концам (`firstId`/`secondId`). `null` отвязывает, `preview: true` проверяет без сохранения |

Типы: `box`, `cylinder`, `torus`, `sphere`, `cone`, `capsule`, `prism`, `plate`, `wheel`, `shock`, `chain`, `sprocket`, `engine`, `gearbox`, `fuel_tank`, `steering`, `cv_joint`, `seat`, `pedals`, `brake`, `battery`, `light`, `bracket`, `a_arm`, `skid_plate`, `rear_axle`, `rear_swingarm`, `pivot_bushing`, `kart_pedal`.

Ключи `params` — в [таблице ниже](#параметры-объектов). Непереданные ключи получают значения каталога.

Для `chain` параметр `endpoints` задаёт два центра в мировых координатах, а `kartlab_bind_drive` связывает звезду с `gearbox`/`engine` и концы цепи со звёздами или встроенной звездой `rear_axle`. Длина `0` включает автоподбор чётного числа звеньев. При ручной передаче полного списка `links` используйте `kartlab_apply_geometry` (или `kartlab_link_objects` / `kartlab_unlink_objects` для общих связей).

### Группы, пины, симметрия, сдвиг

| Инструмент | Что делает |
|---|---|
| `kartlab_create_group` | Папка. Обязателен `name`. `partIds` сразу кладёт в неё трубы и объекты |
| `kartlab_edit_group` | Переименовать (`action: "rename"`, `name`) или расформировать без удаления деталей (`action: "dissolve"`) |
| `kartlab_set_visibility` | Показать/скрыть (`visible`) выбранные трубы и объекты по `ids`, `names`, `group` или `all: true` |
| `kartlab_pin_nodes` | Связать якоря. Либо `nodes` (от двух `{partId\|partName, index}`), либо деталь (`partId` / `partName` + `nodeIndex`), либо `coord`. `tol` в мм, по умолчанию 1. `bindMirrors` по умолчанию `true` |
| `kartlab_auto_pin` | Найти все совпавшие якоря и совместимые узлы объектов (`tol`, `objectTol`). Можно сузить `ids`, `names`, `group` |
| `kartlab_unpin_nodes` | Снять связь. `all: true` чистит все пины и связи объектов. `nodeIndex` снимает один узел одной детали |
| `kartlab_link_objects` | Притянуть (`snap`) и связать узел объекта со вторым объектом или трубой рамы (`mid` или индекс узла) |
| `kartlab_unlink_objects` | Удалить связи объектов по `linkId`, `ids`/`names`/`group` или `all: true` |
| `kartlab_mirror_parts` | Создать связанного близнеца. Ось по умолчанию Y |
| `kartlab_unlink_mirror` | Разорвать связь, чтобы стороны правились отдельно |
| `kartlab_merge_mirror` | Сшить деталь с близнецом в один контур, если концы встречаются на плоскости симметрии. `newName` задаёт имя результата |
| `kartlab_transform_parts` | `offset` в мм; поворот `axis` (`"X"`, `"Y"`, `"Z"` или вектор) и `degrees`; сдвиг одного узла через `nodeIndex`; `split` рвёт касательную; `rollDeg` задаёт абсолютный поворот профиля |
| `kartlab_duplicate_parts` | Копия со сдвигом. По умолчанию `[50, 0, 0]`. Внутренние зеркала копии сохраняются |

Выбор целей везде одинаковый: `ids`, `names` и/или `group`. Имя сравнивается без учёта регистра.

### Стыки, рабочая область, инспекция и вид

| Инструмент | Что делает |
|---|---|
| `kartlab_set_auto_joints` | Авто-врез на всю раму. Обязателен `enabled`. `gap` в мм (0), `caps` (false) |
| `kartlab_set_joint_rule` | `mode`: `auto`, `mitre`, `butt`. Без `ids`/`names` — правило на всю раму, с ними — на выбранный узел. `clearAll: true` стирает все правила |
| `kartlab_set_workspace` | Чтение и настройка рабочей плоскости (`plane`, `height`, `step`), `grid`, `snap`, `lines`, `symmetry`, `mirrorAxis`, `mirrorOrigin` и `selection` |
| `kartlab_get_inspection` | Состояние инспекции: плоскость сечения, границы модели, телеметрия подвески, таймлайн, закладки и маркеры |
| `kartlab_set_section` | Включить/настроить плоскость сечения (`axis`, `offset`, `angleA`, `angleB`, `flip`, `showPlane`, `showContours`, `reset`) |
| `kartlab_get_front_clearance` | Приближённый зазор шины до рамы, связанной тяги и сферического наконечника. По умолчанию ход 0…75 мм, геометрический поворот ±40°. Точный выбор колеса через `wheelIds`; проект не меняется. |
| `kartlab_set_kinematics` | Предпросмотр хода в мм через `frontLeft`, `frontRight`, `rearSwingarm` или раздельные `rearLeft` и `rearRight`. Для возврата к исходной геометрии передайте `enabled: false` |
| `kartlab_set_timeline` | Управление таймлайном инспекции: `mode`, `track` (`wave`/`bump`/`diagonal`/`roll`), `playing`, `speed`, `position`, `bookmark` (`add`/`remove`), `close` |
| `kartlab_undo` / `kartlab_redo` | Отмена и повтор |
| `kartlab_set_view` | `view`: `3D`, `XY`, `XZ`, `YZ`. Можно указать деталь и `frame` (по умолчанию вписать в кадр) |
| `kartlab_inspect` | Габариты рамы и групп, виды деталей, пары симметрии, число пинов, связи объектов, предупреждения стыков, пересечения середин. `measurePairs`: `{label, a, b}` считает расстояние между двумя точками |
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
| `chain` | `centerDistance`, `diameterA`, `diameterB`, `length`, `pitch`, `rollerDiameter`, `innerWidth`, `plateHeight`, `thickness`, `pinDiameter` |
| `sprocket` | `teeth`, `pitch`, `thickness`, `boreDiameter`, `hubDiameter`, `hubWidth`, `holes`, `boltCircle`, `holeDiameter`, `phase` |
| `shock` | `length` (по осям ушей), `springDiameter`, `wireDiameter`, `coils`, `bodyDiameter`, `rodDiameter`, `eyeDiameter`, `eyeWidth`, `mounts` (0…3) |
| `engine` | `length`, `width`, `height`, `shaftDiameter`, `shaftLength`, `cylinderTilt` |
| `gearbox` | `length`, `width`, `height`, `centerDistance`, `shaftDiameter`, `shaftLength` |
| `fuel_tank` | `length`, `width`, `height`, `cornerRadius`, `capDiameter`, `capHeight` |
| `steering` | `rackWidth`, `shaftLength`, `wheelDiameter`, `columnAngle`, `shaftDiameter` |
| `cv_joint` | `jointDiameter`, `jointLength`, `shaftDiameter`, `shaftLength` (0 = одиночная граната), `articulationDeg` |
| `seat` | `width`, `depth`, `backHeight`, `reclineDeg`, `thickness` |
| `pedals` | `pedalsCount` (2…3), `width`, `pedalHeight`, `baseDepth`, `angleDeg`, `masterCyl` (1 = с ГТЦ) |
| `brake` | `discDiameter`, `discThickness`, `boreDiameter`, `caliperSize`, `caliperAngle` |
| `battery` | `length`, `width`, `height`, `terminalHeight`, `holdDown` (1 = прижимная рамка) |
| `light` | `style` (0 фара, 1 прямоугольный, 2 LED-балка), `width`, `height`, `depth`, `mountHeight` |
| `bracket` | `width`, `height`, `thickness`, `holeDiameter`, `gap` (0 = одно ухо, больше нуля = П-скоба) |
| `a_arm` | `mode` (0 нижний А-рычаг, 1 верхний U, 2 полный узел), `reach`, `upperReach`, `pivotWidth`, `armSpacing`, `tubeDiameter`, `shockOffset` (0 = без уха), `withHub` (1 = кулак и ступица 4×110), `hubLength`, `side` (0 = +Y, 1 = −Y), `frameMounts` (0…2), `mountDepth` |
| `skid_plate` | `thickness`, `margin`, `mount` (−1/0/1), `normalOffset`, `cornerRadius`, `ribStyle` (0…2), `ribHeight`, `ribPitch`, `w`, `d` |
| `rear_axle` | `length`, `shaftDiameter`, `sprocketPos`, `sprocketDiameter`, `sprocketTeeth`, `sprocketThickness`, `brakePos`, `discDiameter`, `discThickness`, `caliperSize`, `caliperAngle`, `bearingSpan`, `bearingAngle` |
| `rear_swingarm` | `length`, `pivotSpan`, `rearWidth`, `tubeSize`, `dropZ`, `bushingDiameter`, `bushingLength`, `shockOffset` (уши амортов и поперечный усилитель), `axleOffset` (положение подшипников оси X), `bearingDrop` (опускание подшипников под балку Z), `bearingDiameter`, `rearClose` (0 открыто, 1 прямая задняя балка, 2 скошенный бампер), `trussStyle` (0 плоская рама, 1 ферма), `frameMounts` (0…2), `mountDepth` |
| `pivot_bushing` | `bushingDiameter`, `bushingLength`, `boltDiameter`, `mountStyle` (0…2), `mountDepth`, `earThickness`, `sleeveWall`, `mateStyle` (0…2), `mateHeight`, `mateWidth`, `mateThickness`, `mateOffset`, `mateAngle` |
| `kart_pedal` | `mirror` (0 правая, 1 левая), `height`, `padWidth`, `padHeight`, `armWidth`, `thickness`, `angleDeg`, `offsetY`, `boltDiameter`, `boltLength`, `withSpring` (0/1) |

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

## Монтажные отверстия на пластине

В `kartlab_get_catalog` запросите тип `plate`. При добавлении через `kartlab_add_object` или изменении через `kartlab_update_object` в `params` можно задать до четырёх независимых сквозных отверстий. Для каждого номера от 1 до 4 задаются `hole1Diameter`, `hole1X`, `hole1Y` и аналогичные поля. Координаты отсчитываются в миллиметрах от центра пластины в её локальной плоскости XY, до применения `pos` и `rot`. Нулевой диаметр отключает соответствующее отверстие. Старое поле `holeDiameter` по-прежнему задаёт центральное отверстие.

У включённых отверстий появляются точки «Отверстие 1» и т. д. Вы можете прочитать их в `kartlab_inspect` и указать как `fromNode`/`toNode` в `linkTo` или `kartlab_link_objects`. Отверстия не должны пересекаться или задевать край, включая скруглённые углы. Проверка описывает геометрию модели, а не пригодность детали к изготовлению.


### Проверка передних зазоров

`kartlab_get_front_clearance` и «Инспекция → Кинематика → Зазоры передней подвески» используют одну проверку по исходной модели. Она ищет точные связи колеса со ступицей переднего двухрычажного кулака, не подбирает колесо по имени или близости. Шаг не больше 25 мм по ходу и 10° по геометрическому повороту; концы и ноль (если он входит в интервал) включены. Ход (`requestedBumpMm` и `actualBumpMm`) измеряется вдоль локальной оси Z подвески, а не вдоль мировой Z. Недостижимый ход не подменяется ближайшим положением.

Шина представлена кольцевой огибающей по номинальному диаметру диска, ширине и наружному диаметру шины. Трубы оценены огибающими вдоль осевых линий; проверяются видимые детали, без вырезов и с учётом запаса дискретизации. Тяга проверяется только как прямой связанный отрезок от рейки до сошки, наружный шарнир только как связанная сфера. Проверка не моделирует рулевой привод, деформацию шины или детали крепежа. Внутренний профиль диска всегда помечен как «не проверен». Ноль или отрицательный зазор — возможное пересечение приближённых огибающих, не подтверждённое столкновение. Положительная оценка относится лишь к выбранным парам в проверенных положениях и не является проверкой безопасности конструкции.
