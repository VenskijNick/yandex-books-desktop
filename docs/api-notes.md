# Внутреннее API Яндекс Книг: заметки (этап 0)

Публичного API у Яндекс Книг нет. Всё ниже собрано из трёх источников:

- открытые проекты, разбиравшие API (см. «Источники»);
- наши собственные проверки: анонимные запросы к публичным эндпоинтам и проверка существования маршрутов по коду ответа (401 — маршрут есть, 404 — нет);
- публичные JS-бандлы books.yandex.ru.

Колонка «Статус»:

- **live** — проверено реальным запросом 2026-11-10;
- **route** — маршрут существует (без токена отвечает 401), но формат ответа с токеном ещё не проверен;
- **3rd-party** — взято из сторонних клиентов;
- **todo** — нужно подтвердить через `npm run dev:netlog` на реальном аккаунте.

Весь доступ к API идёт через `src/main/api/`. Ответы разбираются нестрого, в `mappers.ts`.

## Хосты


| Назначение | URL                                                                                                                   |
| -------------------- | --------------------------------------------------------------------------------------------------------------------- |
| REST v5              | `https://api.bookmate.yandex.net/api/v5` (то же, что `api.bookmate.ru/api/v5`)                                 |
| Веб-GraphQL (BFF) | `POST https://books.yandex.ru/node-api/p-graphql/` — принимает только операции из allowlist |
| Обложки       | `https://api.bookmate.ru/assets/...` (без авторизации)                                                  |
| Аудио           | `https://audio.bookmate.ru/v2/media/t/<track>/<JWT>/play.m3u8`                                                        |
| Читалка       | `https://books.yandex.ru/reader/<uuid>?resource=book`                                                                 |

API принимает обычный `User-Agent` вида `YaBooksDesktop/x.y`. Притворяться браузером или мобильным приложением не нужно.

## Авторизация

- **OAuth implicit flow**: `https://oauth.yandex.ru/authorize?response_type=token&client_id=4483e97bab6e486a9822973109a14d05&state=…`.
  - Это client_id официального мобильного приложения (3rd-party: его используют все неофициальные клиенты).
  - Токен приходит во fragment редиректа на `yx4483e97bab6e486a9822973109a14d05…`.
  - Передаётся в заголовке `Auth-Token: y0_…`.
- Окно входа работает в той же partition `persist:yandex`, что встроенный сайт и читалка. Поэтому один вход авторизует и REST API, и books.yandex.ru (cookies `Session_id`).
- Токен хранится через `safeStorage` (Keychain / libsecret / KWallet).

## Используемые REST-эндпоинты


| Метод и путь                                      | Назначение                                                                             | Статус                                                   |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| `GET /profile`                                              | профиль                                                                                   | 3rd-party                                                      |
| `GET /profile/library_cards?page&per_page≤50`              | библиотека (книги)                                                                | 3rd-party (у and-vin — live)                                 |
| `POST /profile/library_cards` `{book_uuid}`                 | добавить книгу; 422 — книга уже в библиотеке                    | 3rd-party                                                      |
| `PUT /profile/library_cards/:uuid` `{lc:{progress,state}}`  | отметить «прочитано»                                                          | 3rd-party                                                      |
| `DELETE /profile/library_cards/:uuid`                       | убрать книгу                                                                          | 3rd-party                                                      |
| `GET /profile/audiobooks?page&per_page`                     | библиотека (аудиокниги, у каждой есть`audio_card`)                | **route**, формат — todo                                |
| `POST /profile/audio_cards` `{audio_card:{audiobook_uuid}}` | добавить аудиокнигу                                                            | **route**                                                      |
| `PUT /profile/audio_cards/:uuid` `{audio_card:{progress}}`  | **прогресс прослушивания в секундах от начала книги** | **route**, единицы взяты из веб-бандла* |
| `DELETE /profile/audio_cards/:uuid`                         | убрать аудиокнигу                                                                | todo                                                           |
| `GET /books/:uuid`                                          | карточка книги (с токеном —`library_card`)                                 | live                                                           |
| `GET /audiobooks/:uuid`                                     | карточка аудиокниги (с токеном —`audio_card`)                         | live                                                           |
| `GET /audiobooks/:uuid/playlists.json`                      | главы и подписанные HLS-ссылки                                            | live (анонимно — превью)                        |
| `GET /authors/:uuid`, `/authors/:uuid/books?role=author`    | автор                                                                                       | 3rd-party                                                      |
| `GET /series/:uuid`, `/series/:uuid/parts`                  | серия                                                                                       | 3rd-party                                                      |

\* В бандле сайта процент считается как `floor(audio_card.progress / duration * 100)`, где `duration` в секундах. Значит, `progress` тоже в секундах. Сам сайт ходит через GraphQL-мутацию `UpdateAudiobookLibraryCard(input: {audio_card: {uuid, state, hidden, …}})` с директивой `@bff`, а BFF проксирует её в перечисленные выше REST-вызовы.

REST-поиск (`/search`, `/books/search`) отвечает `{}`. Вместо него используется GraphQL-операция `Search` веб-BFF. Текст запроса должен побайтно совпадать с тем, что отправляет сайт (`src/main/api/queries.ts`). Типы: `TEXTBOOK`, `AUDIOBOOK`, `COMICBOOK`, `SERIES`.

## Аудио (контрольная точка: DRM нет)

- `playlists.json` → `tracks[] { uuid, number, availability, url.m3u8, duration { seconds, offset, preview } }`.
  - Значения `availability`:
    - `available` — глава доступна целиком;
    - `partial-available` — доступна до `preview` секунд;
    - `unavailable` — `url` нет.
  - Без токена первые главы доступны как превью, в JWT стоит `"fa": false`.
- Master-плейлист содержит 2 варианта AAC-LC `mp4a.40.2`: около 213 кбит/с и около 88 кбит/с.
- Media-плейлист — fMP4 с `EXT-X-BYTERANGE` по одному файлу `play.m4a`. **`EXT-X-KEY` нет (без шифрования), EME/DRM тоже нет.** Доступ ограничивает JWT в URL.
- CORS у CDN разрешает только `Origin: https://books.yandex.ru`. Наш UI открывается с `file://`, поэтому `setupAppSession()` переписывает `Access-Control-Allow-Origin` в ответах `audio.bookmate.ru`. Это делается только в сессии нашего UI.

## Веб-плеер сайта и ИИ-озвучка

- Сайт воспроизводит аудиокниги по маршруту `https://books.yandex.ru/reader/audio/<uuid>`. `src/main/media.ts` перехватывает переход на него (а также старт медиа на странице `/audiobooks/<uuid>`) и передаёт книгу в нативный плеер, чтобы не играли два плеера сразу.
- `webContents.executeJavaScript` на books.yandex.ru зависает: страница никогда не заканчивает загрузку. Поэтому код в страницу внедряется через `webContents.mainFrame.executeJavaScript`.
- **ИИ-озвучка («Виртуальный чтец»):**
  - у текстовой книги есть флаг `isCanSynthesis` в GraphQL-типе `TextBook`;
  - на сайте есть страница `/audio/<uuid>`, но кнопка «Слушать» там — диплинк `virtualNarrator` в мобильное приложение;
  - сам синтез доступен только через мобильный шлюз (persisted queries).
  
  Публичного способа получить озвучку нет, поэтому в клиенте её нет. Самостоятельный синтез по тексту из читалки мы не делаем: правообладатели разрешают синтез не для всех книг.

## Текст книг

- Контент (`/books/:uuid/metadata/v4`, `content/v4`) зашифрован AES ключом из `metadata_secret`.
- Чтение идёт в официальной читалке `books.yandex.ru/reader/:uuid` в окне приложения. Прогресс чтения синхронизирует сама читалка.

## Что проверить на реальном аккаунте (`npm run dev:netlog`)

1. Формат ответа `GET /profile/audiobooks`: `audiobooks[]` или `audio_cards[]`. Маппер принимает оба варианта.
2. Что `PUT /profile/audio_cards/:uuid` с `{audio_card:{progress}}` действительно сдвигает позицию в мобильном приложении.
3. Формат ответа `POST /profile/audio_cards`: возвращается сама карточка или `{audio_card}`.
4. Поля `/profile`: аватар и имя.

Сетевой лог пишется в `<userData>/netlog.jsonl`. Токены, cookies и JWT в нём замаскированы. Папка с данными приложения:

- macOS: `~/Library/Application Support/YaBooks/`;
- Linux: `~/.config/YaBooks/`.

## Источники

- [and-vin/yandex-books-bookmate-api](https://github.com/and-vin/yandex-books-bookmate-api) — OpenAPI и API.md
- [stepan163s/yandex-book-api](https://github.com/stepan163s/yandex-book-api) — клиент на Python
- [litvaerickson-spec/onyx-yandex-books](https://github.com/litvaerickson-spec/onyx-yandex-books) — прогресс через library_cards
