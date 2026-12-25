# Managely Security v7

## Установка в Codespaces

1. Сохраните резервную копию прогресса через «Прогресс → Резервная копия».
2. В Codespaces убедитесь, что git status чистый, затем создайте ветку:
   git switch -c security-v7
3. Загрузите архив Managely_Security_v7.zip в корень Codespaces.
4. Удалите старые отслеживаемые копии командой:
   git rm -r -- management math microeconomics profession philosophy
   git rm -- study.js style.css Managely_Pages.zip Managely_Study_Today_Intro.zip
5. Распакуйте:
   unzip -o Managely_Security_v7.zip -d .
6. Проверьте:
   python3 verify-security.py
   git add index.html app.js boot.js sw.js study-state.js study-ui.js management math microeconomics profession philosophy SECURITY-V7.md verify-security.py
   git diff --cached --stat
7. Запустите локальный сервер для ручной проверки:
   python3 -m http.server 8000
   Откройте порт 8000 через Ports в Codespaces. Проверьте предметы, поиск,
   тест, отметки, экспорт, обновление страницы и переход со старых адресов.
   Для проверки офлайн используйте HTTPS preview Codespaces или localhost.
   В инструментах разработчика включите Offline после готовности PWA.
8. Остановите сервер Ctrl+C, затем:
   git commit -m "Harden rendering and consolidate PWA v7"
   git push -u origin security-v7
9. Откройте Pull Request в main и проверьте результат перед Merge.

## Изменения

- app.js и boot.js вынесены из HTML. Динамические обработчики используют
  делегирование событий. Числа вариантов проверяются и экранируются.
- CSP в index.html запрещает встроенные скрипты, разрешает скрипты только
  со своего origin. Для существующих стилей оставлен unsafe-inline.
  Политика в meta имеет ограничения, в частности frame-ancestors требует
  HTTP-заголовка сервера. Для будущего бэкенда политику нужно пересмотреть.
- Старые страницы заменены переходами на основной интерфейс с выбором предмета.
- Старый philosophy/sw.js оставлен как механизм снятия регистрации старого
  worker. Браузеру может потребоваться подключение к интернету и закрытие
  старых вкладок для получения обновления.
- Корневой worker использует новый кэш v7 и точное сопоставление URL.
- Старые ZIP и устаревший React-бандл удалены из текущего дерева Git.
- localStorage не очищается. Прогресс текущей версии сохраняется.
  Старые записи v5:math, v5:microeconomics и v5:profession используют
  другие идентификаторы заданий. Автоматический перенос этих записей не
  реализован. Они остаются в localStorage; сохраните их отдельно перед
  сменой домена или очисткой данных браузера. Для их переноса нужна таблица
  соответствия идентификаторов.

## Проверки

verify-security.py проверяет структуру файлов, наличие ресурсов,
отсутствие inline-обработчиков в HTML и синтаксис JS через node --check.
Это статическая проверка. Полноценная проверка браузера и обновления
ранее установленной PWA выполняется отдельно. Изменения в GitHub и
на сайте автоматически не публикуются.
