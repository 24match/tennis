, plays AS (
  SELECT family_id,play_date AS day,court_type AS type,greatest(0,duration_min) AS minutes,(cost=0)::int AS free
  FROM courts WHERE status IN ('','done') AND play_date <= $4::date
  UNION ALL
  SELECT family_id,lesson_date,CASE WHEN kind='发球机练习' THEN 'machine' ELSE 'other' END,greatest(0,duration_min),0
  FROM l WHERE lesson_date <= $4::date AND NOT EXISTS (
    SELECT 1 FROM courts WHERE id=l.booking_id AND status IN ('','done') AND play_date <= $4::date
  )
), payments AS (
  SELECT left(payment->>'at',10) AS day, (payment->>'amount')::numeric AS amount
  FROM h CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(recharges)='array' THEN recharges ELSE jsonb_build_array(jsonb_build_object('at','','amount',total_cost)) END
  ) payment WHERE $3 OR user_id=$1
), expenses AS (
  SELECT play_date::text AS date,'booking' AS kind,cost FROM b WHERE status<>'cancelled' AND (NOT $3 OR synced_from='')
  UNION ALL SELECT buy_date::text,'equipment',cost FROM r
  UNION ALL SELECT day,'hours',amount FROM payments WHERE day<>''
), totals AS (
  SELECT own,
   (SELECT count(*) FROM lessons WHERE CASE WHEN own THEN user_id=$1 ELSE ($3 AND $2='') OR family_id=$2 END) AS lessons,
   (SELECT coalesce(sum(duration_min),0) FROM lessons WHERE CASE WHEN own THEN user_id=$1 ELSE ($3 AND $2='') OR family_id=$2 END) AS minutes,
   (SELECT count(*) FROM bookings WHERE status<>'cancelled' AND CASE WHEN own THEN user_id=$1 ELSE (($3 AND $2='') OR family_id=$2) AND synced_from='' END) AS bookings,
   (SELECT coalesce(sum(cost),0) FROM bookings WHERE status<>'cancelled' AND CASE WHEN own THEN user_id=$1 ELSE (($3 AND $2='') OR family_id=$2) AND synced_from='' END) AS "bookingCost",
   (SELECT count(*) FROM rackets WHERE CASE WHEN own THEN user_id=$1 ELSE ($3 AND $2='') OR family_id=$2 END) AS rackets,
   (SELECT coalesce(sum(cost),0) FROM rackets WHERE CASE WHEN own THEN user_id=$1 ELSE ($3 AND $2='') OR family_id=$2 END) AS "racketCost",
   (SELECT coalesce(sum(total_cost),0) FROM coach_hours WHERE CASE WHEN own THEN user_id=$1 AND (($3 AND $2='') OR family_id=$2) ELSE ($3 AND $2='') OR family_id=$2 END) AS "hoursCost"
  FROM (VALUES(true),(false)) AS scopes(own)
), summary AS (
  SELECT own, to_jsonb(totals) - 'own' || jsonb_build_object('spend',"bookingCost"+"racketCost"+"hoursCost") AS value FROM totals
), families_list AS (
 SELECT id,name,(SELECT count(*) FROM users u WHERE u.family_id=f.id) AS members FROM families f WHERE $3 ORDER BY created_at
), family_play AS (
 SELECT family_id,count(*) AS games,sum(minutes) AS minutes,max(day) AS last_play
 FROM plays WHERE $3 GROUP BY family_id
), family_spend AS (
 -- 累计包含没有充值日期的旧账户，同行副本不重复计费。
 SELECT family_id,round(sum(amount)*100) AS cents FROM (
   SELECT family_id,cost AS amount FROM b WHERE status<>'cancelled' AND synced_from=''
   UNION ALL SELECT family_id,cost FROM r
   UNION ALL SELECT family_id,total_cost FROM h
 ) costs WHERE $3 GROUP BY family_id
), family_stats AS (
 SELECT f.id,f.name,f.members,coalesce(p.games,0) AS games,coalesce(p.minutes,0) AS minutes,
   p.last_play AS "lastPlay",coalesce(s.cents,0) AS cents
 FROM families_list f LEFT JOIN family_play p ON p.family_id=f.id LEFT JOIN family_spend s ON s.family_id=f.id
 WHERE $3 AND ($2='' OR f.id=$2)
), account_usage AS (
 -- 单家庭总览按账户分别扣减，与分页学时账户的 fillUsage 一致。
 SELECT c.id,c.total_hours,coalesce(sum(x.duration_min),0) AS minutes
 FROM h c LEFT JOIN l x ON x.count_hours AND x.user_id<>'' AND x.kind NOT IN ('体验课','自主练习')
   AND ((x.hours_account_id=c.id AND x.family_id=c.family_id)
     OR (x.hours_account_id='' AND x.user_id=c.user_id AND trim(x.coach)=trim(c.coach)))
 WHERE $3 AND $2<>'' GROUP BY c.id,c.total_hours
), ratings AS (
 SELECT coalesce(nullif(ls.skill_id,''),s.id) AS id,max(ls.level) AS max,count(*) AS count
 FROM lesson_skills ls JOIN l ON l.id=ls.lesson_id LEFT JOIN skills s ON ls.skill_id='' AND s.name=ls.skill_name
 GROUP BY 1
)
SELECT json_build_object(
 'familyStats',ARRAY(SELECT fs FROM family_stats fs ORDER BY fs."lastPlay" DESC NULLS LAST,fs.name,fs.id),
 'remainingHours',(SELECT coalesce(sum(greatest(0,total_hours-minutes/60.0)),0) FROM account_usage),
 'families',ARRAY(SELECT f FROM families_list f),
 'summary',json_build_object('scope',CASE WHEN NOT $3 THEN 'own' WHEN $2='' THEN 'all' ELSE 'family' END,
   'scopeLabel',CASE WHEN NOT $3 THEN '我 + 家庭合计' WHEN $2='' THEN '全部家庭' ELSE (SELECT name FROM families_list WHERE id=$2) END,
   'familyId',$2,'familyName',CASE WHEN NOT $3 THEN $5::text WHEN $2='' THEN '全部家庭' ELSE (SELECT name FROM families_list WHERE id=$2) END,
   'members',coalesce((SELECT members FROM families_list WHERE id=$2),0),
   'mine',(SELECT value FROM summary WHERE own),'familyTotals',(SELECT value FROM summary WHERE NOT own)),
 'days',ARRAY(SELECT x FROM (SELECT day AS date,type,count(*) AS count,sum(minutes) AS minutes,sum(free) AS free FROM plays GROUP BY day,type ORDER BY day) x),
 'entries',ARRAY(SELECT x FROM (SELECT date,kind,round(sum(cost)*100) AS cents FROM expenses GROUP BY date,kind) x),
 'undated',(SELECT coalesce(round(sum(amount)*100),0) FROM payments WHERE coalesce(day,'')=''),
 'bookingCount',(SELECT count(*) FROM b),
 'courts',ARRAY(SELECT x FROM (SELECT court_type AS type,count(*) AS n,
    count(*) FILTER(WHERE EXISTS(SELECT 1 FROM l WHERE booking_id=c.id)) AS linked,
    coalesce(sum(cost) FILTER(WHERE status<>'cancelled'),0) AS spend FROM courts c GROUP BY court_type) x),
 'categories',ARRAY(SELECT x FROM (SELECT coalesce(nullif(category,''),'网球拍') AS name,sum(cost) AS total FROM r GROUP BY 1 ORDER BY 2 DESC,1) x),
 'venues',ARRAY(SELECT x FROM (SELECT * FROM (
    SELECT DISTINCT ON (trim(name)) trim(name) AS name,court_type AS type,surface,play_date AS date,time_slot AS "timeSlot"
    FROM b WHERE trim(name)<>'' ORDER BY trim(name),play_date DESC,time_slot DESC,created_at DESC,id DESC
 ) v ORDER BY date DESC,"timeSlot" DESC LIMIT 20) x),
 'coaches',ARRAY(SELECT DISTINCT trim(coach) FROM l WHERE trim(coach) NOT IN ('','自主')),
 'accounts',ARRAY(SELECT x FROM (SELECT id,user_id AS "userId",family_id AS "familyId",coach,owner_name AS "displayName" FROM h ORDER BY coach,id) x),
 'skills',ARRAY(SELECT x FROM (SELECT s.id,s.name,s.category,s.target_level AS target,s.sort_order AS "order",
   coalesce(ratings.max,0) AS max,coalesce(ratings.count,0) AS count FROM skills s LEFT JOIN ratings ON ratings.id=s.id ORDER BY s.sort_order,s.name,s.id) x),
 'recent',ARRAY(SELECT x FROM (SELECT id,lesson_date AS date,kind,coach,start_time AS time,
   ARRAY(SELECT json_build_object('name',skill_name,'level',level) FROM lesson_skills WHERE lesson_id=l.id ORDER BY row_order) AS skills
   FROM l ORDER BY lesson_date DESC,start_time DESC,created_at DESC,id DESC LIMIT 5) x)
)
