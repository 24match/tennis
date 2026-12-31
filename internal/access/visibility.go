package access

// 先限定明细可见范围，再匹配搜索条件和关联记录。超级管理员的空家庭表示全部。
const VisibleSQL = `WITH
 l AS NOT MATERIALIZED (SELECT * FROM lessons WHERE ($3 AND ($2='' OR family_id=$2)) OR (NOT $3 AND user_id=$1)),
 b AS NOT MATERIALIZED (SELECT * FROM bookings WHERE ($3 AND ($2='' OR family_id=$2)) OR (NOT $3 AND user_id=$1)),
 courts AS NOT MATERIALIZED (SELECT * FROM b x WHERE synced_from='' OR NOT EXISTS(SELECT 1 FROM b y WHERE y.id=x.synced_from)),
 r AS NOT MATERIALIZED (SELECT * FROM rackets WHERE ($3 AND ($2='' OR family_id=$2)) OR (NOT $3 AND user_id=$1)),
 h AS NOT MATERIALIZED (
 SELECT c.*, coalesce(nullif(u.display_name,''),u.username,f.name,'') AS owner_name
 FROM coach_hours c LEFT JOIN users u ON u.id=c.user_id LEFT JOIN families f ON f.id=c.family_id
 WHERE ($3 AND ($2='' OR c.family_id=$2))
 OR (NOT $3 AND (c.user_id=$1 OR ($2<>'' AND c.family_id=$2 AND (u.family_id=$2 OR u.role='super'))))
 ) `

func ScopeArgs(sc Scope) []any { return []any{sc.Me.ID, sc.Family, sc.Me.Role == "super"} }
