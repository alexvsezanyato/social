```
cp .env.development .env
ln -s compose.development.yaml compose.override.yaml
docker compose run --rm frontend npm i
docker compose up -d
docker compose exec php composer install
docker compose exec php composer migration -n migrate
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
