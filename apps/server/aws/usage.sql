\pset footer off
\echo 'Each day'
WITH used AS (SELECT DISTINCT day, by FROM uses WHERE what IN ('open', 'edit_ai', 'edit_hand')),
     made AS (SELECT by, min(day) AS day FROM uses WHERE what LIKE 'create%' GROUP BY by)
SELECT day,
  count(*) FILTER (WHERE what = 'visit') AS people,
  (SELECT count(*) FROM used WHERE used.day = uses.day) AS diagrams_used,
  (SELECT count(*) FROM used JOIN made USING (by) WHERE used.day = uses.day AND made.day < uses.day) AS used_again_later,
  count(*) FILTER (WHERE what = 'create_ai') AS new_by_ai,
  count(*) FILTER (WHERE what = 'create_blank') AS new_by_hand,
  coalesce(sum(times) FILTER (WHERE what = 'edit_ai'), 0) AS changes_by_ai,
  coalesce(sum(times) FILTER (WHERE what = 'edit_hand'), 0) AS changes_by_hand
FROM uses GROUP BY day ORDER BY day DESC LIMIT 30;

\echo 'AI apps that connected in the last 30 days'
SELECT by AS app, sum(times) AS connections, count(*) AS days
FROM uses WHERE what = 'connect' AND day > to_char(now() AT TIME ZONE 'Asia/Seoul' - interval '30 days', 'YYYY-MM-DD')
GROUP BY by ORDER BY connections DESC LIMIT 20;
