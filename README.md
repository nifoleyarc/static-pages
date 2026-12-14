# Selfsteal Kit — 16 продакшен-заглушек + автоуникализация при деплое

Готовый комплект для быстрой установки **рандомной и каждый раз уникальной по хешам** страницы-заглушки поверх `DigneZzZ/remnawave-scripts` (`caddy-selfsteal` / `nginx-selfsteal`) или обычного Nginx.

Все 16 шаблонов имитируют **реальные сервисы с большим и постоянным трафиком** (4K-видео, облачные диски, S3-бэкапы, GPU-рендер, RTMP/HLS-инжест, Docker-реестр, LiDAR-тайлы, ML-веса, игровой CDN, NVR-камеры, 3D CAD, RAW-фото, 4K-подкасты), не содержат ни одной внешней ссылки и полностью интерактивны.

---

## Быстрый старт: как залить на свой GitHub

1. Создай новый репозиторий на GitHub (публичный или приватный), например `nifoleyarc/static-pages`.
2. Открой файл `selfsteal-deploy.sh` и замени в строке 19 значение `REPO_SLUG`:
   ```bash
   REPO_SLUG="${SELFSTEAL_REPO:-nifoleyarc/static-pages}"
   ```
3. Залей содержимое папки `selfsteal-kit/` в корень своего репозитория:
   ```bash
   cd selfsteal-kit
   git init
   git add .
   git commit -m "Initial selfsteal kit (16 templates + uniquifier)"
   git branch -M main
   git remote add origin https://github.com/nifoleyarc/static-pages.git
   git push -u origin main
   ```

---

## Запуск на сервере (после `remnanode.sh` и `selfsteal.sh` от DigneZzZ)

### Публичный репозиторий (одной командой, как у DigneZzZ)
```bash
bash <(curl -Ls https://github.com/nifoleyarc/static-pages/raw/main/selfsteal-deploy.sh) @ install
```

### Приватный репозиторий (через GitHub Personal Access Token)
```bash
GITHUB_TOKEN="ghp_ВАШ_ТОКЕН" bash <(curl -Ls -H "Authorization: Bearer ghp_ВАШ_ТОКЕН" https://raw.githubusercontent.com/nifoleyarc/static-pages/main/selfsteal-deploy.sh) @ install
```

### Дополнительные команды
* Поставить конкретный шаблон (но всё равно с уникальными хешами):
  ```bash
  bash <(curl -Ls https://github.com/nifoleyarc/static-pages/raw/main/selfsteal-deploy.sh) @ install 07
  ```
* Перебросить на новый случайный шаблон и новые хеши:
  ```bash
  bash <(curl -Ls https://github.com/nifoleyarc/static-pages/raw/main/selfsteal-deploy.sh) @ reroll
  ```
* Посмотреть список всех 16 шаблонов:
  ```bash
  bash <(curl -Ls https://github.com/nifoleyarc/static-pages/raw/main/selfsteal-deploy.sh) @ list
  ```
* Указать путь/домен вручную (если нестандартная установка):
  ```bash
  bash <(curl -Ls https://github.com/nifoleyarc/static-pages/raw/main/selfsteal-deploy.sh) @ install --dir /opt/caddy/html --domain sub.example.com
  ```

Скрипт сам находит `/opt/caddy/html` (или `/var/www/html` через `docker inspect`), читает `SELF_STEAL_DOMAIN` из `/opt/caddy/.env`, **не трогает `.well-known`**, раскладывает уникализированные файлы и перезапускает `caddy-selfsteal` / `nginx`.

---

## Как именно работает уникализация (`uniquify.py`)

Даже если два сервера выберут **один и тот же шаблон**, движок на чистом Python 3 (без внешних пакетов) меняет все уровни, по которым сканеры (Shodan, Censys, активные пробы ТСПУ) связывают серверы в кластеры:

1. **Бренд, `<title>`, `<meta>`, JSON-LD и видимые метрики:** подставляется случайный вариант бренда из пула (8 брендов на шаблон), новый заголовок/описание, валидный `application/ld+json`, `manifest.<hash>.webmanifest`, `robots.txt`, `sitemap.xml`, а также слегка варьируются отображаемые объёмы (GB/TB/Mbps).
2. **Палитра и микросдвиг HSL:** выбирается 1 из 4 дизайнерских палитр + случайный микросдвиг оттенка/яркости (±4°), так что цвета остаются гармоничными, но все HEX-значения уникальны.
3. **Переименование всех CSS-переменных:** все `--var` в `:root` синхронно переименовываются в случайные короткие имена в CSS, HTML и JS.
4. **Структура DOM (100% безопасно для JS):** добавляются framework-подобные scoped-атрибуты (`data-v-xxxxxx` / `data-s-xxxxxx`) и уникальный utility-класс на структурные теги, меняется форматирование CSS.
5. **Случайные пути и хешированные имена ассетов:** вместо предсказуемого `/assets/style.css` на каждом сервере своя папка (`static/`, `dist/`, `_app/immutable/`, `bundles/` и т.д.) и файлы вида `app.8f3a1c2d.css`, `runtime.a0c42d18.js`, `mark.5c8a20f1.svg`.
6. **Уникальный `favicon.ico` + `favicon.svg` (ломает Shodan `http.favicon.hash`):** на каждом деплое `favicon.ico` (32×32 PNG-in-ICO) рендерится заново с текущей палитрой и незаметной 1–2 LSB вариацией в паре фоновых пикселей. В конце деплоя скрипт выводит `index.html SHA-256`, `favicon SHA-256` и `Shodan favhash (MurmurHash3)` — их можно сравнить между двумя серверами.

---

## Список всех 16 шаблонов (`templates/`)

| # | Папка | Сервис | Стиль |
|---|---|---|---|
| 01 | `01-reelroom-video` | 4K видео-ревью и ProRes мастера *(Frame.io)* | Графит + фиолетовый |
| 02 | `02-silodrive-cloud` | Командный облачный диск 50 ГБ *(Dropbox)* | Светлый + синий |
| 03 | `03-coldstore-s3` | S3-бэкапы и снапшоты *(Backblaze B2)* | Тёмный сайдбар + светлый дашборд |
| 04 | `04-modbay-assets` | Хаб модов, карт и 8K текстур *(Modrinth)* | Лаванда + слива + малина |
| 05 | `05-rendergrid-gpu` | Облачные GPU-станции и рендер-ферма *(RunPod)* | Светлый стальной + оранжевый |
| 06 | `06-synccast-meet` | HD-видеокомнаты и записи *(Loom / Whereby)* | Кремовый + кобальт |
| 07 | `07-streamforge-live` | Live RTMP/SRT инжест и LL-HLS транскодинг *(Mux)* | Обсидиан + циан |
| 08 | `08-soundvault-daw` | Lossless 96kHz/24-bit WAV стемы и мастеринг *(Splice)* | Тёплый уголь + золото |
| 09 | `09-dockyard-registry` | Приватный OCI Docker & Helm реестр *(Harbor)* | Светлый DevOps + индиго |
| 10 | `10-geotiles-maps` | Спутниковые GeoTIFF и LiDAR тайлы *(Mapbox)* | Глубокий морской + изумруд |
| 11 | `11-datasetlab-ml` | ML-веса `.safetensors` и Parquet датасеты *(HF)* | Белая бумага + сланец + янтарь |
| 12 | `12-gamepatch-cdn` | Игровой дельта-патчер и Edge PoP CDN *(SteamPipe)* | Карбон + кислотный лайм |
| 13 | `13-cctvgrid-nvr` | Облачный NVR и мульти-камерная консоль *(Verkada)* | Холодный графит + синий |
| 14 | `14-cadbeam-3d` | Браузерный 3D CAD/BIM и USDZ вьювер *(Speckle)* | Инженерный светлый + алый |
| 15 | `15-rawfolio-photo` | RAW-галерея и клиентский пруфинг *(Pixieset)* | Айвори + антрацит + олива |
| 16 | `16-podstudio-master` | Мультитрековая 4K-студия подкастов *(Riverside)* | Ночная слива + коралл |
