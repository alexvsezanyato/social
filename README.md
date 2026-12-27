```
cp .env.development .env
ln -s compose.development.yaml compose.override.yaml
docker compose run --rm frontend npm i
docker compose up -d
docker compose exec php composer install
docker compose exec php composer migrations -n migrate
docker compose exec frontend npm i
docker compose exec frontend npm run build
```

Функционал:
- Регистрация, Вход
- Создание постов
    - Текст
    - Прикрепление изображений
    - Прикрепление файлов
- Комментирование постов

### Публикация через API

При успешном запросе `POST /api/posts` и `POST /api/post-comments` возвращают
`201 Created` и созданный объект в JSON. Формат совпадает с ответом
`GET` по идентификатору. Поле `id` находится внутри объекта.

### Тесты

```sh
docker compose exec php vendor/bin/pest
docker compose exec frontend npm test
```

Серверные тесты используют SQLite в памяти и временный каталог для файлов.
Клиентские тесты запускают компоненты через Vite в Node.js и подменяют ответы API.

### Личные сообщения

В разделе [Messages](/messages) можно найти пользователя по логину или имени.
Кнопка Message в профиле открывает тот же диалог. Enter отправляет текст,
Shift+Enter вставляет новую строку. Лимит сообщения составляет 2000 символов.

Для обновления уже работающего окружения разработки из корня проекта выполните

```sh
docker compose exec php vendor/bin/doctrine-migrations migrate -n
docker compose up -d --build events
docker compose exec nginx nginx -t
docker compose exec nginx nginx -s reload
```

При использовании собранного фронтенда также выполните `docker compose exec frontend npm run build`.

- `POST /api/messages` принимает `{"recipientId": 2, "text": "Привет"}`. Сервер определяет отправителя по сессии и возвращает сообщение с кодом 201.
- `GET /api/messages` возвращает последнее сообщение каждой личной переписки.
- `GET /api/messages?peerId=2` возвращает последние 50 сообщений с пользователем 2 в хронологическом порядке. Для предыдущей страницы передайте `before` с ID самого раннего загруженного сообщения.
- `GET /api/events` открывает один поток SSE на вкладку. Nginx проверяет сессию через внутренний запрос в PHP и передаёт сервису events идентификатор пользователя. Не публикуйте порт сервиса напрямую.

PostgreSQL отправляет уведомление через LISTEN/NOTIFY после фиксации транзакции.
Событие `message:created` содержит только ID. Вкладка обновляет открытый диалог
или список переписок через HTTP. При переподключении она заново запрашивает
последнюю страницу из БД. Более ранняя история доступна через Earlier messages.
Зелёная точка в меню отмечает активность за время работы вкладки.
