# Read-only Permission Schema Discovery and API Mapping Template

**Scope:** Local database metadata/data snapshot and active backend/frontend source. This does not certify production schema or production grants.
**Changes:** Report only. No application source, database schema, or database records were modified.
**Route source:** [API-INVENTORY-AND-PERMISSION-MAPPING.md](./API-INVENTORY-AND-PERMISSION-MAPPING.md).

## Findings

- The connected local schema has **133 base tables, 1820 columns, 150 table constraints, 165 index entries, and 0 declared foreign-key references**. Full inventories are below.
- The snapshot lists 5 roles. Observed grants are database data, not an approved policy.
- Permission data has distinct formats: category action flags, menu action flags, staff menu-ID arrays, and school menu-ID lists. They must not be treated as interchangeable.
- No `can_export` field was found in the inspected permission tables or UI controls. Export authorization is undefined and requires explicit approval.
- The template contains 488 API routes × 5 observed roles = **2440 rows**. Every permission action remains `TBD`; no grants are inferred. Module is marked unmapped; the path-family hint is navigation only, not an authorization mapping.

## 1. Permission schema and observed current data

### Roles in the local database snapshot

`role_master.id` is the numeric row ID; `role_master.role_id` is the application permission key. Rows below are observed data, not role recommendations.

| DB row ID | role_id | Role name | school_id | Status | role_permissions rows | menu_permissions rows | Distinct menu IDs |
|---:|---|---|---|---|---:|---:|---:|
| 1 | ROL0001 | admin | 1 | Active | 17 | 66 | 66 |
| 2 | ROL0002 | teacher | 1 | Active | 15 | 87 | 87 |
| 7 | ROL0003 | principle | 1 | Active | 4 | 0 | 0 |
| 8 | ROL0004 | manager | 1 | Active | 2 | 0 | 0 |
| 9 | ROL0005 | voice principle | 1 | Active | 0 | 0 | 0 |

Observed names and identifiers: `admin` (DB id 1 / ROL0001), `teacher` (id 2 / ROL0002), `principle` (id 7 / ROL0003), `manager` (id 8 / ROL0004), and `voice principle` (id 9 / ROL0005), all in local school_id 1. Names do not imply permissions.

### `role_permissions`

Fields: `role_id`, `category`, `can_view`, `can_create`, `can_edit`, `can_delete`, `status`, plus ID/audit fields. The action fields are `VARCHAR(255)`-style strings; observed flags are `"1"` and `"0"`. This snapshot contains 38 rows. No export action exists in this table. The table has no unique constraint on `(role_id, category)`.

| role_id | category (stored key) | can_view | can_create | can_edit | can_delete | status |
|---|---|---:|---:|---:|---:|---|
| ROL0001 | academic | 1 | 1 | 1 | 1 | Active |
| ROL0001 | admin | 1 | 1 | 1 | 1 | Active |
| ROL0001 | CAT005 | 1 | 0 | 0 | 0 | Active |
| ROL0001 | class | 1 | 1 | 1 | 1 | Active |
| ROL0001 | communication | 1 | 1 | 1 | 1 | Active |
| ROL0001 | exam | 1 | 1 | 1 | 1 | Active |
| ROL0001 | facilities | 1 | 1 | 1 | 1 | Active |
| ROL0001 | fees | 1 | 1 | 1 | 1 | Active |
| ROL0001 | finance | 1 | 1 | 1 | 1 | Active |
| ROL0001 | main | 1 | 1 | 1 | 1 | Active |
| ROL0001 | other | 1 | 1 | 1 | 1 | Active |
| ROL0001 | parents | 1 | 1 | 1 | 1 | Active |
| ROL0001 | reports | 1 | 1 | 1 | 1 | Active |
| ROL0001 | security | 1 | 1 | 1 | 1 | Active |
| ROL0001 | staff | 1 | 1 | 1 | 1 | Active |
| ROL0001 | students | 1 | 1 | 1 | 1 | Active |
| ROL0001 | timetable | 1 | 1 | 1 | 1 | Active |
| ROL0002 | academic | 1 | 1 | 1 | 0 | Active |
| ROL0002 | admin | 0 | 0 | 0 | 0 | Active |
| ROL0002 | CAT005 | 1 | 1 | 1 | 1 | Active |
| ROL0002 | class | 1 | 0 | 0 | 0 | Active |
| ROL0002 | communication | 1 | 1 | 1 | 0 | Active |
| ROL0002 | exam | 1 | 1 | 1 | 0 | Active |
| ROL0002 | facilities | 0 | 0 | 0 | 0 | Active |
| ROL0002 | fees | 0 | 0 | 0 | 0 | Active |
| ROL0002 | finance | 0 | 0 | 0 | 0 | Active |
| ROL0002 | main | 1 | 0 | 0 | 0 | Active |
| ROL0002 | reports | 1 | 0 | 0 | 0 | Active |
| ROL0002 | security | 0 | 0 | 0 | 0 | Active |
| ROL0002 | staff | 0 | 0 | 0 | 0 | Active |
| ROL0002 | students | 1 | 0 | 0 | 0 | Active |
| ROL0002 | timetable | 1 | 0 | 0 | 0 | Active |
| ROL0003 | fees | 1 | 1 | 1 | 0 | Active |
| ROL0003 | finance | 1 | 1 | 1 | 0 | Active |
| ROL0003 | main | 1 | 0 | 0 | 0 | Active |
| ROL0003 | reports | 1 | 0 | 0 | 0 | Active |
| ROL0004 | main | 1 | 0 | 0 | 0 | Active |
| ROL0004 | students | 1 | 0 | 0 | 0 | Active |

### `menu_items` and `menu_permissions`

`menu_items` contains menu IDs, labels, category strings, parent IDs, sequence, and status. `menu_permissions` stores role_id/menu_id plus `TINYINT(1)` `can_view`, `can_create`, `can_edit`, `can_delete` (default 0), status, and audit fields.
Snapshot consistency note: 153 permission rows reference 103 distinct menu IDs; 27 menu_id values are duplicated in menu_items and 26 permission rows have no matching menu_items.menu_id. No foreign keys were declared.

#### Menu category inventory

| category | menu_item rows | distinct menu IDs |
|---|---:|---:|
| academic | 10 | 10 |
| admin | 14 | 11 |
| class | 1 | 1 |
| communication | 1 | 1 |
| exam | 14 | 9 |
| facilities | 1 | 1 |
| fees | 12 | 12 |
| finance | 1 | 1 |
| main | 1 | 1 |
| reports | 1 | 1 |
| security | 1 | 1 |
| staff | 16 | 10 |
| students | 39 | 21 |
| timetable | 1 | 1 |

#### Stored menu permission rows (raw IDs; no label is inferred across duplicate/missing joins)

| role_id | menu_id | can_view | can_create | can_edit | can_delete | status |
|---|---|---:|---:|---:|---:|---|
| ROL0001 | CAT001 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | CAT002 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | CAT003 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | CAT004 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | CAT005 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | CAT006 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | CAT007 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | CAT008 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | CAT009 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | CAT010 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | CAT011 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | CAT012 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | CAT013 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | CAT014 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU001 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU002 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU003 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU004 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU005 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU006 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU007 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU008 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU009 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU010 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU011 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU012 | 0 | 0 | 1 | 0 | Active |
| ROL0001 | MENU013 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU014 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU015 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU016 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU017 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU018 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU019 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU020 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU021 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU022 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU023 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU024 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU025 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU026 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU027 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU028 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU029 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU030 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU031 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU032 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU033 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU034 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU035 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | MENU036 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | SUB001 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | SUB002 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | SUB003 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | SUB004 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | SUB005 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | SUB006 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | SUB007 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | SUB008 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | SUB009 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | SUB010 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | SUB011 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | SUB012 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | SUB013 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | SUB014 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | SUB015 | 1 | 1 | 1 | 1 | Active |
| ROL0001 | SUB016 | 1 | 1 | 1 | 1 | Active |
| ROL0002 | CAT001 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | CAT002 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | CAT003 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | CAT004 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | CAT005 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | CAT006 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | CAT007 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | CAT008 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | CAT009 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | CAT010 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | CAT011 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | CAT012 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | CAT013 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | CAT014 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU001 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU002 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU003 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU004 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU005 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU006 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU007 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU008 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU009 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU010 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU011 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU015 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU016 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU017 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU020 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU021 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU022 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU023 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU024 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU025 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU030 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU031 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU032 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU033 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU040 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU041 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU042 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU043 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU044 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU046 | 1 | 0 | 0 | 0 | Active |
| ROL0002 | MENU047 | 1 | 0 | 0 | 0 | Active |
| ROL0002 | MENU048 | 1 | 0 | 0 | 0 | Active |
| ROL0002 | MENU049 | 1 | 0 | 0 | 0 | Active |
| ROL0002 | MENU050 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU051 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU052 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | MENU053 | 1 | 0 | 0 | 0 | Active |
| ROL0002 | MENU060 | 1 | 1 | 1 | 0 | Active |
| ROL0002 | MENU061 | 1 | 0 | 0 | 0 | Active |
| ROL0002 | MENU090 | 1 | 0 | 0 | 0 | Active |
| ROL0002 | MENU091 | 1 | 0 | 0 | 0 | Active |
| ROL0002 | MENU092 | 1 | 0 | 0 | 0 | Active |
| ROL0002 | SUB001 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB002 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB003 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB004 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB005 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB006 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB007 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB008 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB009 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB010 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB011 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB012 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB018 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB019 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB101 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB102 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB103 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB104 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB201 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB202 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB203 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB301 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB302 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB303 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB304 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB305 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB401 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB402 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB403 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB501 | 0 | 0 | 0 | 0 | Active |
| ROL0002 | SUB502 | 0 | 0 | 0 | 0 | Active |

#### Menu item catalog snapshot

| menu_id | label | category | parent_id | sequence | status |
|---|---|---|---|---:|---|
| MENU030 | School Profile | academic | CAT005 | 1 | Active |
| SUB301 | School Type | academic | MENU030 | 1 | Active |
| MENU031 | Homework | academic | CAT005 | 2 | Active |
| SUB302 | Boards | academic | MENU030 | 2 | Active |
| MENU032 | Study Document | academic | CAT005 | 3 | Active |
| SUB303 | Mediums | academic | MENU030 | 3 | Active |
| MENU033 | Lesson Plan | academic | CAT005 | 4 | Active |
| SUB304 | State | academic | MENU030 | 4 | Active |
| CAT005 | Academic | academic |  | 5 | Active |
| SUB305 | District | academic | MENU030 | 5 | Active |
| MENU015 | Admin Users | admin | CAT014 | 1 | Active |
| MENU050 | Admin Users | admin | CAT014 | 1 | Active |
| MENU050 | Admin Users | admin | CAT014 | 1 | Active |
| SUB018 | Category Permissions | admin | MENU017 | 1 | Active |
| SUB501 | Role Permissions | admin | MENU052 | 1 | Active |
| CAT014 | Admin | admin |  | 14 | Active |
| MENU016 | Master Role | admin | CAT014 | 2 | Active |
| MENU051 | Master Role | admin | CAT014 | 2 | Active |
| MENU051 | Master Role | admin | CAT014 | 2 | Active |
| SUB019 | Menu Permissions | admin | MENU017 | 2 | Active |
| SUB502 | Menu Permissions | admin | MENU052 | 2 | Active |
| MENU017 | Permission Manager | admin | CAT014 | 3 | Active |
| MENU052 | Permission Manager | admin | CAT014 | 3 | Active |
| MENU052 | Permission Manager | admin | CAT014 | 3 | Active |
| CAT006 | Class | class |  | 6 | Active |
| CAT009 | Communication | communication |  | 9 | Active |
| MENU040 | Exam Management | exam | CAT008 | 1 | Active |
| MENU040 | Exam Management | exam | CAT008 | 1 | Active |
| SUB401 | Manage Exam | exam | MENU040 | 1 | Active |
| MENU041 | Exam Schedule | exam | CAT008 | 2 | Active |
| MENU041 | Exam Schedule | exam | CAT008 | 2 | Active |
| SUB402 | Exam Grading Setup | exam | MENU040 | 2 | Active |
| MENU042 | Online Exam | exam | CAT008 | 3 | Active |
| MENU042 | Online Exam | exam | CAT008 | 3 | Active |
| SUB403 | Exam Hall Ticket | exam | MENU040 | 3 | Active |
| MENU043 | Exam Results | exam | CAT008 | 4 | Active |
| MENU043 | Exam Results | exam | CAT008 | 4 | Active |
| MENU044 | Report Card | exam | CAT008 | 5 | Active |
| MENU044 | Report Card | exam | CAT008 | 5 | Active |
| CAT008 | Exam | exam |  | 8 | Active |
| CAT010 | Facilities | facilities |  | 10 | Active |
| MENU008 | Student Fees | fees | CAT003 | 1 | Active |
| SUB010 | Class Fee Type | fees | MENU009 | 1 | Active |
| SUB101 | Class Fee Type | fees | MENU009 | 1 | Active |
| MENU009 | Fee Structure | fees | CAT003 | 2 | Active |
| SUB011 | Transport Fee Type | fees | MENU009 | 2 | Active |
| SUB102 | Transport Fee Type | fees | MENU009 | 2 | Active |
| CAT003 | Fees | fees |  | 3 | Active |
| MENU010 | Fee Collection | fees | CAT003 | 3 | Active |
| SUB012 | Bulk Discount | fees | MENU009 | 3 | Active |
| SUB103 | Bulk Discount | fees | MENU009 | 3 | Active |
| MENU011 | Payment History | fees | CAT003 | 4 | Active |
| SUB104 | Late Fee Fine Rule | fees | MENU009 | 4 | Active |
| CAT011 | Finance | finance |  | 11 | Active |
| CAT001 | Dashboard | main |  | 1 | Active |
| CAT012 | Reports | reports |  | 12 | Active |
| CAT013 | Security | security |  | 13 | Active |
| MENU020 | Staff Registration | staff | CAT004 | 1 | Active |
| MENU020 | Staff Registration | staff | CAT004 | 1 | Active |
| SUB201 | Staff Departments | staff | MENU025 | 1 | Active |
| MENU021 | Staff Attendance | staff | CAT004 | 2 | Active |
| MENU021 | Staff Attendance | staff | CAT004 | 2 | Active |
| SUB202 | Staff Designation | staff | MENU025 | 2 | Active |
| MENU022 | Staff Leave | staff | CAT004 | 3 | Active |
| MENU022 | Staff Leave | staff | CAT004 | 3 | Active |
| SUB203 | Staff Document Type | staff | MENU025 | 3 | Active |
| CAT004 | Staff | staff |  | 4 | Active |
| MENU023 | Staff Holiday | staff | CAT004 | 4 | Active |
| MENU023 | Staff Holiday | staff | CAT004 | 4 | Active |
| MENU024 | Salary Management | staff | CAT004 | 5 | Active |
| MENU024 | Salary Management | staff | CAT004 | 5 | Active |
| MENU025 | Staff Master Data | staff | CAT004 | 6 | Active |
| MENU025 | Staff Master Data | staff | CAT004 | 6 | Active |
| MENU001 | Student Registration | students | CAT002 | 1 | Active |
| SUB001 | Master Gender | students | MENU007 | 1 | Active |
| SUB001 | Master Gender | students | MENU007 | 1 | Active |
| SUB001 | Master Gender | students | MENU007 | 1 | Active |
| SUB010 | Master Passing Years | students | MENU007 | 10 | Active |
| SUB011 | Master Grades | students | MENU007 | 11 | Active |
| SUB012 | Master Transport Types | students | MENU007 | 12 | Active |
| SUB018 | Master Document Types | students | MENU007 | 18 | Active |
| CAT002 | Students | students |  | 2 | Active |
| MENU002 | Student Attendance | students | CAT002 | 2 | Active |
| SUB002 | Master Categories | students | MENU007 | 2 | Active |
| SUB002 | Master Categories | students | MENU007 | 2 | Active |
| SUB002 | Master Categories | students | MENU007 | 2 | Active |
| MENU003 | Student Results | students | CAT002 | 3 | Active |
| SUB003 | Class Master | students | MENU007 | 3 | Active |
| SUB003 | Class Master | students | MENU007 | 3 | Active |
| SUB003 | Class Master | students | MENU007 | 3 | Active |
| MENU004 | Student Leave | students | CAT002 | 4 | Active |
| SUB004 | Master Religions | students | MENU007 | 4 | Active |
| SUB004 | Master Religions | students | MENU007 | 4 | Active |
| SUB004 | Master Religions | students | MENU007 | 4 | Active |
| MENU005 | Online Admission | students | CAT002 | 5 | Active |
| SUB005 | Master Blood Group | students | MENU007 | 5 | Active |
| SUB005 | Master Blood Group | students | MENU007 | 5 | Active |
| SUB005 | Master Blood Group | students | MENU007 | 5 | Active |
| MENU006 | Scholarship | students | CAT002 | 6 | Active |
| SUB006 | Master Hostels | students | MENU007 | 6 | Active |
| SUB006 | Master Hostels | students | MENU007 | 6 | Active |
| SUB006 | Master Hostels | students | MENU007 | 6 | Active |
| MENU007 | Master Data | students | CAT002 | 7 | Active |
| SUB007 | Master Courses | students | MENU007 | 7 | Active |
| SUB007 | Master Courses | students | MENU007 | 7 | Active |
| SUB007 | Master Courses | students | MENU007 | 7 | Active |
| SUB008 | Master Fee Plans | students | MENU007 | 8 | Active |
| SUB008 | Master Fee Plans | students | MENU007 | 8 | Active |
| SUB008 | Master Fee Plans | students | MENU007 | 8 | Active |
| SUB009 | Master Sections | students | MENU007 | 9 | Active |
| SUB009 | Master Sections | students | MENU007 | 9 | Active |
| SUB009 | Master Sections | students | MENU007 | 9 | Active |
| CAT007 | TimeTable | timetable |  | 7 | Active |

### Staff and school permission formats

`staff.access_permission` is `TEXT`. The inspected backend PUT handler serializes selected permission IDs with `JSON.stringify`; the frontend accepts JSON arrays and legacy comma-separated text. In this local snapshot, staff rows: 7; NULL access_permission: 7; nonempty: 0. This describes storage only, not effective backend enforcement.
`school_registration.permissions` is exposed as a list by GET `/erp/schools/:school_id/permissions`; the inspected backend PUT handler stores the list as comma-separated text. The frontend consumes it as an array of allowed menu IDs. It is not the role/action permission model.

## 2. Permission UI format and API calls

- `UsePermission.jsx` fetches role/category permissions as a `category -> { can_view, can_create, can_edit, can_delete }` object and separately fetches menu items. Checks compare action values to boolean `true`. It contains a frontend-only `role_name === "admin"` bypass; this is not approved backend policy.
- `PermissionManager.jsx` expects a hierarchical object with `categories` and `menuTree`; submits `{ role_id, permissions: categoryPermissions }` and `{ role_id, permissions: menuIdToFlags }`. UI exposes View/Create/Edit/Delete, not Export.
- `StaffPermissionEditor.jsx` reads/writes an array of menu IDs in `staff.access_permission`; it reads school permissions as an array of allowed IDs.
- Both the primary frontend and nested duplicate contain these same permission-management call patterns.

### Backend endpoint presence

| API | Active backend status | Evidence/source line |
|---|---|---|
| GET `/erp/role-permissions/:role_id` | No matching route declaration found | `UsePermission.jsx` expects it |
| GET `/erp/menu-items` | No matching route declaration found | `UsePermission.jsx` expects it |
| GET `/erp/role-permissions-hierarchical/:role_id` | No matching route declaration found | `PermissionManager.jsx` expects it |
| POST `/erp/role-permissions/bulk-update` | No matching route declaration found | `PermissionManager.jsx` expects it |
| POST `/erp/menu-permissions/bulk-update` | No matching route declaration found | `PermissionManager.jsx` expects it |
| GET/POST/PUT/DELETE `/erp/roles...` | Role CRUD routes exist | `index.js` lines 7675-7787 |
| GET/PUT `/erp/schools/:school_id/permissions` | Routes exist | `index.js` lines 28784, 28882 |
| PUT `/erp/staff/:id/permissions` | Route exists | `index.js` line 28948 |

No matching role/menu permission backend endpoints appear in the 488-route active entry inventory. This is an observed integration gap, not an implementation request in this read-only phase.

## 3. Complete API permission mapping template

Every route appears once per observed role. `Module` is intentionally unmapped; the displayed path family is not treated as a menu category. The owner must approve module mappings, permission keys, and every action before backend RBAC is designed. Do not copy current database values into this template as policy without approval.

| Role ID | Role name | Module | Permission key | View | Create | Edit | Delete | Export | Related API endpoints |
|---|---|---|---|---|---|---|---|---|---|
| 1 / ROL0001 | admin | Unmapped (path family: `logout`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/logout (index.js:L498) |
| 2 / ROL0002 | teacher | Unmapped (path family: `logout`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/logout (index.js:L498) |
| 7 / ROL0003 | principle | Unmapped (path family: `logout`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/logout (index.js:L498) |
| 8 / ROL0004 | manager | Unmapped (path family: `logout`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/logout (index.js:L498) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `logout`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/logout (index.js:L498) |
| 1 / ROL0001 | admin | Unmapped (path family: `transport-route-migrate`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-route-migrate (index.js:L901) |
| 2 / ROL0002 | teacher | Unmapped (path family: `transport-route-migrate`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-route-migrate (index.js:L901) |
| 7 / ROL0003 | principle | Unmapped (path family: `transport-route-migrate`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-route-migrate (index.js:L901) |
| 8 / ROL0004 | manager | Unmapped (path family: `transport-route-migrate`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-route-migrate (index.js:L901) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `transport-route-migrate`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-route-migrate (index.js:L901) |
| 1 / ROL0001 | admin | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/gallery (index.js:L988) |
| 2 / ROL0002 | teacher | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/gallery (index.js:L988) |
| 7 / ROL0003 | principle | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/gallery (index.js:L988) |
| 8 / ROL0004 | manager | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/gallery (index.js:L988) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/gallery (index.js:L988) |
| 1 / ROL0001 | admin | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/gallery/:gallery_id (index.js:L1004) |
| 2 / ROL0002 | teacher | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/gallery/:gallery_id (index.js:L1004) |
| 7 / ROL0003 | principle | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/gallery/:gallery_id (index.js:L1004) |
| 8 / ROL0004 | manager | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/gallery/:gallery_id (index.js:L1004) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/gallery/:gallery_id (index.js:L1004) |
| 1 / ROL0001 | admin | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/gallery (index.js:L1026) |
| 2 / ROL0002 | teacher | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/gallery (index.js:L1026) |
| 7 / ROL0003 | principle | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/gallery (index.js:L1026) |
| 8 / ROL0004 | manager | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/gallery (index.js:L1026) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/gallery (index.js:L1026) |
| 1 / ROL0001 | admin | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/gallery/:gallery_id (index.js:L1070) |
| 2 / ROL0002 | teacher | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/gallery/:gallery_id (index.js:L1070) |
| 7 / ROL0003 | principle | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/gallery/:gallery_id (index.js:L1070) |
| 8 / ROL0004 | manager | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/gallery/:gallery_id (index.js:L1070) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/gallery/:gallery_id (index.js:L1070) |
| 1 / ROL0001 | admin | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/gallery/:gallery_id (index.js:L1107) |
| 2 / ROL0002 | teacher | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/gallery/:gallery_id (index.js:L1107) |
| 7 / ROL0003 | principle | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/gallery/:gallery_id (index.js:L1107) |
| 8 / ROL0004 | manager | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/gallery/:gallery_id (index.js:L1107) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/gallery/:gallery_id (index.js:L1107) |
| 1 / ROL0001 | admin | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/gallery/stats (index.js:L1129) |
| 2 / ROL0002 | teacher | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/gallery/stats (index.js:L1129) |
| 7 / ROL0003 | principle | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/gallery/stats (index.js:L1129) |
| 8 / ROL0004 | manager | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/gallery/stats (index.js:L1129) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/gallery/stats (index.js:L1129) |
| 1 / ROL0001 | admin | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/gallery/featured (index.js:L1146) |
| 2 / ROL0002 | teacher | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/gallery/featured (index.js:L1146) |
| 7 / ROL0003 | principle | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/gallery/featured (index.js:L1146) |
| 8 / ROL0004 | manager | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/gallery/featured (index.js:L1146) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/gallery/featured (index.js:L1146) |
| 1 / ROL0001 | admin | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/gallery/recent (index.js:L1159) |
| 2 / ROL0002 | teacher | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/gallery/recent (index.js:L1159) |
| 7 / ROL0003 | principle | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/gallery/recent (index.js:L1159) |
| 8 / ROL0004 | manager | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/gallery/recent (index.js:L1159) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `gallery`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/gallery/recent (index.js:L1159) |
| 1 / ROL0001 | admin | Unmapped (path family: `generate-ids`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/generate-ids (index.js:L1180) |
| 2 / ROL0002 | teacher | Unmapped (path family: `generate-ids`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/generate-ids (index.js:L1180) |
| 7 / ROL0003 | principle | Unmapped (path family: `generate-ids`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/generate-ids (index.js:L1180) |
| 8 / ROL0004 | manager | Unmapped (path family: `generate-ids`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/generate-ids (index.js:L1180) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `generate-ids`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/generate-ids (index.js:L1180) |
| 1 / ROL0001 | admin | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/districts/by-state/:stateId (index.js:L1271) |
| 2 / ROL0002 | teacher | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/districts/by-state/:stateId (index.js:L1271) |
| 7 / ROL0003 | principle | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/districts/by-state/:stateId (index.js:L1271) |
| 8 / ROL0004 | manager | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/districts/by-state/:stateId (index.js:L1271) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/districts/by-state/:stateId (index.js:L1271) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff (index.js:L1285) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff (index.js:L1285) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff (index.js:L1285) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff (index.js:L1285) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff (index.js:L1285) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff/:id (index.js:L1386) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff/:id (index.js:L1386) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff/:id (index.js:L1386) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff/:id (index.js:L1386) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff/:id (index.js:L1386) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff (index.js:L1695) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff (index.js:L1695) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff (index.js:L1695) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff (index.js:L1695) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff (index.js:L1695) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff/:id (index.js:L2010) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff/:id (index.js:L2010) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff/:id (index.js:L2010) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff/:id (index.js:L2010) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff/:id (index.js:L2010) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff/:id (index.js:L2549) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff/:id (index.js:L2549) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff/:id (index.js:L2549) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff/:id (index.js:L2549) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff/:id (index.js:L2549) |
| 1 / ROL0001 | admin | Unmapped (path family: `degrees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/degrees (index.js:L2683) |
| 2 / ROL0002 | teacher | Unmapped (path family: `degrees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/degrees (index.js:L2683) |
| 7 / ROL0003 | principle | Unmapped (path family: `degrees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/degrees (index.js:L2683) |
| 8 / ROL0004 | manager | Unmapped (path family: `degrees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/degrees (index.js:L2683) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `degrees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/degrees (index.js:L2683) |
| 1 / ROL0001 | admin | Unmapped (path family: `degrees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/degrees/:id (index.js:L2705) |
| 2 / ROL0002 | teacher | Unmapped (path family: `degrees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/degrees/:id (index.js:L2705) |
| 7 / ROL0003 | principle | Unmapped (path family: `degrees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/degrees/:id (index.js:L2705) |
| 8 / ROL0004 | manager | Unmapped (path family: `degrees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/degrees/:id (index.js:L2705) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `degrees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/degrees/:id (index.js:L2705) |
| 1 / ROL0001 | admin | Unmapped (path family: `degrees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/degrees (index.js:L2739) |
| 2 / ROL0002 | teacher | Unmapped (path family: `degrees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/degrees (index.js:L2739) |
| 7 / ROL0003 | principle | Unmapped (path family: `degrees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/degrees (index.js:L2739) |
| 8 / ROL0004 | manager | Unmapped (path family: `degrees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/degrees (index.js:L2739) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `degrees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/degrees (index.js:L2739) |
| 1 / ROL0001 | admin | Unmapped (path family: `degrees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/degrees/:id (index.js:L2827) |
| 2 / ROL0002 | teacher | Unmapped (path family: `degrees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/degrees/:id (index.js:L2827) |
| 7 / ROL0003 | principle | Unmapped (path family: `degrees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/degrees/:id (index.js:L2827) |
| 8 / ROL0004 | manager | Unmapped (path family: `degrees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/degrees/:id (index.js:L2827) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `degrees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/degrees/:id (index.js:L2827) |
| 1 / ROL0001 | admin | Unmapped (path family: `degrees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/degrees/:id (index.js:L2895) |
| 2 / ROL0002 | teacher | Unmapped (path family: `degrees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/degrees/:id (index.js:L2895) |
| 7 / ROL0003 | principle | Unmapped (path family: `degrees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/degrees/:id (index.js:L2895) |
| 8 / ROL0004 | manager | Unmapped (path family: `degrees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/degrees/:id (index.js:L2895) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `degrees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/degrees/:id (index.js:L2895) |
| 1 / ROL0001 | admin | Unmapped (path family: `degrees-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/degrees-summary (index.js:L2951) |
| 2 / ROL0002 | teacher | Unmapped (path family: `degrees-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/degrees-summary (index.js:L2951) |
| 7 / ROL0003 | principle | Unmapped (path family: `degrees-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/degrees-summary (index.js:L2951) |
| 8 / ROL0004 | manager | Unmapped (path family: `degrees-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/degrees-summary (index.js:L2951) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `degrees-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/degrees-summary (index.js:L2951) |
| 1 / ROL0001 | admin | Unmapped (path family: `students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/students (index.js:L2993) |
| 2 / ROL0002 | teacher | Unmapped (path family: `students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/students (index.js:L2993) |
| 7 / ROL0003 | principle | Unmapped (path family: `students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/students (index.js:L2993) |
| 8 / ROL0004 | manager | Unmapped (path family: `students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/students (index.js:L2993) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/students (index.js:L2993) |
| 1 / ROL0001 | admin | Unmapped (path family: `students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/students (index.js:L3208) |
| 2 / ROL0002 | teacher | Unmapped (path family: `students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/students (index.js:L3208) |
| 7 / ROL0003 | principle | Unmapped (path family: `students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/students (index.js:L3208) |
| 8 / ROL0004 | manager | Unmapped (path family: `students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/students (index.js:L3208) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/students (index.js:L3208) |
| 1 / ROL0001 | admin | Unmapped (path family: `students-with-documents`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/students-with-documents (index.js:L3317) |
| 2 / ROL0002 | teacher | Unmapped (path family: `students-with-documents`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/students-with-documents (index.js:L3317) |
| 7 / ROL0003 | principle | Unmapped (path family: `students-with-documents`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/students-with-documents (index.js:L3317) |
| 8 / ROL0004 | manager | Unmapped (path family: `students-with-documents`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/students-with-documents (index.js:L3317) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `students-with-documents`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/students-with-documents (index.js:L3317) |
| 1 / ROL0001 | admin | Unmapped (path family: `document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/document-types (index.js:L3640) |
| 2 / ROL0002 | teacher | Unmapped (path family: `document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/document-types (index.js:L3640) |
| 7 / ROL0003 | principle | Unmapped (path family: `document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/document-types (index.js:L3640) |
| 8 / ROL0004 | manager | Unmapped (path family: `document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/document-types (index.js:L3640) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/document-types (index.js:L3640) |
| 1 / ROL0001 | admin | Unmapped (path family: `document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/document-types/:id (index.js:L3658) |
| 2 / ROL0002 | teacher | Unmapped (path family: `document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/document-types/:id (index.js:L3658) |
| 7 / ROL0003 | principle | Unmapped (path family: `document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/document-types/:id (index.js:L3658) |
| 8 / ROL0004 | manager | Unmapped (path family: `document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/document-types/:id (index.js:L3658) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/document-types/:id (index.js:L3658) |
| 1 / ROL0001 | admin | Unmapped (path family: `document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/document-types (index.js:L3677) |
| 2 / ROL0002 | teacher | Unmapped (path family: `document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/document-types (index.js:L3677) |
| 7 / ROL0003 | principle | Unmapped (path family: `document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/document-types (index.js:L3677) |
| 8 / ROL0004 | manager | Unmapped (path family: `document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/document-types (index.js:L3677) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/document-types (index.js:L3677) |
| 1 / ROL0001 | admin | Unmapped (path family: `document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/document-types/:id (index.js:L3730) |
| 2 / ROL0002 | teacher | Unmapped (path family: `document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/document-types/:id (index.js:L3730) |
| 7 / ROL0003 | principle | Unmapped (path family: `document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/document-types/:id (index.js:L3730) |
| 8 / ROL0004 | manager | Unmapped (path family: `document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/document-types/:id (index.js:L3730) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/document-types/:id (index.js:L3730) |
| 1 / ROL0001 | admin | Unmapped (path family: `document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/document-types/:id (index.js:L3771) |
| 2 / ROL0002 | teacher | Unmapped (path family: `document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/document-types/:id (index.js:L3771) |
| 7 / ROL0003 | principle | Unmapped (path family: `document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/document-types/:id (index.js:L3771) |
| 8 / ROL0004 | manager | Unmapped (path family: `document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/document-types/:id (index.js:L3771) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/document-types/:id (index.js:L3771) |
| 1 / ROL0001 | admin | Unmapped (path family: `student-complete-details`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-complete-details/:student_id (index.js:L3815) |
| 2 / ROL0002 | teacher | Unmapped (path family: `student-complete-details`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-complete-details/:student_id (index.js:L3815) |
| 7 / ROL0003 | principle | Unmapped (path family: `student-complete-details`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-complete-details/:student_id (index.js:L3815) |
| 8 / ROL0004 | manager | Unmapped (path family: `student-complete-details`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-complete-details/:student_id (index.js:L3815) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `student-complete-details`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-complete-details/:student_id (index.js:L3815) |
| 1 / ROL0001 | admin | Unmapped (path family: `students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/students/:student_id (index.js:L3956) |
| 2 / ROL0002 | teacher | Unmapped (path family: `students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/students/:student_id (index.js:L3956) |
| 7 / ROL0003 | principle | Unmapped (path family: `students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/students/:student_id (index.js:L3956) |
| 8 / ROL0004 | manager | Unmapped (path family: `students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/students/:student_id (index.js:L3956) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/students/:student_id (index.js:L3956) |
| 1 / ROL0001 | admin | Unmapped (path family: `districts-by-state`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/districts-by-state/:state_id (index.js:L4367) |
| 2 / ROL0002 | teacher | Unmapped (path family: `districts-by-state`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/districts-by-state/:state_id (index.js:L4367) |
| 7 / ROL0003 | principle | Unmapped (path family: `districts-by-state`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/districts-by-state/:state_id (index.js:L4367) |
| 8 / ROL0004 | manager | Unmapped (path family: `districts-by-state`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/districts-by-state/:state_id (index.js:L4367) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `districts-by-state`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/districts-by-state/:state_id (index.js:L4367) |
| 1 / ROL0001 | admin | Unmapped (path family: `students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/students/:student_id (index.js:L4393) |
| 2 / ROL0002 | teacher | Unmapped (path family: `students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/students/:student_id (index.js:L4393) |
| 7 / ROL0003 | principle | Unmapped (path family: `students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/students/:student_id (index.js:L4393) |
| 8 / ROL0004 | manager | Unmapped (path family: `students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/students/:student_id (index.js:L4393) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/students/:student_id (index.js:L4393) |
| 1 / ROL0001 | admin | Unmapped (path family: `student-documents`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/student-documents/:doc_id (index.js:L4486) |
| 2 / ROL0002 | teacher | Unmapped (path family: `student-documents`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/student-documents/:doc_id (index.js:L4486) |
| 7 / ROL0003 | principle | Unmapped (path family: `student-documents`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/student-documents/:doc_id (index.js:L4486) |
| 8 / ROL0004 | manager | Unmapped (path family: `student-documents`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/student-documents/:doc_id (index.js:L4486) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `student-documents`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/student-documents/:doc_id (index.js:L4486) |
| 1 / ROL0001 | admin | Unmapped (path family: `promotion`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/promotion/students (index.js:L4523) |
| 2 / ROL0002 | teacher | Unmapped (path family: `promotion`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/promotion/students (index.js:L4523) |
| 7 / ROL0003 | principle | Unmapped (path family: `promotion`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/promotion/students (index.js:L4523) |
| 8 / ROL0004 | manager | Unmapped (path family: `promotion`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/promotion/students (index.js:L4523) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `promotion`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/promotion/students (index.js:L4523) |
| 1 / ROL0001 | admin | Unmapped (path family: `promotion`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/promotion/promote (index.js:L4682) |
| 2 / ROL0002 | teacher | Unmapped (path family: `promotion`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/promotion/promote (index.js:L4682) |
| 7 / ROL0003 | principle | Unmapped (path family: `promotion`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/promotion/promote (index.js:L4682) |
| 8 / ROL0004 | manager | Unmapped (path family: `promotion`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/promotion/promote (index.js:L4682) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `promotion`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/promotion/promote (index.js:L4682) |
| 1 / ROL0001 | admin | Unmapped (path family: `get-next-roll-number`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/get-next-roll-number (index.js:L4799) |
| 2 / ROL0002 | teacher | Unmapped (path family: `get-next-roll-number`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/get-next-roll-number (index.js:L4799) |
| 7 / ROL0003 | principle | Unmapped (path family: `get-next-roll-number`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/get-next-roll-number (index.js:L4799) |
| 8 / ROL0004 | manager | Unmapped (path family: `get-next-roll-number`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/get-next-roll-number (index.js:L4799) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `get-next-roll-number`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/get-next-roll-number (index.js:L4799) |
| 1 / ROL0001 | admin | Unmapped (path family: `check-roll-number-exists`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/check-roll-number-exists (index.js:L4830) |
| 2 / ROL0002 | teacher | Unmapped (path family: `check-roll-number-exists`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/check-roll-number-exists (index.js:L4830) |
| 7 / ROL0003 | principle | Unmapped (path family: `check-roll-number-exists`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/check-roll-number-exists (index.js:L4830) |
| 8 / ROL0004 | manager | Unmapped (path family: `check-roll-number-exists`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/check-roll-number-exists (index.js:L4830) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `check-roll-number-exists`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/check-roll-number-exists (index.js:L4830) |
| 1 / ROL0001 | admin | Unmapped (path family: `validate-promotion-roll-numbers`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/validate-promotion-roll-numbers (index.js:L4850) |
| 2 / ROL0002 | teacher | Unmapped (path family: `validate-promotion-roll-numbers`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/validate-promotion-roll-numbers (index.js:L4850) |
| 7 / ROL0003 | principle | Unmapped (path family: `validate-promotion-roll-numbers`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/validate-promotion-roll-numbers (index.js:L4850) |
| 8 / ROL0004 | manager | Unmapped (path family: `validate-promotion-roll-numbers`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/validate-promotion-roll-numbers (index.js:L4850) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `validate-promotion-roll-numbers`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/validate-promotion-roll-numbers (index.js:L4850) |
| 1 / ROL0001 | admin | Unmapped (path family: `promotion-history-data`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/promotion-history-data (index.js:L4884) |
| 2 / ROL0002 | teacher | Unmapped (path family: `promotion-history-data`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/promotion-history-data (index.js:L4884) |
| 7 / ROL0003 | principle | Unmapped (path family: `promotion-history-data`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/promotion-history-data (index.js:L4884) |
| 8 / ROL0004 | manager | Unmapped (path family: `promotion-history-data`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/promotion-history-data (index.js:L4884) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `promotion-history-data`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/promotion-history-data (index.js:L4884) |
| 1 / ROL0001 | admin | Unmapped (path family: `genders`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/genders (index.js:L4935) |
| 2 / ROL0002 | teacher | Unmapped (path family: `genders`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/genders (index.js:L4935) |
| 7 / ROL0003 | principle | Unmapped (path family: `genders`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/genders (index.js:L4935) |
| 8 / ROL0004 | manager | Unmapped (path family: `genders`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/genders (index.js:L4935) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `genders`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/genders (index.js:L4935) |
| 1 / ROL0001 | admin | Unmapped (path family: `genders`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/genders (index.js:L4943) |
| 2 / ROL0002 | teacher | Unmapped (path family: `genders`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/genders (index.js:L4943) |
| 7 / ROL0003 | principle | Unmapped (path family: `genders`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/genders (index.js:L4943) |
| 8 / ROL0004 | manager | Unmapped (path family: `genders`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/genders (index.js:L4943) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `genders`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/genders (index.js:L4943) |
| 1 / ROL0001 | admin | Unmapped (path family: `genders`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/genders/:id (index.js:L4958) |
| 2 / ROL0002 | teacher | Unmapped (path family: `genders`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/genders/:id (index.js:L4958) |
| 7 / ROL0003 | principle | Unmapped (path family: `genders`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/genders/:id (index.js:L4958) |
| 8 / ROL0004 | manager | Unmapped (path family: `genders`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/genders/:id (index.js:L4958) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `genders`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/genders/:id (index.js:L4958) |
| 1 / ROL0001 | admin | Unmapped (path family: `genders`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/genders/:id (index.js:L4969) |
| 2 / ROL0002 | teacher | Unmapped (path family: `genders`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/genders/:id (index.js:L4969) |
| 7 / ROL0003 | principle | Unmapped (path family: `genders`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/genders/:id (index.js:L4969) |
| 8 / ROL0004 | manager | Unmapped (path family: `genders`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/genders/:id (index.js:L4969) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `genders`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/genders/:id (index.js:L4969) |
| 1 / ROL0001 | admin | Unmapped (path family: `blood-groups`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/blood-groups (index.js:L4979) |
| 2 / ROL0002 | teacher | Unmapped (path family: `blood-groups`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/blood-groups (index.js:L4979) |
| 7 / ROL0003 | principle | Unmapped (path family: `blood-groups`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/blood-groups (index.js:L4979) |
| 8 / ROL0004 | manager | Unmapped (path family: `blood-groups`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/blood-groups (index.js:L4979) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `blood-groups`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/blood-groups (index.js:L4979) |
| 1 / ROL0001 | admin | Unmapped (path family: `blood-groups`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/blood-groups (index.js:L4987) |
| 2 / ROL0002 | teacher | Unmapped (path family: `blood-groups`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/blood-groups (index.js:L4987) |
| 7 / ROL0003 | principle | Unmapped (path family: `blood-groups`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/blood-groups (index.js:L4987) |
| 8 / ROL0004 | manager | Unmapped (path family: `blood-groups`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/blood-groups (index.js:L4987) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `blood-groups`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/blood-groups (index.js:L4987) |
| 1 / ROL0001 | admin | Unmapped (path family: `blood-groups`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/blood-groups/:id (index.js:L5002) |
| 2 / ROL0002 | teacher | Unmapped (path family: `blood-groups`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/blood-groups/:id (index.js:L5002) |
| 7 / ROL0003 | principle | Unmapped (path family: `blood-groups`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/blood-groups/:id (index.js:L5002) |
| 8 / ROL0004 | manager | Unmapped (path family: `blood-groups`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/blood-groups/:id (index.js:L5002) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `blood-groups`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/blood-groups/:id (index.js:L5002) |
| 1 / ROL0001 | admin | Unmapped (path family: `blood-groups`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/blood-groups/:id (index.js:L5013) |
| 2 / ROL0002 | teacher | Unmapped (path family: `blood-groups`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/blood-groups/:id (index.js:L5013) |
| 7 / ROL0003 | principle | Unmapped (path family: `blood-groups`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/blood-groups/:id (index.js:L5013) |
| 8 / ROL0004 | manager | Unmapped (path family: `blood-groups`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/blood-groups/:id (index.js:L5013) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `blood-groups`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/blood-groups/:id (index.js:L5013) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-master`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-master (index.js:L5023) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-master`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-master (index.js:L5023) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-master`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-master (index.js:L5023) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-master`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-master (index.js:L5023) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-master`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-master (index.js:L5023) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-master`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/class-master (index.js:L5031) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-master`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/class-master (index.js:L5031) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-master`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/class-master (index.js:L5031) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-master`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/class-master (index.js:L5031) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-master`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/class-master (index.js:L5031) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-master`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/class-master/:id (index.js:L5046) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-master`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/class-master/:id (index.js:L5046) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-master`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/class-master/:id (index.js:L5046) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-master`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/class-master/:id (index.js:L5046) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-master`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/class-master/:id (index.js:L5046) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-master`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/class-master/:id (index.js:L5057) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-master`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/class-master/:id (index.js:L5057) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-master`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/class-master/:id (index.js:L5057) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-master`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/class-master/:id (index.js:L5057) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-master`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/class-master/:id (index.js:L5057) |
| 1 / ROL0001 | admin | Unmapped (path family: `sections`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/sections (index.js:L5067) |
| 2 / ROL0002 | teacher | Unmapped (path family: `sections`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/sections (index.js:L5067) |
| 7 / ROL0003 | principle | Unmapped (path family: `sections`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/sections (index.js:L5067) |
| 8 / ROL0004 | manager | Unmapped (path family: `sections`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/sections (index.js:L5067) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `sections`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/sections (index.js:L5067) |
| 1 / ROL0001 | admin | Unmapped (path family: `sections`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/sections (index.js:L5075) |
| 2 / ROL0002 | teacher | Unmapped (path family: `sections`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/sections (index.js:L5075) |
| 7 / ROL0003 | principle | Unmapped (path family: `sections`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/sections (index.js:L5075) |
| 8 / ROL0004 | manager | Unmapped (path family: `sections`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/sections (index.js:L5075) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `sections`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/sections (index.js:L5075) |
| 1 / ROL0001 | admin | Unmapped (path family: `sections`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/sections/:id (index.js:L5090) |
| 2 / ROL0002 | teacher | Unmapped (path family: `sections`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/sections/:id (index.js:L5090) |
| 7 / ROL0003 | principle | Unmapped (path family: `sections`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/sections/:id (index.js:L5090) |
| 8 / ROL0004 | manager | Unmapped (path family: `sections`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/sections/:id (index.js:L5090) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `sections`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/sections/:id (index.js:L5090) |
| 1 / ROL0001 | admin | Unmapped (path family: `sections`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/sections/:id (index.js:L5101) |
| 2 / ROL0002 | teacher | Unmapped (path family: `sections`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/sections/:id (index.js:L5101) |
| 7 / ROL0003 | principle | Unmapped (path family: `sections`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/sections/:id (index.js:L5101) |
| 8 / ROL0004 | manager | Unmapped (path family: `sections`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/sections/:id (index.js:L5101) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `sections`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/sections/:id (index.js:L5101) |
| 1 / ROL0001 | admin | Unmapped (path family: `session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/session (index.js:L5111) |
| 2 / ROL0002 | teacher | Unmapped (path family: `session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/session (index.js:L5111) |
| 7 / ROL0003 | principle | Unmapped (path family: `session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/session (index.js:L5111) |
| 8 / ROL0004 | manager | Unmapped (path family: `session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/session (index.js:L5111) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/session (index.js:L5111) |
| 1 / ROL0001 | admin | Unmapped (path family: `session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/session (index.js:L5119) |
| 2 / ROL0002 | teacher | Unmapped (path family: `session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/session (index.js:L5119) |
| 7 / ROL0003 | principle | Unmapped (path family: `session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/session (index.js:L5119) |
| 8 / ROL0004 | manager | Unmapped (path family: `session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/session (index.js:L5119) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/session (index.js:L5119) |
| 1 / ROL0001 | admin | Unmapped (path family: `session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/session/:id (index.js:L5134) |
| 2 / ROL0002 | teacher | Unmapped (path family: `session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/session/:id (index.js:L5134) |
| 7 / ROL0003 | principle | Unmapped (path family: `session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/session/:id (index.js:L5134) |
| 8 / ROL0004 | manager | Unmapped (path family: `session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/session/:id (index.js:L5134) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/session/:id (index.js:L5134) |
| 1 / ROL0001 | admin | Unmapped (path family: `session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/session/:id (index.js:L5145) |
| 2 / ROL0002 | teacher | Unmapped (path family: `session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/session/:id (index.js:L5145) |
| 7 / ROL0003 | principle | Unmapped (path family: `session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/session/:id (index.js:L5145) |
| 8 / ROL0004 | manager | Unmapped (path family: `session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/session/:id (index.js:L5145) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/session/:id (index.js:L5145) |
| 1 / ROL0001 | admin | Unmapped (path family: `fee-plans`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-plans (index.js:L5154) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fee-plans`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-plans (index.js:L5154) |
| 7 / ROL0003 | principle | Unmapped (path family: `fee-plans`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-plans (index.js:L5154) |
| 8 / ROL0004 | manager | Unmapped (path family: `fee-plans`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-plans (index.js:L5154) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fee-plans`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-plans (index.js:L5154) |
| 1 / ROL0001 | admin | Unmapped (path family: `fee-plans`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/fee-plans (index.js:L5167) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fee-plans`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/fee-plans (index.js:L5167) |
| 7 / ROL0003 | principle | Unmapped (path family: `fee-plans`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/fee-plans (index.js:L5167) |
| 8 / ROL0004 | manager | Unmapped (path family: `fee-plans`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/fee-plans (index.js:L5167) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fee-plans`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/fee-plans (index.js:L5167) |
| 1 / ROL0001 | admin | Unmapped (path family: `fee-plans`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/fee-plans/:id (index.js:L5182) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fee-plans`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/fee-plans/:id (index.js:L5182) |
| 7 / ROL0003 | principle | Unmapped (path family: `fee-plans`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/fee-plans/:id (index.js:L5182) |
| 8 / ROL0004 | manager | Unmapped (path family: `fee-plans`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/fee-plans/:id (index.js:L5182) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fee-plans`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/fee-plans/:id (index.js:L5182) |
| 1 / ROL0001 | admin | Unmapped (path family: `fee-plans`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/fee-plans/:id (index.js:L5193) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fee-plans`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/fee-plans/:id (index.js:L5193) |
| 7 / ROL0003 | principle | Unmapped (path family: `fee-plans`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/fee-plans/:id (index.js:L5193) |
| 8 / ROL0004 | manager | Unmapped (path family: `fee-plans`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/fee-plans/:id (index.js:L5193) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fee-plans`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/fee-plans/:id (index.js:L5193) |
| 1 / ROL0001 | admin | Unmapped (path family: `religions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/religions (index.js:L5203) |
| 2 / ROL0002 | teacher | Unmapped (path family: `religions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/religions (index.js:L5203) |
| 7 / ROL0003 | principle | Unmapped (path family: `religions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/religions (index.js:L5203) |
| 8 / ROL0004 | manager | Unmapped (path family: `religions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/religions (index.js:L5203) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `religions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/religions (index.js:L5203) |
| 1 / ROL0001 | admin | Unmapped (path family: `religions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/religions (index.js:L5211) |
| 2 / ROL0002 | teacher | Unmapped (path family: `religions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/religions (index.js:L5211) |
| 7 / ROL0003 | principle | Unmapped (path family: `religions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/religions (index.js:L5211) |
| 8 / ROL0004 | manager | Unmapped (path family: `religions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/religions (index.js:L5211) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `religions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/religions (index.js:L5211) |
| 1 / ROL0001 | admin | Unmapped (path family: `religions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/religions/:id (index.js:L5226) |
| 2 / ROL0002 | teacher | Unmapped (path family: `religions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/religions/:id (index.js:L5226) |
| 7 / ROL0003 | principle | Unmapped (path family: `religions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/religions/:id (index.js:L5226) |
| 8 / ROL0004 | manager | Unmapped (path family: `religions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/religions/:id (index.js:L5226) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `religions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/religions/:id (index.js:L5226) |
| 1 / ROL0001 | admin | Unmapped (path family: `religions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/religions/:id (index.js:L5237) |
| 2 / ROL0002 | teacher | Unmapped (path family: `religions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/religions/:id (index.js:L5237) |
| 7 / ROL0003 | principle | Unmapped (path family: `religions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/religions/:id (index.js:L5237) |
| 8 / ROL0004 | manager | Unmapped (path family: `religions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/religions/:id (index.js:L5237) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `religions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/religions/:id (index.js:L5237) |
| 1 / ROL0001 | admin | Unmapped (path family: `master_categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/master_categories (index.js:L5247) |
| 2 / ROL0002 | teacher | Unmapped (path family: `master_categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/master_categories (index.js:L5247) |
| 7 / ROL0003 | principle | Unmapped (path family: `master_categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/master_categories (index.js:L5247) |
| 8 / ROL0004 | manager | Unmapped (path family: `master_categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/master_categories (index.js:L5247) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `master_categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/master_categories (index.js:L5247) |
| 1 / ROL0001 | admin | Unmapped (path family: `master_categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/master_categories (index.js:L5255) |
| 2 / ROL0002 | teacher | Unmapped (path family: `master_categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/master_categories (index.js:L5255) |
| 7 / ROL0003 | principle | Unmapped (path family: `master_categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/master_categories (index.js:L5255) |
| 8 / ROL0004 | manager | Unmapped (path family: `master_categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/master_categories (index.js:L5255) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `master_categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/master_categories (index.js:L5255) |
| 1 / ROL0001 | admin | Unmapped (path family: `master_categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/master_categories/:id (index.js:L5270) |
| 2 / ROL0002 | teacher | Unmapped (path family: `master_categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/master_categories/:id (index.js:L5270) |
| 7 / ROL0003 | principle | Unmapped (path family: `master_categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/master_categories/:id (index.js:L5270) |
| 8 / ROL0004 | manager | Unmapped (path family: `master_categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/master_categories/:id (index.js:L5270) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `master_categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/master_categories/:id (index.js:L5270) |
| 1 / ROL0001 | admin | Unmapped (path family: `master_categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/master_categories/:id (index.js:L5281) |
| 2 / ROL0002 | teacher | Unmapped (path family: `master_categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/master_categories/:id (index.js:L5281) |
| 7 / ROL0003 | principle | Unmapped (path family: `master_categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/master_categories/:id (index.js:L5281) |
| 8 / ROL0004 | manager | Unmapped (path family: `master_categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/master_categories/:id (index.js:L5281) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `master_categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/master_categories/:id (index.js:L5281) |
| 1 / ROL0001 | admin | Unmapped (path family: `courses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/courses (index.js:L5291) |
| 2 / ROL0002 | teacher | Unmapped (path family: `courses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/courses (index.js:L5291) |
| 7 / ROL0003 | principle | Unmapped (path family: `courses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/courses (index.js:L5291) |
| 8 / ROL0004 | manager | Unmapped (path family: `courses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/courses (index.js:L5291) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `courses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/courses (index.js:L5291) |
| 1 / ROL0001 | admin | Unmapped (path family: `courses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/courses (index.js:L5299) |
| 2 / ROL0002 | teacher | Unmapped (path family: `courses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/courses (index.js:L5299) |
| 7 / ROL0003 | principle | Unmapped (path family: `courses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/courses (index.js:L5299) |
| 8 / ROL0004 | manager | Unmapped (path family: `courses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/courses (index.js:L5299) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `courses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/courses (index.js:L5299) |
| 1 / ROL0001 | admin | Unmapped (path family: `courses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/courses/:id (index.js:L5314) |
| 2 / ROL0002 | teacher | Unmapped (path family: `courses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/courses/:id (index.js:L5314) |
| 7 / ROL0003 | principle | Unmapped (path family: `courses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/courses/:id (index.js:L5314) |
| 8 / ROL0004 | manager | Unmapped (path family: `courses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/courses/:id (index.js:L5314) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `courses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/courses/:id (index.js:L5314) |
| 1 / ROL0001 | admin | Unmapped (path family: `courses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/courses/:id (index.js:L5325) |
| 2 / ROL0002 | teacher | Unmapped (path family: `courses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/courses/:id (index.js:L5325) |
| 7 / ROL0003 | principle | Unmapped (path family: `courses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/courses/:id (index.js:L5325) |
| 8 / ROL0004 | manager | Unmapped (path family: `courses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/courses/:id (index.js:L5325) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `courses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/courses/:id (index.js:L5325) |
| 1 / ROL0001 | admin | Unmapped (path family: `grades`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/grades (index.js:L5335) |
| 2 / ROL0002 | teacher | Unmapped (path family: `grades`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/grades (index.js:L5335) |
| 7 / ROL0003 | principle | Unmapped (path family: `grades`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/grades (index.js:L5335) |
| 8 / ROL0004 | manager | Unmapped (path family: `grades`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/grades (index.js:L5335) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `grades`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/grades (index.js:L5335) |
| 1 / ROL0001 | admin | Unmapped (path family: `grades`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/grades (index.js:L5343) |
| 2 / ROL0002 | teacher | Unmapped (path family: `grades`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/grades (index.js:L5343) |
| 7 / ROL0003 | principle | Unmapped (path family: `grades`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/grades (index.js:L5343) |
| 8 / ROL0004 | manager | Unmapped (path family: `grades`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/grades (index.js:L5343) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `grades`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/grades (index.js:L5343) |
| 1 / ROL0001 | admin | Unmapped (path family: `grades`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/grades/:id (index.js:L5358) |
| 2 / ROL0002 | teacher | Unmapped (path family: `grades`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/grades/:id (index.js:L5358) |
| 7 / ROL0003 | principle | Unmapped (path family: `grades`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/grades/:id (index.js:L5358) |
| 8 / ROL0004 | manager | Unmapped (path family: `grades`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/grades/:id (index.js:L5358) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `grades`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/grades/:id (index.js:L5358) |
| 1 / ROL0001 | admin | Unmapped (path family: `grades`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/grades/:id (index.js:L5369) |
| 2 / ROL0002 | teacher | Unmapped (path family: `grades`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/grades/:id (index.js:L5369) |
| 7 / ROL0003 | principle | Unmapped (path family: `grades`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/grades/:id (index.js:L5369) |
| 8 / ROL0004 | manager | Unmapped (path family: `grades`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/grades/:id (index.js:L5369) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `grades`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/grades/:id (index.js:L5369) |
| 1 / ROL0001 | admin | Unmapped (path family: `passing-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/passing-years (index.js:L5379) |
| 2 / ROL0002 | teacher | Unmapped (path family: `passing-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/passing-years (index.js:L5379) |
| 7 / ROL0003 | principle | Unmapped (path family: `passing-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/passing-years (index.js:L5379) |
| 8 / ROL0004 | manager | Unmapped (path family: `passing-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/passing-years (index.js:L5379) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `passing-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/passing-years (index.js:L5379) |
| 1 / ROL0001 | admin | Unmapped (path family: `passing-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/passing-years (index.js:L5387) |
| 2 / ROL0002 | teacher | Unmapped (path family: `passing-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/passing-years (index.js:L5387) |
| 7 / ROL0003 | principle | Unmapped (path family: `passing-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/passing-years (index.js:L5387) |
| 8 / ROL0004 | manager | Unmapped (path family: `passing-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/passing-years (index.js:L5387) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `passing-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/passing-years (index.js:L5387) |
| 1 / ROL0001 | admin | Unmapped (path family: `passing-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/passing-years/:id (index.js:L5402) |
| 2 / ROL0002 | teacher | Unmapped (path family: `passing-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/passing-years/:id (index.js:L5402) |
| 7 / ROL0003 | principle | Unmapped (path family: `passing-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/passing-years/:id (index.js:L5402) |
| 8 / ROL0004 | manager | Unmapped (path family: `passing-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/passing-years/:id (index.js:L5402) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `passing-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/passing-years/:id (index.js:L5402) |
| 1 / ROL0001 | admin | Unmapped (path family: `passing-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/passing-years/:id (index.js:L5413) |
| 2 / ROL0002 | teacher | Unmapped (path family: `passing-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/passing-years/:id (index.js:L5413) |
| 7 / ROL0003 | principle | Unmapped (path family: `passing-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/passing-years/:id (index.js:L5413) |
| 8 / ROL0004 | manager | Unmapped (path family: `passing-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/passing-years/:id (index.js:L5413) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `passing-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/passing-years/:id (index.js:L5413) |
| 1 / ROL0001 | admin | Unmapped (path family: `hostels`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/hostels (index.js:L5426) |
| 2 / ROL0002 | teacher | Unmapped (path family: `hostels`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/hostels (index.js:L5426) |
| 7 / ROL0003 | principle | Unmapped (path family: `hostels`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/hostels (index.js:L5426) |
| 8 / ROL0004 | manager | Unmapped (path family: `hostels`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/hostels (index.js:L5426) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `hostels`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/hostels (index.js:L5426) |
| 1 / ROL0001 | admin | Unmapped (path family: `hostels`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/hostels (index.js:L5448) |
| 2 / ROL0002 | teacher | Unmapped (path family: `hostels`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/hostels (index.js:L5448) |
| 7 / ROL0003 | principle | Unmapped (path family: `hostels`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/hostels (index.js:L5448) |
| 8 / ROL0004 | manager | Unmapped (path family: `hostels`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/hostels (index.js:L5448) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `hostels`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/hostels (index.js:L5448) |
| 1 / ROL0001 | admin | Unmapped (path family: `hostels`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/hostels/:id (index.js:L5463) |
| 2 / ROL0002 | teacher | Unmapped (path family: `hostels`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/hostels/:id (index.js:L5463) |
| 7 / ROL0003 | principle | Unmapped (path family: `hostels`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/hostels/:id (index.js:L5463) |
| 8 / ROL0004 | manager | Unmapped (path family: `hostels`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/hostels/:id (index.js:L5463) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `hostels`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/hostels/:id (index.js:L5463) |
| 1 / ROL0001 | admin | Unmapped (path family: `student-hostel-fee`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-hostel-fee/:student_id (index.js:L5478) |
| 2 / ROL0002 | teacher | Unmapped (path family: `student-hostel-fee`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-hostel-fee/:student_id (index.js:L5478) |
| 7 / ROL0003 | principle | Unmapped (path family: `student-hostel-fee`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-hostel-fee/:student_id (index.js:L5478) |
| 8 / ROL0004 | manager | Unmapped (path family: `student-hostel-fee`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-hostel-fee/:student_id (index.js:L5478) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `student-hostel-fee`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-hostel-fee/:student_id (index.js:L5478) |
| 1 / ROL0001 | admin | Unmapped (path family: `hostels`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/hostels/:id (index.js:L5522) |
| 2 / ROL0002 | teacher | Unmapped (path family: `hostels`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/hostels/:id (index.js:L5522) |
| 7 / ROL0003 | principle | Unmapped (path family: `hostels`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/hostels/:id (index.js:L5522) |
| 8 / ROL0004 | manager | Unmapped (path family: `hostels`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/hostels/:id (index.js:L5522) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `hostels`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/hostels/:id (index.js:L5522) |
| 1 / ROL0001 | admin | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-route (index.js:L5605) |
| 2 / ROL0002 | teacher | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-route (index.js:L5605) |
| 7 / ROL0003 | principle | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-route (index.js:L5605) |
| 8 / ROL0004 | manager | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-route (index.js:L5605) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-route (index.js:L5605) |
| 1 / ROL0001 | admin | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-route/:id (index.js:L5649) |
| 2 / ROL0002 | teacher | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-route/:id (index.js:L5649) |
| 7 / ROL0003 | principle | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-route/:id (index.js:L5649) |
| 8 / ROL0004 | manager | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-route/:id (index.js:L5649) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-route/:id (index.js:L5649) |
| 1 / ROL0001 | admin | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/transport-route (index.js:L5692) |
| 2 / ROL0002 | teacher | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/transport-route (index.js:L5692) |
| 7 / ROL0003 | principle | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/transport-route (index.js:L5692) |
| 8 / ROL0004 | manager | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/transport-route (index.js:L5692) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/transport-route (index.js:L5692) |
| 1 / ROL0001 | admin | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/transport-route/:id (index.js:L5785) |
| 2 / ROL0002 | teacher | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/transport-route/:id (index.js:L5785) |
| 7 / ROL0003 | principle | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/transport-route/:id (index.js:L5785) |
| 8 / ROL0004 | manager | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/transport-route/:id (index.js:L5785) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/transport-route/:id (index.js:L5785) |
| 1 / ROL0001 | admin | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/transport-route/:id (index.js:L5896) |
| 2 / ROL0002 | teacher | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/transport-route/:id (index.js:L5896) |
| 7 / ROL0003 | principle | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/transport-route/:id (index.js:L5896) |
| 8 / ROL0004 | manager | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/transport-route/:id (index.js:L5896) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/transport-route/:id (index.js:L5896) |
| 1 / ROL0001 | admin | Unmapped (path family: `transport-route-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-route-summary (index.js:L5973) |
| 2 / ROL0002 | teacher | Unmapped (path family: `transport-route-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-route-summary (index.js:L5973) |
| 7 / ROL0003 | principle | Unmapped (path family: `transport-route-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-route-summary (index.js:L5973) |
| 8 / ROL0004 | manager | Unmapped (path family: `transport-route-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-route-summary (index.js:L5973) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `transport-route-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-route-summary (index.js:L5973) |
| 1 / ROL0001 | admin | Unmapped (path family: `transport-route-check-duplicate`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-route-check-duplicate (index.js:L6021) |
| 2 / ROL0002 | teacher | Unmapped (path family: `transport-route-check-duplicate`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-route-check-duplicate (index.js:L6021) |
| 7 / ROL0003 | principle | Unmapped (path family: `transport-route-check-duplicate`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-route-check-duplicate (index.js:L6021) |
| 8 / ROL0004 | manager | Unmapped (path family: `transport-route-check-duplicate`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-route-check-duplicate (index.js:L6021) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `transport-route-check-duplicate`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-route-check-duplicate (index.js:L6021) |
| 1 / ROL0001 | admin | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/transport-route/bulk-delete (index.js:L6087) |
| 2 / ROL0002 | teacher | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/transport-route/bulk-delete (index.js:L6087) |
| 7 / ROL0003 | principle | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/transport-route/bulk-delete (index.js:L6087) |
| 8 / ROL0004 | manager | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/transport-route/bulk-delete (index.js:L6087) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `transport-route`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/transport-route/bulk-delete (index.js:L6087) |
| 1 / ROL0001 | admin | Unmapped (path family: `transport-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-types (index.js:L6178) |
| 2 / ROL0002 | teacher | Unmapped (path family: `transport-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-types (index.js:L6178) |
| 7 / ROL0003 | principle | Unmapped (path family: `transport-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-types (index.js:L6178) |
| 8 / ROL0004 | manager | Unmapped (path family: `transport-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-types (index.js:L6178) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `transport-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-types (index.js:L6178) |
| 1 / ROL0001 | admin | Unmapped (path family: `transport-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/transport-types (index.js:L6186) |
| 2 / ROL0002 | teacher | Unmapped (path family: `transport-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/transport-types (index.js:L6186) |
| 7 / ROL0003 | principle | Unmapped (path family: `transport-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/transport-types (index.js:L6186) |
| 8 / ROL0004 | manager | Unmapped (path family: `transport-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/transport-types (index.js:L6186) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `transport-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/transport-types (index.js:L6186) |
| 1 / ROL0001 | admin | Unmapped (path family: `transport-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/transport-types/:id (index.js:L6201) |
| 2 / ROL0002 | teacher | Unmapped (path family: `transport-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/transport-types/:id (index.js:L6201) |
| 7 / ROL0003 | principle | Unmapped (path family: `transport-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/transport-types/:id (index.js:L6201) |
| 8 / ROL0004 | manager | Unmapped (path family: `transport-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/transport-types/:id (index.js:L6201) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `transport-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/transport-types/:id (index.js:L6201) |
| 1 / ROL0001 | admin | Unmapped (path family: `transport-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/transport-types/:id (index.js:L6212) |
| 2 / ROL0002 | teacher | Unmapped (path family: `transport-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/transport-types/:id (index.js:L6212) |
| 7 / ROL0003 | principle | Unmapped (path family: `transport-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/transport-types/:id (index.js:L6212) |
| 8 / ROL0004 | manager | Unmapped (path family: `transport-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/transport-types/:id (index.js:L6212) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `transport-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/transport-types/:id (index.js:L6212) |
| 1 / ROL0001 | admin | Unmapped (path family: `fee-structure`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-structure/class/:class_id (index.js:L6228) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fee-structure`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-structure/class/:class_id (index.js:L6228) |
| 7 / ROL0003 | principle | Unmapped (path family: `fee-structure`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-structure/class/:class_id (index.js:L6228) |
| 8 / ROL0004 | manager | Unmapped (path family: `fee-structure`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-structure/class/:class_id (index.js:L6228) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fee-structure`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-structure/class/:class_id (index.js:L6228) |
| 1 / ROL0001 | admin | Unmapped (path family: `fee-structure`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/fee-structure/:id (index.js:L6275) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fee-structure`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/fee-structure/:id (index.js:L6275) |
| 7 / ROL0003 | principle | Unmapped (path family: `fee-structure`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/fee-structure/:id (index.js:L6275) |
| 8 / ROL0004 | manager | Unmapped (path family: `fee-structure`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/fee-structure/:id (index.js:L6275) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fee-structure`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/fee-structure/:id (index.js:L6275) |
| 1 / ROL0001 | admin | Unmapped (path family: `fee-structure`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/fee-structure/:id (index.js:L6325) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fee-structure`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/fee-structure/:id (index.js:L6325) |
| 7 / ROL0003 | principle | Unmapped (path family: `fee-structure`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/fee-structure/:id (index.js:L6325) |
| 8 / ROL0004 | manager | Unmapped (path family: `fee-structure`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/fee-structure/:id (index.js:L6325) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fee-structure`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/fee-structure/:id (index.js:L6325) |
| 1 / ROL0001 | admin | Unmapped (path family: `previous-class`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/previous-class (index.js:L6348) |
| 2 / ROL0002 | teacher | Unmapped (path family: `previous-class`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/previous-class (index.js:L6348) |
| 7 / ROL0003 | principle | Unmapped (path family: `previous-class`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/previous-class (index.js:L6348) |
| 8 / ROL0004 | manager | Unmapped (path family: `previous-class`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/previous-class (index.js:L6348) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `previous-class`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/previous-class (index.js:L6348) |
| 1 / ROL0001 | admin | Unmapped (path family: `previous-class`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/previous-class/:id (index.js:L6365) |
| 2 / ROL0002 | teacher | Unmapped (path family: `previous-class`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/previous-class/:id (index.js:L6365) |
| 7 / ROL0003 | principle | Unmapped (path family: `previous-class`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/previous-class/:id (index.js:L6365) |
| 8 / ROL0004 | manager | Unmapped (path family: `previous-class`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/previous-class/:id (index.js:L6365) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `previous-class`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/previous-class/:id (index.js:L6365) |
| 1 / ROL0001 | admin | Unmapped (path family: `previous-class`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/previous-class (index.js:L6383) |
| 2 / ROL0002 | teacher | Unmapped (path family: `previous-class`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/previous-class (index.js:L6383) |
| 7 / ROL0003 | principle | Unmapped (path family: `previous-class`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/previous-class (index.js:L6383) |
| 8 / ROL0004 | manager | Unmapped (path family: `previous-class`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/previous-class (index.js:L6383) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `previous-class`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/previous-class (index.js:L6383) |
| 1 / ROL0001 | admin | Unmapped (path family: `previous-class`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/previous-class/:id (index.js:L6432) |
| 2 / ROL0002 | teacher | Unmapped (path family: `previous-class`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/previous-class/:id (index.js:L6432) |
| 7 / ROL0003 | principle | Unmapped (path family: `previous-class`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/previous-class/:id (index.js:L6432) |
| 8 / ROL0004 | manager | Unmapped (path family: `previous-class`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/previous-class/:id (index.js:L6432) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `previous-class`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/previous-class/:id (index.js:L6432) |
| 1 / ROL0001 | admin | Unmapped (path family: `previous-class`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/previous-class/:id (index.js:L6472) |
| 2 / ROL0002 | teacher | Unmapped (path family: `previous-class`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/previous-class/:id (index.js:L6472) |
| 7 / ROL0003 | principle | Unmapped (path family: `previous-class`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/previous-class/:id (index.js:L6472) |
| 8 / ROL0004 | manager | Unmapped (path family: `previous-class`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/previous-class/:id (index.js:L6472) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `previous-class`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/previous-class/:id (index.js:L6472) |
| 1 / ROL0001 | admin | Unmapped (path family: `previous-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/previous-years (index.js:L6528) |
| 2 / ROL0002 | teacher | Unmapped (path family: `previous-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/previous-years (index.js:L6528) |
| 7 / ROL0003 | principle | Unmapped (path family: `previous-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/previous-years (index.js:L6528) |
| 8 / ROL0004 | manager | Unmapped (path family: `previous-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/previous-years (index.js:L6528) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `previous-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/previous-years (index.js:L6528) |
| 1 / ROL0001 | admin | Unmapped (path family: `previous-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/previous-years/:id (index.js:L6547) |
| 2 / ROL0002 | teacher | Unmapped (path family: `previous-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/previous-years/:id (index.js:L6547) |
| 7 / ROL0003 | principle | Unmapped (path family: `previous-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/previous-years/:id (index.js:L6547) |
| 8 / ROL0004 | manager | Unmapped (path family: `previous-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/previous-years/:id (index.js:L6547) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `previous-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/previous-years/:id (index.js:L6547) |
| 1 / ROL0001 | admin | Unmapped (path family: `previous-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/previous-years (index.js:L6567) |
| 2 / ROL0002 | teacher | Unmapped (path family: `previous-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/previous-years (index.js:L6567) |
| 7 / ROL0003 | principle | Unmapped (path family: `previous-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/previous-years (index.js:L6567) |
| 8 / ROL0004 | manager | Unmapped (path family: `previous-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/previous-years (index.js:L6567) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `previous-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/previous-years (index.js:L6567) |
| 1 / ROL0001 | admin | Unmapped (path family: `previous-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/previous-years/:id (index.js:L6626) |
| 2 / ROL0002 | teacher | Unmapped (path family: `previous-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/previous-years/:id (index.js:L6626) |
| 7 / ROL0003 | principle | Unmapped (path family: `previous-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/previous-years/:id (index.js:L6626) |
| 8 / ROL0004 | manager | Unmapped (path family: `previous-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/previous-years/:id (index.js:L6626) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `previous-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/previous-years/:id (index.js:L6626) |
| 1 / ROL0001 | admin | Unmapped (path family: `previous-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/previous-years/:id (index.js:L6684) |
| 2 / ROL0002 | teacher | Unmapped (path family: `previous-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/previous-years/:id (index.js:L6684) |
| 7 / ROL0003 | principle | Unmapped (path family: `previous-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/previous-years/:id (index.js:L6684) |
| 8 / ROL0004 | manager | Unmapped (path family: `previous-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/previous-years/:id (index.js:L6684) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `previous-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/previous-years/:id (index.js:L6684) |
| 1 / ROL0001 | admin | Unmapped (path family: `school-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/school-types (index.js:L6720) |
| 2 / ROL0002 | teacher | Unmapped (path family: `school-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/school-types (index.js:L6720) |
| 7 / ROL0003 | principle | Unmapped (path family: `school-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/school-types (index.js:L6720) |
| 8 / ROL0004 | manager | Unmapped (path family: `school-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/school-types (index.js:L6720) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `school-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/school-types (index.js:L6720) |
| 1 / ROL0001 | admin | Unmapped (path family: `school-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/school-types (index.js:L6738) |
| 2 / ROL0002 | teacher | Unmapped (path family: `school-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/school-types (index.js:L6738) |
| 7 / ROL0003 | principle | Unmapped (path family: `school-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/school-types (index.js:L6738) |
| 8 / ROL0004 | manager | Unmapped (path family: `school-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/school-types (index.js:L6738) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `school-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/school-types (index.js:L6738) |
| 1 / ROL0001 | admin | Unmapped (path family: `school-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/school-types/:id (index.js:L6790) |
| 2 / ROL0002 | teacher | Unmapped (path family: `school-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/school-types/:id (index.js:L6790) |
| 7 / ROL0003 | principle | Unmapped (path family: `school-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/school-types/:id (index.js:L6790) |
| 8 / ROL0004 | manager | Unmapped (path family: `school-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/school-types/:id (index.js:L6790) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `school-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/school-types/:id (index.js:L6790) |
| 1 / ROL0001 | admin | Unmapped (path family: `school-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/school-types/:id (index.js:L6833) |
| 2 / ROL0002 | teacher | Unmapped (path family: `school-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/school-types/:id (index.js:L6833) |
| 7 / ROL0003 | principle | Unmapped (path family: `school-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/school-types/:id (index.js:L6833) |
| 8 / ROL0004 | manager | Unmapped (path family: `school-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/school-types/:id (index.js:L6833) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `school-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/school-types/:id (index.js:L6833) |
| 1 / ROL0001 | admin | Unmapped (path family: `boards`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/boards (index.js:L6860) |
| 2 / ROL0002 | teacher | Unmapped (path family: `boards`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/boards (index.js:L6860) |
| 7 / ROL0003 | principle | Unmapped (path family: `boards`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/boards (index.js:L6860) |
| 8 / ROL0004 | manager | Unmapped (path family: `boards`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/boards (index.js:L6860) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `boards`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/boards (index.js:L6860) |
| 1 / ROL0001 | admin | Unmapped (path family: `boards`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/boards (index.js:L6878) |
| 2 / ROL0002 | teacher | Unmapped (path family: `boards`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/boards (index.js:L6878) |
| 7 / ROL0003 | principle | Unmapped (path family: `boards`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/boards (index.js:L6878) |
| 8 / ROL0004 | manager | Unmapped (path family: `boards`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/boards (index.js:L6878) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `boards`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/boards (index.js:L6878) |
| 1 / ROL0001 | admin | Unmapped (path family: `boards`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/boards/:id (index.js:L6919) |
| 2 / ROL0002 | teacher | Unmapped (path family: `boards`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/boards/:id (index.js:L6919) |
| 7 / ROL0003 | principle | Unmapped (path family: `boards`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/boards/:id (index.js:L6919) |
| 8 / ROL0004 | manager | Unmapped (path family: `boards`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/boards/:id (index.js:L6919) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `boards`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/boards/:id (index.js:L6919) |
| 1 / ROL0001 | admin | Unmapped (path family: `boards`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/boards/:id (index.js:L6962) |
| 2 / ROL0002 | teacher | Unmapped (path family: `boards`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/boards/:id (index.js:L6962) |
| 7 / ROL0003 | principle | Unmapped (path family: `boards`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/boards/:id (index.js:L6962) |
| 8 / ROL0004 | manager | Unmapped (path family: `boards`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/boards/:id (index.js:L6962) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `boards`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/boards/:id (index.js:L6962) |
| 1 / ROL0001 | admin | Unmapped (path family: `mediums`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/mediums (index.js:L6988) |
| 2 / ROL0002 | teacher | Unmapped (path family: `mediums`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/mediums (index.js:L6988) |
| 7 / ROL0003 | principle | Unmapped (path family: `mediums`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/mediums (index.js:L6988) |
| 8 / ROL0004 | manager | Unmapped (path family: `mediums`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/mediums (index.js:L6988) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `mediums`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/mediums (index.js:L6988) |
| 1 / ROL0001 | admin | Unmapped (path family: `mediums`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/mediums (index.js:L7006) |
| 2 / ROL0002 | teacher | Unmapped (path family: `mediums`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/mediums (index.js:L7006) |
| 7 / ROL0003 | principle | Unmapped (path family: `mediums`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/mediums (index.js:L7006) |
| 8 / ROL0004 | manager | Unmapped (path family: `mediums`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/mediums (index.js:L7006) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `mediums`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/mediums (index.js:L7006) |
| 1 / ROL0001 | admin | Unmapped (path family: `mediums`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/mediums/:id (index.js:L7058) |
| 2 / ROL0002 | teacher | Unmapped (path family: `mediums`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/mediums/:id (index.js:L7058) |
| 7 / ROL0003 | principle | Unmapped (path family: `mediums`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/mediums/:id (index.js:L7058) |
| 8 / ROL0004 | manager | Unmapped (path family: `mediums`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/mediums/:id (index.js:L7058) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `mediums`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/mediums/:id (index.js:L7058) |
| 1 / ROL0001 | admin | Unmapped (path family: `mediums`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/mediums/:id (index.js:L7101) |
| 2 / ROL0002 | teacher | Unmapped (path family: `mediums`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/mediums/:id (index.js:L7101) |
| 7 / ROL0003 | principle | Unmapped (path family: `mediums`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/mediums/:id (index.js:L7101) |
| 8 / ROL0004 | manager | Unmapped (path family: `mediums`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/mediums/:id (index.js:L7101) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `mediums`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/mediums/:id (index.js:L7101) |
| 1 / ROL0001 | admin | Unmapped (path family: `states`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/states (index.js:L7128) |
| 2 / ROL0002 | teacher | Unmapped (path family: `states`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/states (index.js:L7128) |
| 7 / ROL0003 | principle | Unmapped (path family: `states`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/states (index.js:L7128) |
| 8 / ROL0004 | manager | Unmapped (path family: `states`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/states (index.js:L7128) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `states`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/states (index.js:L7128) |
| 1 / ROL0001 | admin | Unmapped (path family: `states`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/states/:id (index.js:L7146) |
| 2 / ROL0002 | teacher | Unmapped (path family: `states`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/states/:id (index.js:L7146) |
| 7 / ROL0003 | principle | Unmapped (path family: `states`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/states/:id (index.js:L7146) |
| 8 / ROL0004 | manager | Unmapped (path family: `states`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/states/:id (index.js:L7146) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `states`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/states/:id (index.js:L7146) |
| 1 / ROL0001 | admin | Unmapped (path family: `states`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/states (index.js:L7165) |
| 2 / ROL0002 | teacher | Unmapped (path family: `states`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/states (index.js:L7165) |
| 7 / ROL0003 | principle | Unmapped (path family: `states`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/states (index.js:L7165) |
| 8 / ROL0004 | manager | Unmapped (path family: `states`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/states (index.js:L7165) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `states`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/states (index.js:L7165) |
| 1 / ROL0001 | admin | Unmapped (path family: `states`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/states/:id (index.js:L7206) |
| 2 / ROL0002 | teacher | Unmapped (path family: `states`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/states/:id (index.js:L7206) |
| 7 / ROL0003 | principle | Unmapped (path family: `states`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/states/:id (index.js:L7206) |
| 8 / ROL0004 | manager | Unmapped (path family: `states`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/states/:id (index.js:L7206) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `states`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/states/:id (index.js:L7206) |
| 1 / ROL0001 | admin | Unmapped (path family: `states`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/states/:id (index.js:L7249) |
| 2 / ROL0002 | teacher | Unmapped (path family: `states`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/states/:id (index.js:L7249) |
| 7 / ROL0003 | principle | Unmapped (path family: `states`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/states/:id (index.js:L7249) |
| 8 / ROL0004 | manager | Unmapped (path family: `states`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/states/:id (index.js:L7249) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `states`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/states/:id (index.js:L7249) |
| 1 / ROL0001 | admin | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/districts (index.js:L7276) |
| 2 / ROL0002 | teacher | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/districts (index.js:L7276) |
| 7 / ROL0003 | principle | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/districts (index.js:L7276) |
| 8 / ROL0004 | manager | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/districts (index.js:L7276) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/districts (index.js:L7276) |
| 1 / ROL0001 | admin | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/districts (index.js:L7294) |
| 2 / ROL0002 | teacher | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/districts (index.js:L7294) |
| 7 / ROL0003 | principle | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/districts (index.js:L7294) |
| 8 / ROL0004 | manager | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/districts (index.js:L7294) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/districts (index.js:L7294) |
| 1 / ROL0001 | admin | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/districts/:id (index.js:L7336) |
| 2 / ROL0002 | teacher | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/districts/:id (index.js:L7336) |
| 7 / ROL0003 | principle | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/districts/:id (index.js:L7336) |
| 8 / ROL0004 | manager | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/districts/:id (index.js:L7336) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/districts/:id (index.js:L7336) |
| 1 / ROL0001 | admin | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/districts/:id (index.js:L7381) |
| 2 / ROL0002 | teacher | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/districts/:id (index.js:L7381) |
| 7 / ROL0003 | principle | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/districts/:id (index.js:L7381) |
| 8 / ROL0004 | manager | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/districts/:id (index.js:L7381) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/districts/:id (index.js:L7381) |
| 1 / ROL0001 | admin | Unmapped (path family: `school-profile`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/school-profile (index.js:L7409) |
| 2 / ROL0002 | teacher | Unmapped (path family: `school-profile`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/school-profile (index.js:L7409) |
| 7 / ROL0003 | principle | Unmapped (path family: `school-profile`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/school-profile (index.js:L7409) |
| 8 / ROL0004 | manager | Unmapped (path family: `school-profile`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/school-profile (index.js:L7409) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `school-profile`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/school-profile (index.js:L7409) |
| 1 / ROL0001 | admin | Unmapped (path family: `school-profile`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/school-profile (index.js:L7462) |
| 2 / ROL0002 | teacher | Unmapped (path family: `school-profile`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/school-profile (index.js:L7462) |
| 7 / ROL0003 | principle | Unmapped (path family: `school-profile`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/school-profile (index.js:L7462) |
| 8 / ROL0004 | manager | Unmapped (path family: `school-profile`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/school-profile (index.js:L7462) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `school-profile`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/school-profile (index.js:L7462) |
| 1 / ROL0001 | admin | Unmapped (path family: `roles`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/roles (index.js:L7675) |
| 2 / ROL0002 | teacher | Unmapped (path family: `roles`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/roles (index.js:L7675) |
| 7 / ROL0003 | principle | Unmapped (path family: `roles`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/roles (index.js:L7675) |
| 8 / ROL0004 | manager | Unmapped (path family: `roles`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/roles (index.js:L7675) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `roles`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/roles (index.js:L7675) |
| 1 / ROL0001 | admin | Unmapped (path family: `roles`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/roles (index.js:L7693) |
| 2 / ROL0002 | teacher | Unmapped (path family: `roles`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/roles (index.js:L7693) |
| 7 / ROL0003 | principle | Unmapped (path family: `roles`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/roles (index.js:L7693) |
| 8 / ROL0004 | manager | Unmapped (path family: `roles`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/roles (index.js:L7693) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `roles`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/roles (index.js:L7693) |
| 1 / ROL0001 | admin | Unmapped (path family: `roles`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/roles/:id (index.js:L7744) |
| 2 / ROL0002 | teacher | Unmapped (path family: `roles`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/roles/:id (index.js:L7744) |
| 7 / ROL0003 | principle | Unmapped (path family: `roles`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/roles/:id (index.js:L7744) |
| 8 / ROL0004 | manager | Unmapped (path family: `roles`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/roles/:id (index.js:L7744) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `roles`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/roles/:id (index.js:L7744) |
| 1 / ROL0001 | admin | Unmapped (path family: `roles`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/roles/:id (index.js:L7787) |
| 2 / ROL0002 | teacher | Unmapped (path family: `roles`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/roles/:id (index.js:L7787) |
| 7 / ROL0003 | principle | Unmapped (path family: `roles`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/roles/:id (index.js:L7787) |
| 8 / ROL0004 | manager | Unmapped (path family: `roles`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/roles/:id (index.js:L7787) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `roles`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/roles/:id (index.js:L7787) |
| 1 / ROL0001 | admin | Unmapped (path family: `login`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/login (index.js:L7834) |
| 2 / ROL0002 | teacher | Unmapped (path family: `login`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/login (index.js:L7834) |
| 7 / ROL0003 | principle | Unmapped (path family: `login`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/login (index.js:L7834) |
| 8 / ROL0004 | manager | Unmapped (path family: `login`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/login (index.js:L7834) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `login`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/login (index.js:L7834) |
| 1 / ROL0001 | admin | Unmapped (path family: `login`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/login (index.js:L7853) |
| 2 / ROL0002 | teacher | Unmapped (path family: `login`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/login (index.js:L7853) |
| 7 / ROL0003 | principle | Unmapped (path family: `login`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/login (index.js:L7853) |
| 8 / ROL0004 | manager | Unmapped (path family: `login`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/login (index.js:L7853) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `login`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/login (index.js:L7853) |
| 1 / ROL0001 | admin | Unmapped (path family: `login`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/login/:id (index.js:L7907) |
| 2 / ROL0002 | teacher | Unmapped (path family: `login`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/login/:id (index.js:L7907) |
| 7 / ROL0003 | principle | Unmapped (path family: `login`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/login/:id (index.js:L7907) |
| 8 / ROL0004 | manager | Unmapped (path family: `login`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/login/:id (index.js:L7907) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `login`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/login/:id (index.js:L7907) |
| 1 / ROL0001 | admin | Unmapped (path family: `login`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/login/:id (index.js:L7966) |
| 2 / ROL0002 | teacher | Unmapped (path family: `login`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/login/:id (index.js:L7966) |
| 7 / ROL0003 | principle | Unmapped (path family: `login`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/login/:id (index.js:L7966) |
| 8 / ROL0004 | manager | Unmapped (path family: `login`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/login/:id (index.js:L7966) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `login`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/login/:id (index.js:L7966) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-departments (index.js:L7996) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-departments (index.js:L7996) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-departments (index.js:L7996) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-departments (index.js:L7996) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-departments (index.js:L7996) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-departments/:id (index.js:L8014) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-departments/:id (index.js:L8014) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-departments/:id (index.js:L8014) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-departments/:id (index.js:L8014) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-departments/:id (index.js:L8014) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-departments (index.js:L8033) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-departments (index.js:L8033) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-departments (index.js:L8033) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-departments (index.js:L8033) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-departments (index.js:L8033) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff-departments/:id (index.js:L8111) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff-departments/:id (index.js:L8111) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff-departments/:id (index.js:L8111) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff-departments/:id (index.js:L8111) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff-departments/:id (index.js:L8111) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-departments/:id (index.js:L8152) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-departments/:id (index.js:L8152) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-departments/:id (index.js:L8152) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-departments/:id (index.js:L8152) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-departments/:id (index.js:L8152) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-designations (index.js:L8199) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-designations (index.js:L8199) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-designations (index.js:L8199) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-designations (index.js:L8199) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-designations (index.js:L8199) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-designations/:id (index.js:L8217) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-designations/:id (index.js:L8217) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-designations/:id (index.js:L8217) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-designations/:id (index.js:L8217) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-designations/:id (index.js:L8217) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-designations (index.js:L8236) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-designations (index.js:L8236) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-designations (index.js:L8236) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-designations (index.js:L8236) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-designations (index.js:L8236) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff-designations/:id (index.js:L8313) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff-designations/:id (index.js:L8313) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff-designations/:id (index.js:L8313) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff-designations/:id (index.js:L8313) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff-designations/:id (index.js:L8313) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-designations/:id (index.js:L8354) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-designations/:id (index.js:L8354) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-designations/:id (index.js:L8354) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-designations/:id (index.js:L8354) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-designations/:id (index.js:L8354) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-document-types (index.js:L8400) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-document-types (index.js:L8400) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-document-types (index.js:L8400) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-document-types (index.js:L8400) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-document-types (index.js:L8400) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-document-types/:id (index.js:L8418) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-document-types/:id (index.js:L8418) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-document-types/:id (index.js:L8418) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-document-types/:id (index.js:L8418) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-document-types/:id (index.js:L8418) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-document-types (index.js:L8437) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-document-types (index.js:L8437) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-document-types (index.js:L8437) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-document-types (index.js:L8437) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-document-types (index.js:L8437) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff-document-types/:id (index.js:L8515) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff-document-types/:id (index.js:L8515) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff-document-types/:id (index.js:L8515) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff-document-types/:id (index.js:L8515) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff-document-types/:id (index.js:L8515) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-document-types/:id (index.js:L8558) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-document-types/:id (index.js:L8558) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-document-types/:id (index.js:L8558) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-document-types/:id (index.js:L8558) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-document-types/:id (index.js:L8558) |
| 1 / ROL0001 | admin | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/districts/by-state/:stateId (index.js:L8605) |
| 2 / ROL0002 | teacher | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/districts/by-state/:stateId (index.js:L8605) |
| 7 / ROL0003 | principle | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/districts/by-state/:stateId (index.js:L8605) |
| 8 / ROL0004 | manager | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/districts/by-state/:stateId (index.js:L8605) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `districts`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/districts/by-state/:stateId (index.js:L8605) |
| 1 / ROL0001 | admin | Unmapped (path family: `login`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/login/authenticate (index.js:L8623) |
| 2 / ROL0002 | teacher | Unmapped (path family: `login`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/login/authenticate (index.js:L8623) |
| 7 / ROL0003 | principle | Unmapped (path family: `login`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/login/authenticate (index.js:L8623) |
| 8 / ROL0004 | manager | Unmapped (path family: `login`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/login/authenticate (index.js:L8623) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `login`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/login/authenticate (index.js:L8623) |
| 1 / ROL0001 | admin | Unmapped (path family: `generate-staff-ids`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/generate-staff-ids (index.js:L8753) |
| 2 / ROL0002 | teacher | Unmapped (path family: `generate-staff-ids`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/generate-staff-ids (index.js:L8753) |
| 7 / ROL0003 | principle | Unmapped (path family: `generate-staff-ids`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/generate-staff-ids (index.js:L8753) |
| 8 / ROL0004 | manager | Unmapped (path family: `generate-staff-ids`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/generate-staff-ids (index.js:L8753) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `generate-staff-ids`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/generate-staff-ids (index.js:L8753) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-document`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-document/:id (index.js:L8796) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-document`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-document/:id (index.js:L8796) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-document`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-document/:id (index.js:L8796) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-document`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-document/:id (index.js:L8796) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-document`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-document/:id (index.js:L8796) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-attendance`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-attendance (index.js:L8885) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-attendance`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-attendance (index.js:L8885) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-attendance`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-attendance (index.js:L8885) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-attendance`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-attendance (index.js:L8885) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-attendance`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-attendance (index.js:L8885) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-attendance`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-attendance/save (index.js:L8922) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-attendance`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-attendance/save (index.js:L8922) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-attendance`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-attendance/save (index.js:L8922) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-attendance`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-attendance/save (index.js:L8922) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-attendance`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-attendance/save (index.js:L8922) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-attendance-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-attendance-report (index.js:L9055) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-attendance-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-attendance-report (index.js:L9055) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-attendance-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-attendance-report (index.js:L9055) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-attendance-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-attendance-report (index.js:L9055) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-attendance-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-attendance-report (index.js:L9055) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-attendance-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-attendance-summary (index.js:L9114) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-attendance-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-attendance-summary (index.js:L9114) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-attendance-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-attendance-summary (index.js:L9114) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-attendance-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-attendance-summary (index.js:L9114) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-attendance-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-attendance-summary (index.js:L9114) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-holidays (index.js:L9308) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-holidays (index.js:L9308) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-holidays (index.js:L9308) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-holidays (index.js:L9308) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-holidays (index.js:L9308) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-holiday`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-holiday (index.js:L9374) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-holiday`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-holiday (index.js:L9374) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-holiday`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-holiday (index.js:L9374) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-holiday`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-holiday (index.js:L9374) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-holiday`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-holiday (index.js:L9374) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-holiday`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-holiday/save (index.js:L9425) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-holiday`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-holiday/save (index.js:L9425) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-holiday`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-holiday/save (index.js:L9425) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-holiday`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-holiday/save (index.js:L9425) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-holiday`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-holiday/save (index.js:L9425) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-holiday`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-holiday/:id (index.js:L9619) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-holiday`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-holiday/:id (index.js:L9619) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-holiday`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-holiday/:id (index.js:L9619) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-holiday`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-holiday/:id (index.js:L9619) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-holiday`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-holiday/:id (index.js:L9619) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-salaries`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-salaries (index.js:L9688) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-salaries`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-salaries (index.js:L9688) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-salaries`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-salaries (index.js:L9688) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-salaries`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-salaries (index.js:L9688) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-salaries`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-salaries (index.js:L9688) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-salary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-salary (index.js:L9720) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-salary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-salary (index.js:L9720) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-salary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-salary (index.js:L9720) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-salary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-salary (index.js:L9720) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-salary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-salary (index.js:L9720) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-salary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-salary/save (index.js:L9745) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-salary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-salary/save (index.js:L9745) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-salary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-salary/save (index.js:L9745) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-salary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-salary/save (index.js:L9745) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-salary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-salary/save (index.js:L9745) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-salary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-salary/:id (index.js:L9886) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-salary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-salary/:id (index.js:L9886) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-salary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-salary/:id (index.js:L9886) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-salary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-salary/:id (index.js:L9886) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-salary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-salary/:id (index.js:L9886) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-payments (index.js:L9941) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-payments (index.js:L9941) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-payments (index.js:L9941) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-payments (index.js:L9941) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-payments (index.js:L9941) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-payments (index.js:L9974) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-payments (index.js:L9974) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-payments (index.js:L9974) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-payments (index.js:L9974) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-payments (index.js:L9974) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff-payments/:id (index.js:L10026) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff-payments/:id (index.js:L10026) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff-payments/:id (index.js:L10026) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff-payments/:id (index.js:L10026) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff-payments/:id (index.js:L10026) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-payments/:id (index.js:L10099) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-payments/:id (index.js:L10099) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-payments/:id (index.js:L10099) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-payments/:id (index.js:L10099) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-payments/:id (index.js:L10099) |
| 1 / ROL0001 | admin | Unmapped (path family: `save-bulk-months-payment`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-bulk-months-payment (index.js:L10147) |
| 2 / ROL0002 | teacher | Unmapped (path family: `save-bulk-months-payment`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-bulk-months-payment (index.js:L10147) |
| 7 / ROL0003 | principle | Unmapped (path family: `save-bulk-months-payment`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-bulk-months-payment (index.js:L10147) |
| 8 / ROL0004 | manager | Unmapped (path family: `save-bulk-months-payment`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-bulk-months-payment (index.js:L10147) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `save-bulk-months-payment`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-bulk-months-payment (index.js:L10147) |
| 1 / ROL0001 | admin | Unmapped (path family: `student-advance-check`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-advance-check/:student_id (index.js:L10525) |
| 2 / ROL0002 | teacher | Unmapped (path family: `student-advance-check`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-advance-check/:student_id (index.js:L10525) |
| 7 / ROL0003 | principle | Unmapped (path family: `student-advance-check`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-advance-check/:student_id (index.js:L10525) |
| 8 / ROL0004 | manager | Unmapped (path family: `student-advance-check`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-advance-check/:student_id (index.js:L10525) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `student-advance-check`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-advance-check/:student_id (index.js:L10525) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-salary-payment-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-salary-payment-report (index.js:L10580) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-salary-payment-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-salary-payment-report (index.js:L10580) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-salary-payment-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-salary-payment-report (index.js:L10580) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-salary-payment-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-salary-payment-report (index.js:L10580) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-salary-payment-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-salary-payment-report (index.js:L10580) |
| 1 / ROL0001 | admin | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/subjects (index.js:L10768) |
| 2 / ROL0002 | teacher | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/subjects (index.js:L10768) |
| 7 / ROL0003 | principle | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/subjects (index.js:L10768) |
| 8 / ROL0004 | manager | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/subjects (index.js:L10768) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/subjects (index.js:L10768) |
| 1 / ROL0001 | admin | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/subjects/:id (index.js:L10792) |
| 2 / ROL0002 | teacher | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/subjects/:id (index.js:L10792) |
| 7 / ROL0003 | principle | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/subjects/:id (index.js:L10792) |
| 8 / ROL0004 | manager | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/subjects/:id (index.js:L10792) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/subjects/:id (index.js:L10792) |
| 1 / ROL0001 | admin | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/subjects/by-department/:department_id (index.js:L10826) |
| 2 / ROL0002 | teacher | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/subjects/by-department/:department_id (index.js:L10826) |
| 7 / ROL0003 | principle | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/subjects/by-department/:department_id (index.js:L10826) |
| 8 / ROL0004 | manager | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/subjects/by-department/:department_id (index.js:L10826) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/subjects/by-department/:department_id (index.js:L10826) |
| 1 / ROL0001 | admin | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/subjects (index.js:L10847) |
| 2 / ROL0002 | teacher | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/subjects (index.js:L10847) |
| 7 / ROL0003 | principle | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/subjects (index.js:L10847) |
| 8 / ROL0004 | manager | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/subjects (index.js:L10847) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/subjects (index.js:L10847) |
| 1 / ROL0001 | admin | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/subjects/:id (index.js:L10919) |
| 2 / ROL0002 | teacher | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/subjects/:id (index.js:L10919) |
| 7 / ROL0003 | principle | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/subjects/:id (index.js:L10919) |
| 8 / ROL0004 | manager | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/subjects/:id (index.js:L10919) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/subjects/:id (index.js:L10919) |
| 1 / ROL0001 | admin | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/subjects/:id (index.js:L10987) |
| 2 / ROL0002 | teacher | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/subjects/:id (index.js:L10987) |
| 7 / ROL0003 | principle | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/subjects/:id (index.js:L10987) |
| 8 / ROL0004 | manager | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/subjects/:id (index.js:L10987) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/subjects/:id (index.js:L10987) |
| 1 / ROL0001 | admin | Unmapped (path family: `subjects-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/subjects-summary (index.js:L11061) |
| 2 / ROL0002 | teacher | Unmapped (path family: `subjects-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/subjects-summary (index.js:L11061) |
| 7 / ROL0003 | principle | Unmapped (path family: `subjects-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/subjects-summary (index.js:L11061) |
| 8 / ROL0004 | manager | Unmapped (path family: `subjects-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/subjects-summary (index.js:L11061) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `subjects-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/subjects-summary (index.js:L11061) |
| 1 / ROL0001 | admin | Unmapped (path family: `teacher-class-assignments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/teacher-class-assignments (index.js:L11119) |
| 2 / ROL0002 | teacher | Unmapped (path family: `teacher-class-assignments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/teacher-class-assignments (index.js:L11119) |
| 7 / ROL0003 | principle | Unmapped (path family: `teacher-class-assignments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/teacher-class-assignments (index.js:L11119) |
| 8 / ROL0004 | manager | Unmapped (path family: `teacher-class-assignments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/teacher-class-assignments (index.js:L11119) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `teacher-class-assignments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/teacher-class-assignments (index.js:L11119) |
| 1 / ROL0001 | admin | Unmapped (path family: `teacher-class-assign`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/teacher-class-assign/save (index.js:L11186) |
| 2 / ROL0002 | teacher | Unmapped (path family: `teacher-class-assign`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/teacher-class-assign/save (index.js:L11186) |
| 7 / ROL0003 | principle | Unmapped (path family: `teacher-class-assign`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/teacher-class-assign/save (index.js:L11186) |
| 8 / ROL0004 | manager | Unmapped (path family: `teacher-class-assign`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/teacher-class-assign/save (index.js:L11186) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `teacher-class-assign`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/teacher-class-assign/save (index.js:L11186) |
| 1 / ROL0001 | admin | Unmapped (path family: `teacher-class-assign`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/teacher-class-assign/:id (index.js:L11354) |
| 2 / ROL0002 | teacher | Unmapped (path family: `teacher-class-assign`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/teacher-class-assign/:id (index.js:L11354) |
| 7 / ROL0003 | principle | Unmapped (path family: `teacher-class-assign`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/teacher-class-assign/:id (index.js:L11354) |
| 8 / ROL0004 | manager | Unmapped (path family: `teacher-class-assign`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/teacher-class-assign/:id (index.js:L11354) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `teacher-class-assign`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/teacher-class-assign/:id (index.js:L11354) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-rooms`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-rooms (index.js:L11432) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-rooms`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-rooms (index.js:L11432) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-rooms`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-rooms (index.js:L11432) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-rooms`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-rooms (index.js:L11432) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-rooms`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-rooms (index.js:L11432) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-rooms`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-rooms/:id (index.js:L11483) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-rooms`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-rooms/:id (index.js:L11483) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-rooms`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-rooms/:id (index.js:L11483) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-rooms`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-rooms/:id (index.js:L11483) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-rooms`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-rooms/:id (index.js:L11483) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-rooms`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/class-rooms (index.js:L11539) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-rooms`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/class-rooms (index.js:L11539) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-rooms`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/class-rooms (index.js:L11539) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-rooms`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/class-rooms (index.js:L11539) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-rooms`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/class-rooms (index.js:L11539) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-rooms`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/class-rooms/:id (index.js:L11626) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-rooms`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/class-rooms/:id (index.js:L11626) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-rooms`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/class-rooms/:id (index.js:L11626) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-rooms`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/class-rooms/:id (index.js:L11626) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-rooms`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/class-rooms/:id (index.js:L11626) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-rooms`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/class-rooms/:id (index.js:L11723) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-rooms`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/class-rooms/:id (index.js:L11723) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-rooms`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/class-rooms/:id (index.js:L11723) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-rooms`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/class-rooms/:id (index.js:L11723) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-rooms`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/class-rooms/:id (index.js:L11723) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-rooms-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-rooms-summary (index.js:L11793) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-rooms-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-rooms-summary (index.js:L11793) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-rooms-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-rooms-summary (index.js:L11793) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-rooms-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-rooms-summary (index.js:L11793) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-rooms-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-rooms-summary (index.js:L11793) |
| 1 / ROL0001 | admin | Unmapped (path family: `periods`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/periods (index.js:L11844) |
| 2 / ROL0002 | teacher | Unmapped (path family: `periods`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/periods (index.js:L11844) |
| 7 / ROL0003 | principle | Unmapped (path family: `periods`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/periods (index.js:L11844) |
| 8 / ROL0004 | manager | Unmapped (path family: `periods`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/periods (index.js:L11844) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `periods`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/periods (index.js:L11844) |
| 1 / ROL0001 | admin | Unmapped (path family: `periods`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/periods (index.js:L11862) |
| 2 / ROL0002 | teacher | Unmapped (path family: `periods`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/periods (index.js:L11862) |
| 7 / ROL0003 | principle | Unmapped (path family: `periods`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/periods (index.js:L11862) |
| 8 / ROL0004 | manager | Unmapped (path family: `periods`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/periods (index.js:L11862) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `periods`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/periods (index.js:L11862) |
| 1 / ROL0001 | admin | Unmapped (path family: `periods`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/periods/:id (index.js:L11914) |
| 2 / ROL0002 | teacher | Unmapped (path family: `periods`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/periods/:id (index.js:L11914) |
| 7 / ROL0003 | principle | Unmapped (path family: `periods`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/periods/:id (index.js:L11914) |
| 8 / ROL0004 | manager | Unmapped (path family: `periods`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/periods/:id (index.js:L11914) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `periods`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/periods/:id (index.js:L11914) |
| 1 / ROL0001 | admin | Unmapped (path family: `periods`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/periods/:id (index.js:L11957) |
| 2 / ROL0002 | teacher | Unmapped (path family: `periods`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/periods/:id (index.js:L11957) |
| 7 / ROL0003 | principle | Unmapped (path family: `periods`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/periods/:id (index.js:L11957) |
| 8 / ROL0004 | manager | Unmapped (path family: `periods`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/periods/:id (index.js:L11957) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `periods`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/periods/:id (index.js:L11957) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-timetable (index.js:L12010) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-timetable (index.js:L12010) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-timetable (index.js:L12010) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-timetable (index.js:L12010) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-timetable (index.js:L12010) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-timetable/:id (index.js:L12031) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-timetable/:id (index.js:L12031) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-timetable/:id (index.js:L12031) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-timetable/:id (index.js:L12031) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-timetable/:id (index.js:L12031) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/class-timetable/save (index.js:L12053) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/class-timetable/save (index.js:L12053) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/class-timetable/save (index.js:L12053) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/class-timetable/save (index.js:L12053) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/class-timetable/save (index.js:L12053) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/class-timetable/:id (index.js:L12200) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/class-timetable/:id (index.js:L12200) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/class-timetable/:id (index.js:L12200) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/class-timetable/:id (index.js:L12200) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/class-timetable/:id (index.js:L12200) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-timetable/by-class/:class_id (index.js:L12230) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-timetable/by-class/:class_id (index.js:L12230) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-timetable/by-class/:class_id (index.js:L12230) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-timetable/by-class/:class_id (index.js:L12230) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-timetable/by-class/:class_id (index.js:L12230) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-timetable/by-teacher/:employee_id (index.js:L12257) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-timetable/by-teacher/:employee_id (index.js:L12257) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-timetable/by-teacher/:employee_id (index.js:L12257) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-timetable/by-teacher/:employee_id (index.js:L12257) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-timetable/by-teacher/:employee_id (index.js:L12257) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-timetable/by-day/:day_name (index.js:L12284) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-timetable/by-day/:day_name (index.js:L12284) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-timetable/by-day/:day_name (index.js:L12284) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-timetable/by-day/:day_name (index.js:L12284) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-timetable`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-timetable/by-day/:day_name (index.js:L12284) |
| 1 / ROL0001 | admin | Unmapped (path family: `students-for-attendance`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/students-for-attendance (index.js:L12319) |
| 2 / ROL0002 | teacher | Unmapped (path family: `students-for-attendance`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/students-for-attendance (index.js:L12319) |
| 7 / ROL0003 | principle | Unmapped (path family: `students-for-attendance`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/students-for-attendance (index.js:L12319) |
| 8 / ROL0004 | manager | Unmapped (path family: `students-for-attendance`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/students-for-attendance (index.js:L12319) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `students-for-attendance`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/students-for-attendance (index.js:L12319) |
| 1 / ROL0001 | admin | Unmapped (path family: `student-attendance-by-date`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-attendance-by-date (index.js:L12351) |
| 2 / ROL0002 | teacher | Unmapped (path family: `student-attendance-by-date`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-attendance-by-date (index.js:L12351) |
| 7 / ROL0003 | principle | Unmapped (path family: `student-attendance-by-date`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-attendance-by-date (index.js:L12351) |
| 8 / ROL0004 | manager | Unmapped (path family: `student-attendance-by-date`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-attendance-by-date (index.js:L12351) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `student-attendance-by-date`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-attendance-by-date (index.js:L12351) |
| 1 / ROL0001 | admin | Unmapped (path family: `student-attendance`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/student-attendance/save (index.js:L12387) |
| 2 / ROL0002 | teacher | Unmapped (path family: `student-attendance`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/student-attendance/save (index.js:L12387) |
| 7 / ROL0003 | principle | Unmapped (path family: `student-attendance`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/student-attendance/save (index.js:L12387) |
| 8 / ROL0004 | manager | Unmapped (path family: `student-attendance`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/student-attendance/save (index.js:L12387) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `student-attendance`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/student-attendance/save (index.js:L12387) |
| 1 / ROL0001 | admin | Unmapped (path family: `teacher-attendance-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/teacher-attendance-classes (index.js:L12487) |
| 2 / ROL0002 | teacher | Unmapped (path family: `teacher-attendance-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/teacher-attendance-classes (index.js:L12487) |
| 7 / ROL0003 | principle | Unmapped (path family: `teacher-attendance-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/teacher-attendance-classes (index.js:L12487) |
| 8 / ROL0004 | manager | Unmapped (path family: `teacher-attendance-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/teacher-attendance-classes (index.js:L12487) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `teacher-attendance-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/teacher-attendance-classes (index.js:L12487) |
| 1 / ROL0001 | admin | Unmapped (path family: `attendance-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-summary (index.js:L12574) |
| 2 / ROL0002 | teacher | Unmapped (path family: `attendance-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-summary (index.js:L12574) |
| 7 / ROL0003 | principle | Unmapped (path family: `attendance-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-summary (index.js:L12574) |
| 8 / ROL0004 | manager | Unmapped (path family: `attendance-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-summary (index.js:L12574) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `attendance-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-summary (index.js:L12574) |
| 1 / ROL0001 | admin | Unmapped (path family: `teacher-assigned-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/teacher-assigned-classes (index.js:L12613) |
| 2 / ROL0002 | teacher | Unmapped (path family: `teacher-assigned-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/teacher-assigned-classes (index.js:L12613) |
| 7 / ROL0003 | principle | Unmapped (path family: `teacher-assigned-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/teacher-assigned-classes (index.js:L12613) |
| 8 / ROL0004 | manager | Unmapped (path family: `teacher-assigned-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/teacher-assigned-classes (index.js:L12613) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `teacher-assigned-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/teacher-assigned-classes (index.js:L12613) |
| 1 / ROL0001 | admin | Unmapped (path family: `attendance-students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-students (index.js:L12647) |
| 2 / ROL0002 | teacher | Unmapped (path family: `attendance-students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-students (index.js:L12647) |
| 7 / ROL0003 | principle | Unmapped (path family: `attendance-students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-students (index.js:L12647) |
| 8 / ROL0004 | manager | Unmapped (path family: `attendance-students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-students (index.js:L12647) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `attendance-students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-students (index.js:L12647) |
| 1 / ROL0001 | admin | Unmapped (path family: `attendance-by-date`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-by-date (index.js:L12684) |
| 2 / ROL0002 | teacher | Unmapped (path family: `attendance-by-date`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-by-date (index.js:L12684) |
| 7 / ROL0003 | principle | Unmapped (path family: `attendance-by-date`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-by-date (index.js:L12684) |
| 8 / ROL0004 | manager | Unmapped (path family: `attendance-by-date`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-by-date (index.js:L12684) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `attendance-by-date`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-by-date (index.js:L12684) |
| 1 / ROL0001 | admin | Unmapped (path family: `save-attendance`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-attendance (index.js:L12709) |
| 2 / ROL0002 | teacher | Unmapped (path family: `save-attendance`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-attendance (index.js:L12709) |
| 7 / ROL0003 | principle | Unmapped (path family: `save-attendance`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-attendance (index.js:L12709) |
| 8 / ROL0004 | manager | Unmapped (path family: `save-attendance`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-attendance (index.js:L12709) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `save-attendance`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-attendance (index.js:L12709) |
| 1 / ROL0001 | admin | Unmapped (path family: `all-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/all-classes (index.js:L12800) |
| 2 / ROL0002 | teacher | Unmapped (path family: `all-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/all-classes (index.js:L12800) |
| 7 / ROL0003 | principle | Unmapped (path family: `all-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/all-classes (index.js:L12800) |
| 8 / ROL0004 | manager | Unmapped (path family: `all-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/all-classes (index.js:L12800) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `all-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/all-classes (index.js:L12800) |
| 1 / ROL0001 | admin | Unmapped (path family: `attendance-by-date-session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-by-date-session (index.js:L12827) |
| 2 / ROL0002 | teacher | Unmapped (path family: `attendance-by-date-session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-by-date-session (index.js:L12827) |
| 7 / ROL0003 | principle | Unmapped (path family: `attendance-by-date-session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-by-date-session (index.js:L12827) |
| 8 / ROL0004 | manager | Unmapped (path family: `attendance-by-date-session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-by-date-session (index.js:L12827) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `attendance-by-date-session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-by-date-session (index.js:L12827) |
| 1 / ROL0001 | admin | Unmapped (path family: `save-attendance-session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-attendance-session (index.js:L12868) |
| 2 / ROL0002 | teacher | Unmapped (path family: `save-attendance-session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-attendance-session (index.js:L12868) |
| 7 / ROL0003 | principle | Unmapped (path family: `save-attendance-session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-attendance-session (index.js:L12868) |
| 8 / ROL0004 | manager | Unmapped (path family: `save-attendance-session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-attendance-session (index.js:L12868) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `save-attendance-session`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-attendance-session (index.js:L12868) |
| 1 / ROL0001 | admin | Unmapped (path family: `admin-attendance-students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admin-attendance-students (index.js:L12991) |
| 2 / ROL0002 | teacher | Unmapped (path family: `admin-attendance-students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admin-attendance-students (index.js:L12991) |
| 7 / ROL0003 | principle | Unmapped (path family: `admin-attendance-students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admin-attendance-students (index.js:L12991) |
| 8 / ROL0004 | manager | Unmapped (path family: `admin-attendance-students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admin-attendance-students (index.js:L12991) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `admin-attendance-students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admin-attendance-students (index.js:L12991) |
| 1 / ROL0001 | admin | Unmapped (path family: `attendance-report-day`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-report-day (index.js:L13051) |
| 2 / ROL0002 | teacher | Unmapped (path family: `attendance-report-day`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-report-day (index.js:L13051) |
| 7 / ROL0003 | principle | Unmapped (path family: `attendance-report-day`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-report-day (index.js:L13051) |
| 8 / ROL0004 | manager | Unmapped (path family: `attendance-report-day`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-report-day (index.js:L13051) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `attendance-report-day`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-report-day (index.js:L13051) |
| 1 / ROL0001 | admin | Unmapped (path family: `attendance-report-month`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-report-month (index.js:L13128) |
| 2 / ROL0002 | teacher | Unmapped (path family: `attendance-report-month`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-report-month (index.js:L13128) |
| 7 / ROL0003 | principle | Unmapped (path family: `attendance-report-month`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-report-month (index.js:L13128) |
| 8 / ROL0004 | manager | Unmapped (path family: `attendance-report-month`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-report-month (index.js:L13128) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `attendance-report-month`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-report-month (index.js:L13128) |
| 1 / ROL0001 | admin | Unmapped (path family: `attendance-report-year`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-report-year (index.js:L13187) |
| 2 / ROL0002 | teacher | Unmapped (path family: `attendance-report-year`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-report-year (index.js:L13187) |
| 7 / ROL0003 | principle | Unmapped (path family: `attendance-report-year`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-report-year (index.js:L13187) |
| 8 / ROL0004 | manager | Unmapped (path family: `attendance-report-year`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-report-year (index.js:L13187) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `attendance-report-year`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-report-year (index.js:L13187) |
| 1 / ROL0001 | admin | Unmapped (path family: `attendance-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-years (index.js:L13259) |
| 2 / ROL0002 | teacher | Unmapped (path family: `attendance-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-years (index.js:L13259) |
| 7 / ROL0003 | principle | Unmapped (path family: `attendance-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-years (index.js:L13259) |
| 8 / ROL0004 | manager | Unmapped (path family: `attendance-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-years (index.js:L13259) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `attendance-years`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-years (index.js:L13259) |
| 1 / ROL0001 | admin | Unmapped (path family: `attendance-months`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-months (index.js:L13272) |
| 2 / ROL0002 | teacher | Unmapped (path family: `attendance-months`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-months (index.js:L13272) |
| 7 / ROL0003 | principle | Unmapped (path family: `attendance-months`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-months (index.js:L13272) |
| 8 / ROL0004 | manager | Unmapped (path family: `attendance-months`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-months (index.js:L13272) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `attendance-months`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-months (index.js:L13272) |
| 1 / ROL0001 | admin | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-structures (index.js:L13302) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-structures (index.js:L13302) |
| 7 / ROL0003 | principle | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-structures (index.js:L13302) |
| 8 / ROL0004 | manager | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-structures (index.js:L13302) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-structures (index.js:L13302) |
| 1 / ROL0001 | admin | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-structures/by-class/:class_id (index.js:L13353) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-structures/by-class/:class_id (index.js:L13353) |
| 7 / ROL0003 | principle | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-structures/by-class/:class_id (index.js:L13353) |
| 8 / ROL0004 | manager | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-structures/by-class/:class_id (index.js:L13353) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-structures/by-class/:class_id (index.js:L13353) |
| 1 / ROL0001 | admin | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-structures/:id (index.js:L13395) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-structures/:id (index.js:L13395) |
| 7 / ROL0003 | principle | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-structures/:id (index.js:L13395) |
| 8 / ROL0004 | manager | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-structures/:id (index.js:L13395) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-structures/:id (index.js:L13395) |
| 1 / ROL0001 | admin | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/fee-structures (index.js:L13436) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/fee-structures (index.js:L13436) |
| 7 / ROL0003 | principle | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/fee-structures (index.js:L13436) |
| 8 / ROL0004 | manager | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/fee-structures (index.js:L13436) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/fee-structures (index.js:L13436) |
| 1 / ROL0001 | admin | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/fee-structures/:id (index.js:L13529) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/fee-structures/:id (index.js:L13529) |
| 7 / ROL0003 | principle | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/fee-structures/:id (index.js:L13529) |
| 8 / ROL0004 | manager | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/fee-structures/:id (index.js:L13529) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/fee-structures/:id (index.js:L13529) |
| 1 / ROL0001 | admin | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/fee-structures/:id (index.js:L13599) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/fee-structures/:id (index.js:L13599) |
| 7 / ROL0003 | principle | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/fee-structures/:id (index.js:L13599) |
| 8 / ROL0004 | manager | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/fee-structures/:id (index.js:L13599) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fee-structures`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/fee-structures/:id (index.js:L13599) |
| 1 / ROL0001 | admin | Unmapped (path family: `fee-structures-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-structures-summary (index.js:L13642) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fee-structures-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-structures-summary (index.js:L13642) |
| 7 / ROL0003 | principle | Unmapped (path family: `fee-structures-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-structures-summary (index.js:L13642) |
| 8 / ROL0004 | manager | Unmapped (path family: `fee-structures-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-structures-summary (index.js:L13642) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fee-structures-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-structures-summary (index.js:L13642) |
| 1 / ROL0001 | admin | Unmapped (path family: `payment-methods`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/payment-methods (index.js:L13678) |
| 2 / ROL0002 | teacher | Unmapped (path family: `payment-methods`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/payment-methods (index.js:L13678) |
| 7 / ROL0003 | principle | Unmapped (path family: `payment-methods`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/payment-methods (index.js:L13678) |
| 8 / ROL0004 | manager | Unmapped (path family: `payment-methods`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/payment-methods (index.js:L13678) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `payment-methods`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/payment-methods (index.js:L13678) |
| 1 / ROL0001 | admin | Unmapped (path family: `student-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-payments/:student_id (index.js:L13687) |
| 2 / ROL0002 | teacher | Unmapped (path family: `student-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-payments/:student_id (index.js:L13687) |
| 7 / ROL0003 | principle | Unmapped (path family: `student-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-payments/:student_id (index.js:L13687) |
| 8 / ROL0004 | manager | Unmapped (path family: `student-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-payments/:student_id (index.js:L13687) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `student-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-payments/:student_id (index.js:L13687) |
| 1 / ROL0001 | admin | Unmapped (path family: `student-due`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-due/:student_id (index.js:L13697) |
| 2 / ROL0002 | teacher | Unmapped (path family: `student-due`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-due/:student_id (index.js:L13697) |
| 7 / ROL0003 | principle | Unmapped (path family: `student-due`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-due/:student_id (index.js:L13697) |
| 8 / ROL0004 | manager | Unmapped (path family: `student-due`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-due/:student_id (index.js:L13697) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `student-due`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-due/:student_id (index.js:L13697) |
| 1 / ROL0001 | admin | Unmapped (path family: `collect-fee`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/collect-fee (index.js:L13707) |
| 2 / ROL0002 | teacher | Unmapped (path family: `collect-fee`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/collect-fee (index.js:L13707) |
| 7 / ROL0003 | principle | Unmapped (path family: `collect-fee`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/collect-fee (index.js:L13707) |
| 8 / ROL0004 | manager | Unmapped (path family: `collect-fee`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/collect-fee (index.js:L13707) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `collect-fee`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/collect-fee (index.js:L13707) |
| 1 / ROL0001 | admin | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/add-on-fees (index.js:L13789) |
| 2 / ROL0002 | teacher | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/add-on-fees (index.js:L13789) |
| 7 / ROL0003 | principle | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/add-on-fees (index.js:L13789) |
| 8 / ROL0004 | manager | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/add-on-fees (index.js:L13789) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/add-on-fees (index.js:L13789) |
| 1 / ROL0001 | admin | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/add-on-fees/by-class/:class_id (index.js:L13819) |
| 2 / ROL0002 | teacher | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/add-on-fees/by-class/:class_id (index.js:L13819) |
| 7 / ROL0003 | principle | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/add-on-fees/by-class/:class_id (index.js:L13819) |
| 8 / ROL0004 | manager | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/add-on-fees/by-class/:class_id (index.js:L13819) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/add-on-fees/by-class/:class_id (index.js:L13819) |
| 1 / ROL0001 | admin | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/add-on-fees/:id (index.js:L13851) |
| 2 / ROL0002 | teacher | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/add-on-fees/:id (index.js:L13851) |
| 7 / ROL0003 | principle | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/add-on-fees/:id (index.js:L13851) |
| 8 / ROL0004 | manager | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/add-on-fees/:id (index.js:L13851) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/add-on-fees/:id (index.js:L13851) |
| 1 / ROL0001 | admin | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/add-on-fees (index.js:L13879) |
| 2 / ROL0002 | teacher | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/add-on-fees (index.js:L13879) |
| 7 / ROL0003 | principle | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/add-on-fees (index.js:L13879) |
| 8 / ROL0004 | manager | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/add-on-fees (index.js:L13879) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/add-on-fees (index.js:L13879) |
| 1 / ROL0001 | admin | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/add-on-fees/:id (index.js:L13962) |
| 2 / ROL0002 | teacher | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/add-on-fees/:id (index.js:L13962) |
| 7 / ROL0003 | principle | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/add-on-fees/:id (index.js:L13962) |
| 8 / ROL0004 | manager | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/add-on-fees/:id (index.js:L13962) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/add-on-fees/:id (index.js:L13962) |
| 1 / ROL0001 | admin | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/add-on-fees/:id (index.js:L14029) |
| 2 / ROL0002 | teacher | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/add-on-fees/:id (index.js:L14029) |
| 7 / ROL0003 | principle | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/add-on-fees/:id (index.js:L14029) |
| 8 / ROL0004 | manager | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/add-on-fees/:id (index.js:L14029) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/add-on-fees/:id (index.js:L14029) |
| 1 / ROL0001 | admin | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/add-on-fees/by-month/:month (index.js:L14059) |
| 2 / ROL0002 | teacher | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/add-on-fees/by-month/:month (index.js:L14059) |
| 7 / ROL0003 | principle | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/add-on-fees/by-month/:month (index.js:L14059) |
| 8 / ROL0004 | manager | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/add-on-fees/by-month/:month (index.js:L14059) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `add-on-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/add-on-fees/by-month/:month (index.js:L14059) |
| 1 / ROL0001 | admin | Unmapped (path family: `student-payment-by-month`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-payment-by-month (index.js:L14094) |
| 2 / ROL0002 | teacher | Unmapped (path family: `student-payment-by-month`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-payment-by-month (index.js:L14094) |
| 7 / ROL0003 | principle | Unmapped (path family: `student-payment-by-month`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-payment-by-month (index.js:L14094) |
| 8 / ROL0004 | manager | Unmapped (path family: `student-payment-by-month`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-payment-by-month (index.js:L14094) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `student-payment-by-month`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-payment-by-month (index.js:L14094) |
| 1 / ROL0001 | admin | Unmapped (path family: `save-monthly-payment`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-monthly-payment (index.js:L14114) |
| 2 / ROL0002 | teacher | Unmapped (path family: `save-monthly-payment`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-monthly-payment (index.js:L14114) |
| 7 / ROL0003 | principle | Unmapped (path family: `save-monthly-payment`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-monthly-payment (index.js:L14114) |
| 8 / ROL0004 | manager | Unmapped (path family: `save-monthly-payment`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-monthly-payment (index.js:L14114) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `save-monthly-payment`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-monthly-payment (index.js:L14114) |
| 1 / ROL0001 | admin | Unmapped (path family: `students-with-fee`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/students-with-fee (index.js:L14211) |
| 2 / ROL0002 | teacher | Unmapped (path family: `students-with-fee`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/students-with-fee (index.js:L14211) |
| 7 / ROL0003 | principle | Unmapped (path family: `students-with-fee`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/students-with-fee (index.js:L14211) |
| 8 / ROL0004 | manager | Unmapped (path family: `students-with-fee`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/students-with-fee (index.js:L14211) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `students-with-fee`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/students-with-fee (index.js:L14211) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-fee-structure`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-fee-structure (index.js:L14295) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-fee-structure`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-fee-structure (index.js:L14295) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-fee-structure`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-fee-structure (index.js:L14295) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-fee-structure`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-fee-structure (index.js:L14295) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-fee-structure`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-fee-structure (index.js:L14295) |
| 1 / ROL0001 | admin | Unmapped (path family: `student-all-months-fee`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-all-months-fee/:student_id (index.js:L14322) |
| 2 / ROL0002 | teacher | Unmapped (path family: `student-all-months-fee`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-all-months-fee/:student_id (index.js:L14322) |
| 7 / ROL0003 | principle | Unmapped (path family: `student-all-months-fee`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-all-months-fee/:student_id (index.js:L14322) |
| 8 / ROL0004 | manager | Unmapped (path family: `student-all-months-fee`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-all-months-fee/:student_id (index.js:L14322) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `student-all-months-fee`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-all-months-fee/:student_id (index.js:L14322) |
| 1 / ROL0001 | admin | Unmapped (path family: `student-full-payment-history`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-full-payment-history/:student_id (index.js:L14460) |
| 2 / ROL0002 | teacher | Unmapped (path family: `student-full-payment-history`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-full-payment-history/:student_id (index.js:L14460) |
| 7 / ROL0003 | principle | Unmapped (path family: `student-full-payment-history`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-full-payment-history/:student_id (index.js:L14460) |
| 8 / ROL0004 | manager | Unmapped (path family: `student-full-payment-history`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-full-payment-history/:student_id (index.js:L14460) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `student-full-payment-history`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-full-payment-history/:student_id (index.js:L14460) |
| 1 / ROL0001 | admin | Unmapped (path family: `student-payment-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-payment-summary/:student_id (index.js:L14480) |
| 2 / ROL0002 | teacher | Unmapped (path family: `student-payment-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-payment-summary/:student_id (index.js:L14480) |
| 7 / ROL0003 | principle | Unmapped (path family: `student-payment-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-payment-summary/:student_id (index.js:L14480) |
| 8 / ROL0004 | manager | Unmapped (path family: `student-payment-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-payment-summary/:student_id (index.js:L14480) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `student-payment-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-payment-summary/:student_id (index.js:L14480) |
| 1 / ROL0001 | admin | Unmapped (path family: `student-fee-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-fee-summary/:student_id (index.js:L14507) |
| 2 / ROL0002 | teacher | Unmapped (path family: `student-fee-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-fee-summary/:student_id (index.js:L14507) |
| 7 / ROL0003 | principle | Unmapped (path family: `student-fee-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-fee-summary/:student_id (index.js:L14507) |
| 8 / ROL0004 | manager | Unmapped (path family: `student-fee-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-fee-summary/:student_id (index.js:L14507) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `student-fee-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-fee-summary/:student_id (index.js:L14507) |
| 1 / ROL0001 | admin | Unmapped (path family: `receipt`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/receipt/:receipt_number (index.js:L14593) |
| 2 / ROL0002 | teacher | Unmapped (path family: `receipt`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/receipt/:receipt_number (index.js:L14593) |
| 7 / ROL0003 | principle | Unmapped (path family: `receipt`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/receipt/:receipt_number (index.js:L14593) |
| 8 / ROL0004 | manager | Unmapped (path family: `receipt`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/receipt/:receipt_number (index.js:L14593) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `receipt`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/receipt/:receipt_number (index.js:L14593) |
| 1 / ROL0001 | admin | Unmapped (path family: `regular-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/regular-fees (index.js:L14649) |
| 2 / ROL0002 | teacher | Unmapped (path family: `regular-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/regular-fees (index.js:L14649) |
| 7 / ROL0003 | principle | Unmapped (path family: `regular-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/regular-fees (index.js:L14649) |
| 8 / ROL0004 | manager | Unmapped (path family: `regular-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/regular-fees (index.js:L14649) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `regular-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/regular-fees (index.js:L14649) |
| 1 / ROL0001 | admin | Unmapped (path family: `add-on-fees-by-month`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/add-on-fees-by-month (index.js:L14676) |
| 2 / ROL0002 | teacher | Unmapped (path family: `add-on-fees-by-month`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/add-on-fees-by-month (index.js:L14676) |
| 7 / ROL0003 | principle | Unmapped (path family: `add-on-fees-by-month`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/add-on-fees-by-month (index.js:L14676) |
| 8 / ROL0004 | manager | Unmapped (path family: `add-on-fees-by-month`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/add-on-fees-by-month (index.js:L14676) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `add-on-fees-by-month`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/add-on-fees-by-month (index.js:L14676) |
| 1 / ROL0001 | admin | Unmapped (path family: `save-bulk-payment`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-bulk-payment (index.js:L14721) |
| 2 / ROL0002 | teacher | Unmapped (path family: `save-bulk-payment`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-bulk-payment (index.js:L14721) |
| 7 / ROL0003 | principle | Unmapped (path family: `save-bulk-payment`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-bulk-payment (index.js:L14721) |
| 8 / ROL0004 | manager | Unmapped (path family: `save-bulk-payment`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-bulk-payment (index.js:L14721) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `save-bulk-payment`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-bulk-payment (index.js:L14721) |
| 1 / ROL0001 | admin | Unmapped (path family: `student-fee-breakdown`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-fee-breakdown/:student_id (index.js:L14974) |
| 2 / ROL0002 | teacher | Unmapped (path family: `student-fee-breakdown`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-fee-breakdown/:student_id (index.js:L14974) |
| 7 / ROL0003 | principle | Unmapped (path family: `student-fee-breakdown`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-fee-breakdown/:student_id (index.js:L14974) |
| 8 / ROL0004 | manager | Unmapped (path family: `student-fee-breakdown`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-fee-breakdown/:student_id (index.js:L14974) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `student-fee-breakdown`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-fee-breakdown/:student_id (index.js:L14974) |
| 1 / ROL0001 | admin | Unmapped (path family: `save-bulk-payment-v3`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-bulk-payment-v3 (index.js:L15377) |
| 2 / ROL0002 | teacher | Unmapped (path family: `save-bulk-payment-v3`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-bulk-payment-v3 (index.js:L15377) |
| 7 / ROL0003 | principle | Unmapped (path family: `save-bulk-payment-v3`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-bulk-payment-v3 (index.js:L15377) |
| 8 / ROL0004 | manager | Unmapped (path family: `save-bulk-payment-v3`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-bulk-payment-v3 (index.js:L15377) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `save-bulk-payment-v3`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-bulk-payment-v3 (index.js:L15377) |
| 1 / ROL0001 | admin | Unmapped (path family: `fee-due-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-due-report (index.js:L15619) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fee-due-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-due-report (index.js:L15619) |
| 7 / ROL0003 | principle | Unmapped (path family: `fee-due-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-due-report (index.js:L15619) |
| 8 / ROL0004 | manager | Unmapped (path family: `fee-due-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-due-report (index.js:L15619) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fee-due-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-due-report (index.js:L15619) |
| 1 / ROL0001 | admin | Unmapped (path family: `student-payment-history`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-payment-history/:student_id (index.js:L15802) |
| 2 / ROL0002 | teacher | Unmapped (path family: `student-payment-history`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-payment-history/:student_id (index.js:L15802) |
| 7 / ROL0003 | principle | Unmapped (path family: `student-payment-history`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-payment-history/:student_id (index.js:L15802) |
| 8 / ROL0004 | manager | Unmapped (path family: `student-payment-history`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-payment-history/:student_id (index.js:L15802) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `student-payment-history`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-payment-history/:student_id (index.js:L15802) |
| 1 / ROL0001 | admin | Unmapped (path family: `student-payment-history-month`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-payment-history-month/:student_id (index.js:L15927) |
| 2 / ROL0002 | teacher | Unmapped (path family: `student-payment-history-month`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-payment-history-month/:student_id (index.js:L15927) |
| 7 / ROL0003 | principle | Unmapped (path family: `student-payment-history-month`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-payment-history-month/:student_id (index.js:L15927) |
| 8 / ROL0004 | manager | Unmapped (path family: `student-payment-history-month`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-payment-history-month/:student_id (index.js:L15927) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `student-payment-history-month`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-payment-history-month/:student_id (index.js:L15927) |
| 1 / ROL0001 | admin | Unmapped (path family: `promotion-history`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/promotion-history (index.js:L16006) |
| 2 / ROL0002 | teacher | Unmapped (path family: `promotion-history`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/promotion-history (index.js:L16006) |
| 7 / ROL0003 | principle | Unmapped (path family: `promotion-history`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/promotion-history (index.js:L16006) |
| 8 / ROL0004 | manager | Unmapped (path family: `promotion-history`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/promotion-history (index.js:L16006) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `promotion-history`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/promotion-history (index.js:L16006) |
| 1 / ROL0001 | admin | Unmapped (path family: `student-details-log`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-details-log (index.js:L16043) |
| 2 / ROL0002 | teacher | Unmapped (path family: `student-details-log`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-details-log (index.js:L16043) |
| 7 / ROL0003 | principle | Unmapped (path family: `student-details-log`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-details-log (index.js:L16043) |
| 8 / ROL0004 | manager | Unmapped (path family: `student-details-log`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-details-log (index.js:L16043) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `student-details-log`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-details-log (index.js:L16043) |
| 1 / ROL0001 | admin | Unmapped (path family: `exams`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exams (index.js:L16080) |
| 2 / ROL0002 | teacher | Unmapped (path family: `exams`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exams (index.js:L16080) |
| 7 / ROL0003 | principle | Unmapped (path family: `exams`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exams (index.js:L16080) |
| 8 / ROL0004 | manager | Unmapped (path family: `exams`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exams (index.js:L16080) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `exams`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exams (index.js:L16080) |
| 1 / ROL0001 | admin | Unmapped (path family: `exams`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exams/:id (index.js:L16133) |
| 2 / ROL0002 | teacher | Unmapped (path family: `exams`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exams/:id (index.js:L16133) |
| 7 / ROL0003 | principle | Unmapped (path family: `exams`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exams/:id (index.js:L16133) |
| 8 / ROL0004 | manager | Unmapped (path family: `exams`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exams/:id (index.js:L16133) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `exams`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exams/:id (index.js:L16133) |
| 1 / ROL0001 | admin | Unmapped (path family: `exams`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/exams (index.js:L16166) |
| 2 / ROL0002 | teacher | Unmapped (path family: `exams`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/exams (index.js:L16166) |
| 7 / ROL0003 | principle | Unmapped (path family: `exams`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/exams (index.js:L16166) |
| 8 / ROL0004 | manager | Unmapped (path family: `exams`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/exams (index.js:L16166) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `exams`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/exams (index.js:L16166) |
| 1 / ROL0001 | admin | Unmapped (path family: `exams`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/exams/:id (index.js:L16249) |
| 2 / ROL0002 | teacher | Unmapped (path family: `exams`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/exams/:id (index.js:L16249) |
| 7 / ROL0003 | principle | Unmapped (path family: `exams`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/exams/:id (index.js:L16249) |
| 8 / ROL0004 | manager | Unmapped (path family: `exams`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/exams/:id (index.js:L16249) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `exams`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/exams/:id (index.js:L16249) |
| 1 / ROL0001 | admin | Unmapped (path family: `exams`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/exams/:id (index.js:L16337) |
| 2 / ROL0002 | teacher | Unmapped (path family: `exams`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/exams/:id (index.js:L16337) |
| 7 / ROL0003 | principle | Unmapped (path family: `exams`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/exams/:id (index.js:L16337) |
| 8 / ROL0004 | manager | Unmapped (path family: `exams`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/exams/:id (index.js:L16337) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `exams`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/exams/:id (index.js:L16337) |
| 1 / ROL0001 | admin | Unmapped (path family: `exam-subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exam-subjects (index.js:L16396) |
| 2 / ROL0002 | teacher | Unmapped (path family: `exam-subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exam-subjects (index.js:L16396) |
| 7 / ROL0003 | principle | Unmapped (path family: `exam-subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exam-subjects (index.js:L16396) |
| 8 / ROL0004 | manager | Unmapped (path family: `exam-subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exam-subjects (index.js:L16396) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `exam-subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exam-subjects (index.js:L16396) |
| 1 / ROL0001 | admin | Unmapped (path family: `exam-subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/exam-subjects (index.js:L16462) |
| 2 / ROL0002 | teacher | Unmapped (path family: `exam-subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/exam-subjects (index.js:L16462) |
| 7 / ROL0003 | principle | Unmapped (path family: `exam-subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/exam-subjects (index.js:L16462) |
| 8 / ROL0004 | manager | Unmapped (path family: `exam-subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/exam-subjects (index.js:L16462) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `exam-subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/exam-subjects (index.js:L16462) |
| 1 / ROL0001 | admin | Unmapped (path family: `exam-subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/exam-subjects/:id (index.js:L16559) |
| 2 / ROL0002 | teacher | Unmapped (path family: `exam-subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/exam-subjects/:id (index.js:L16559) |
| 7 / ROL0003 | principle | Unmapped (path family: `exam-subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/exam-subjects/:id (index.js:L16559) |
| 8 / ROL0004 | manager | Unmapped (path family: `exam-subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/exam-subjects/:id (index.js:L16559) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `exam-subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/exam-subjects/:id (index.js:L16559) |
| 1 / ROL0001 | admin | Unmapped (path family: `exam-schedule`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exam-schedule (index.js:L16607) |
| 2 / ROL0002 | teacher | Unmapped (path family: `exam-schedule`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exam-schedule (index.js:L16607) |
| 7 / ROL0003 | principle | Unmapped (path family: `exam-schedule`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exam-schedule (index.js:L16607) |
| 8 / ROL0004 | manager | Unmapped (path family: `exam-schedule`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exam-schedule (index.js:L16607) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `exam-schedule`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exam-schedule (index.js:L16607) |
| 1 / ROL0001 | admin | Unmapped (path family: `exam-schedule`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/exam-schedule (index.js:L16710) |
| 2 / ROL0002 | teacher | Unmapped (path family: `exam-schedule`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/exam-schedule (index.js:L16710) |
| 7 / ROL0003 | principle | Unmapped (path family: `exam-schedule`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/exam-schedule (index.js:L16710) |
| 8 / ROL0004 | manager | Unmapped (path family: `exam-schedule`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/exam-schedule (index.js:L16710) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `exam-schedule`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/exam-schedule (index.js:L16710) |
| 1 / ROL0001 | admin | Unmapped (path family: `exam-schedule`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/exam-schedule/:id (index.js:L16808) |
| 2 / ROL0002 | teacher | Unmapped (path family: `exam-schedule`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/exam-schedule/:id (index.js:L16808) |
| 7 / ROL0003 | principle | Unmapped (path family: `exam-schedule`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/exam-schedule/:id (index.js:L16808) |
| 8 / ROL0004 | manager | Unmapped (path family: `exam-schedule`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/exam-schedule/:id (index.js:L16808) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `exam-schedule`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/exam-schedule/:id (index.js:L16808) |
| 1 / ROL0001 | admin | Unmapped (path family: `exam-schedule`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/exam-schedule/:id (index.js:L16874) |
| 2 / ROL0002 | teacher | Unmapped (path family: `exam-schedule`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/exam-schedule/:id (index.js:L16874) |
| 7 / ROL0003 | principle | Unmapped (path family: `exam-schedule`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/exam-schedule/:id (index.js:L16874) |
| 8 / ROL0004 | manager | Unmapped (path family: `exam-schedule`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/exam-schedule/:id (index.js:L16874) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `exam-schedule`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/exam-schedule/:id (index.js:L16874) |
| 1 / ROL0001 | admin | Unmapped (path family: `authors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/authors (index.js:L16976) |
| 2 / ROL0002 | teacher | Unmapped (path family: `authors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/authors (index.js:L16976) |
| 7 / ROL0003 | principle | Unmapped (path family: `authors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/authors (index.js:L16976) |
| 8 / ROL0004 | manager | Unmapped (path family: `authors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/authors (index.js:L16976) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `authors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/authors (index.js:L16976) |
| 1 / ROL0001 | admin | Unmapped (path family: `authors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/authors (index.js:L16998) |
| 2 / ROL0002 | teacher | Unmapped (path family: `authors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/authors (index.js:L16998) |
| 7 / ROL0003 | principle | Unmapped (path family: `authors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/authors (index.js:L16998) |
| 8 / ROL0004 | manager | Unmapped (path family: `authors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/authors (index.js:L16998) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `authors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/authors (index.js:L16998) |
| 1 / ROL0001 | admin | Unmapped (path family: `authors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/authors/:id (index.js:L17050) |
| 2 / ROL0002 | teacher | Unmapped (path family: `authors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/authors/:id (index.js:L17050) |
| 7 / ROL0003 | principle | Unmapped (path family: `authors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/authors/:id (index.js:L17050) |
| 8 / ROL0004 | manager | Unmapped (path family: `authors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/authors/:id (index.js:L17050) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `authors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/authors/:id (index.js:L17050) |
| 1 / ROL0001 | admin | Unmapped (path family: `authors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/authors/:id (index.js:L17093) |
| 2 / ROL0002 | teacher | Unmapped (path family: `authors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/authors/:id (index.js:L17093) |
| 7 / ROL0003 | principle | Unmapped (path family: `authors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/authors/:id (index.js:L17093) |
| 8 / ROL0004 | manager | Unmapped (path family: `authors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/authors/:id (index.js:L17093) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `authors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/authors/:id (index.js:L17093) |
| 1 / ROL0001 | admin | Unmapped (path family: `publishers`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/publishers (index.js:L17139) |
| 2 / ROL0002 | teacher | Unmapped (path family: `publishers`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/publishers (index.js:L17139) |
| 7 / ROL0003 | principle | Unmapped (path family: `publishers`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/publishers (index.js:L17139) |
| 8 / ROL0004 | manager | Unmapped (path family: `publishers`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/publishers (index.js:L17139) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `publishers`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/publishers (index.js:L17139) |
| 1 / ROL0001 | admin | Unmapped (path family: `publishers`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/publishers (index.js:L17161) |
| 2 / ROL0002 | teacher | Unmapped (path family: `publishers`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/publishers (index.js:L17161) |
| 7 / ROL0003 | principle | Unmapped (path family: `publishers`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/publishers (index.js:L17161) |
| 8 / ROL0004 | manager | Unmapped (path family: `publishers`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/publishers (index.js:L17161) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `publishers`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/publishers (index.js:L17161) |
| 1 / ROL0001 | admin | Unmapped (path family: `publishers`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/publishers/:id (index.js:L17213) |
| 2 / ROL0002 | teacher | Unmapped (path family: `publishers`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/publishers/:id (index.js:L17213) |
| 7 / ROL0003 | principle | Unmapped (path family: `publishers`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/publishers/:id (index.js:L17213) |
| 8 / ROL0004 | manager | Unmapped (path family: `publishers`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/publishers/:id (index.js:L17213) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `publishers`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/publishers/:id (index.js:L17213) |
| 1 / ROL0001 | admin | Unmapped (path family: `publishers`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/publishers/:id (index.js:L17256) |
| 2 / ROL0002 | teacher | Unmapped (path family: `publishers`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/publishers/:id (index.js:L17256) |
| 7 / ROL0003 | principle | Unmapped (path family: `publishers`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/publishers/:id (index.js:L17256) |
| 8 / ROL0004 | manager | Unmapped (path family: `publishers`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/publishers/:id (index.js:L17256) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `publishers`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/publishers/:id (index.js:L17256) |
| 1 / ROL0001 | admin | Unmapped (path family: `editions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/editions (index.js:L17303) |
| 2 / ROL0002 | teacher | Unmapped (path family: `editions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/editions (index.js:L17303) |
| 7 / ROL0003 | principle | Unmapped (path family: `editions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/editions (index.js:L17303) |
| 8 / ROL0004 | manager | Unmapped (path family: `editions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/editions (index.js:L17303) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `editions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/editions (index.js:L17303) |
| 1 / ROL0001 | admin | Unmapped (path family: `editions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/editions (index.js:L17325) |
| 2 / ROL0002 | teacher | Unmapped (path family: `editions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/editions (index.js:L17325) |
| 7 / ROL0003 | principle | Unmapped (path family: `editions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/editions (index.js:L17325) |
| 8 / ROL0004 | manager | Unmapped (path family: `editions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/editions (index.js:L17325) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `editions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/editions (index.js:L17325) |
| 1 / ROL0001 | admin | Unmapped (path family: `editions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/editions/:id (index.js:L17377) |
| 2 / ROL0002 | teacher | Unmapped (path family: `editions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/editions/:id (index.js:L17377) |
| 7 / ROL0003 | principle | Unmapped (path family: `editions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/editions/:id (index.js:L17377) |
| 8 / ROL0004 | manager | Unmapped (path family: `editions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/editions/:id (index.js:L17377) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `editions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/editions/:id (index.js:L17377) |
| 1 / ROL0001 | admin | Unmapped (path family: `editions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/editions/:id (index.js:L17420) |
| 2 / ROL0002 | teacher | Unmapped (path family: `editions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/editions/:id (index.js:L17420) |
| 7 / ROL0003 | principle | Unmapped (path family: `editions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/editions/:id (index.js:L17420) |
| 8 / ROL0004 | manager | Unmapped (path family: `editions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/editions/:id (index.js:L17420) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `editions`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/editions/:id (index.js:L17420) |
| 1 / ROL0001 | admin | Unmapped (path family: `locations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/locations (index.js:L17467) |
| 2 / ROL0002 | teacher | Unmapped (path family: `locations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/locations (index.js:L17467) |
| 7 / ROL0003 | principle | Unmapped (path family: `locations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/locations (index.js:L17467) |
| 8 / ROL0004 | manager | Unmapped (path family: `locations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/locations (index.js:L17467) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `locations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/locations (index.js:L17467) |
| 1 / ROL0001 | admin | Unmapped (path family: `locations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/locations (index.js:L17489) |
| 2 / ROL0002 | teacher | Unmapped (path family: `locations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/locations (index.js:L17489) |
| 7 / ROL0003 | principle | Unmapped (path family: `locations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/locations (index.js:L17489) |
| 8 / ROL0004 | manager | Unmapped (path family: `locations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/locations (index.js:L17489) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `locations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/locations (index.js:L17489) |
| 1 / ROL0001 | admin | Unmapped (path family: `locations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/locations/:id (index.js:L17541) |
| 2 / ROL0002 | teacher | Unmapped (path family: `locations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/locations/:id (index.js:L17541) |
| 7 / ROL0003 | principle | Unmapped (path family: `locations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/locations/:id (index.js:L17541) |
| 8 / ROL0004 | manager | Unmapped (path family: `locations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/locations/:id (index.js:L17541) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `locations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/locations/:id (index.js:L17541) |
| 1 / ROL0001 | admin | Unmapped (path family: `locations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/locations/:id (index.js:L17584) |
| 2 / ROL0002 | teacher | Unmapped (path family: `locations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/locations/:id (index.js:L17584) |
| 7 / ROL0003 | principle | Unmapped (path family: `locations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/locations/:id (index.js:L17584) |
| 8 / ROL0004 | manager | Unmapped (path family: `locations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/locations/:id (index.js:L17584) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `locations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/locations/:id (index.js:L17584) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-racks`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-racks (index.js:L17631) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-racks`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-racks (index.js:L17631) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-racks`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-racks (index.js:L17631) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-racks`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-racks (index.js:L17631) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-racks`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-racks (index.js:L17631) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-racks`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/class-racks (index.js:L17653) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-racks`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/class-racks (index.js:L17653) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-racks`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/class-racks (index.js:L17653) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-racks`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/class-racks (index.js:L17653) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-racks`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/class-racks (index.js:L17653) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-racks`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/class-racks/:id (index.js:L17705) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-racks`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/class-racks/:id (index.js:L17705) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-racks`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/class-racks/:id (index.js:L17705) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-racks`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/class-racks/:id (index.js:L17705) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-racks`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/class-racks/:id (index.js:L17705) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-racks`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/class-racks/:id (index.js:L17748) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-racks`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/class-racks/:id (index.js:L17748) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-racks`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/class-racks/:id (index.js:L17748) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-racks`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/class-racks/:id (index.js:L17748) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-racks`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/class-racks/:id (index.js:L17748) |
| 1 / ROL0001 | admin | Unmapped (path family: `fines`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fines (index.js:L17796) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fines`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fines (index.js:L17796) |
| 7 / ROL0003 | principle | Unmapped (path family: `fines`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fines (index.js:L17796) |
| 8 / ROL0004 | manager | Unmapped (path family: `fines`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fines (index.js:L17796) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fines`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fines (index.js:L17796) |
| 1 / ROL0001 | admin | Unmapped (path family: `fines`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/fines (index.js:L17818) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fines`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/fines (index.js:L17818) |
| 7 / ROL0003 | principle | Unmapped (path family: `fines`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/fines (index.js:L17818) |
| 8 / ROL0004 | manager | Unmapped (path family: `fines`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/fines (index.js:L17818) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fines`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/fines (index.js:L17818) |
| 1 / ROL0001 | admin | Unmapped (path family: `fines`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/fines/:id (index.js:L17870) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fines`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/fines/:id (index.js:L17870) |
| 7 / ROL0003 | principle | Unmapped (path family: `fines`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/fines/:id (index.js:L17870) |
| 8 / ROL0004 | manager | Unmapped (path family: `fines`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/fines/:id (index.js:L17870) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fines`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/fines/:id (index.js:L17870) |
| 1 / ROL0001 | admin | Unmapped (path family: `fines`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/fines/:id (index.js:L17913) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fines`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/fines/:id (index.js:L17913) |
| 7 / ROL0003 | principle | Unmapped (path family: `fines`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/fines/:id (index.js:L17913) |
| 8 / ROL0004 | manager | Unmapped (path family: `fines`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/fines/:id (index.js:L17913) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fines`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/fines/:id (index.js:L17913) |
| 1 / ROL0001 | admin | Unmapped (path family: `library-categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-categories (index.js:L17940) |
| 2 / ROL0002 | teacher | Unmapped (path family: `library-categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-categories (index.js:L17940) |
| 7 / ROL0003 | principle | Unmapped (path family: `library-categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-categories (index.js:L17940) |
| 8 / ROL0004 | manager | Unmapped (path family: `library-categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-categories (index.js:L17940) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `library-categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-categories (index.js:L17940) |
| 1 / ROL0001 | admin | Unmapped (path family: `library-categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-categories/:id (index.js:L17962) |
| 2 / ROL0002 | teacher | Unmapped (path family: `library-categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-categories/:id (index.js:L17962) |
| 7 / ROL0003 | principle | Unmapped (path family: `library-categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-categories/:id (index.js:L17962) |
| 8 / ROL0004 | manager | Unmapped (path family: `library-categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-categories/:id (index.js:L17962) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `library-categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-categories/:id (index.js:L17962) |
| 1 / ROL0001 | admin | Unmapped (path family: `library-categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-categories (index.js:L17982) |
| 2 / ROL0002 | teacher | Unmapped (path family: `library-categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-categories (index.js:L17982) |
| 7 / ROL0003 | principle | Unmapped (path family: `library-categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-categories (index.js:L17982) |
| 8 / ROL0004 | manager | Unmapped (path family: `library-categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-categories (index.js:L17982) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `library-categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-categories (index.js:L17982) |
| 1 / ROL0001 | admin | Unmapped (path family: `library-categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/library-categories/:id (index.js:L18057) |
| 2 / ROL0002 | teacher | Unmapped (path family: `library-categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/library-categories/:id (index.js:L18057) |
| 7 / ROL0003 | principle | Unmapped (path family: `library-categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/library-categories/:id (index.js:L18057) |
| 8 / ROL0004 | manager | Unmapped (path family: `library-categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/library-categories/:id (index.js:L18057) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `library-categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/library-categories/:id (index.js:L18057) |
| 1 / ROL0001 | admin | Unmapped (path family: `library-categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/library-categories/:id (index.js:L18100) |
| 2 / ROL0002 | teacher | Unmapped (path family: `library-categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/library-categories/:id (index.js:L18100) |
| 7 / ROL0003 | principle | Unmapped (path family: `library-categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/library-categories/:id (index.js:L18100) |
| 8 / ROL0004 | manager | Unmapped (path family: `library-categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/library-categories/:id (index.js:L18100) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `library-categories`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/library-categories/:id (index.js:L18100) |
| 1 / ROL0001 | admin | Unmapped (path family: `library-issued-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-issued-books (index.js:L18212) |
| 2 / ROL0002 | teacher | Unmapped (path family: `library-issued-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-issued-books (index.js:L18212) |
| 7 / ROL0003 | principle | Unmapped (path family: `library-issued-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-issued-books (index.js:L18212) |
| 8 / ROL0004 | manager | Unmapped (path family: `library-issued-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-issued-books (index.js:L18212) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `library-issued-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-issued-books (index.js:L18212) |
| 1 / ROL0001 | admin | Unmapped (path family: `library-issue-book`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-issue-book (index.js:L18309) |
| 2 / ROL0002 | teacher | Unmapped (path family: `library-issue-book`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-issue-book (index.js:L18309) |
| 7 / ROL0003 | principle | Unmapped (path family: `library-issue-book`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-issue-book (index.js:L18309) |
| 8 / ROL0004 | manager | Unmapped (path family: `library-issue-book`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-issue-book (index.js:L18309) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `library-issue-book`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-issue-book (index.js:L18309) |
| 1 / ROL0001 | admin | Unmapped (path family: `library-return-book`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-return-book (index.js:L18403) |
| 2 / ROL0002 | teacher | Unmapped (path family: `library-return-book`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-return-book (index.js:L18403) |
| 7 / ROL0003 | principle | Unmapped (path family: `library-return-book`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-return-book (index.js:L18403) |
| 8 / ROL0004 | manager | Unmapped (path family: `library-return-book`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-return-book (index.js:L18403) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `library-return-book`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-return-book (index.js:L18403) |
| 1 / ROL0001 | admin | Unmapped (path family: `library-fine-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-fine-payments (index.js:L18540) |
| 2 / ROL0002 | teacher | Unmapped (path family: `library-fine-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-fine-payments (index.js:L18540) |
| 7 / ROL0003 | principle | Unmapped (path family: `library-fine-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-fine-payments (index.js:L18540) |
| 8 / ROL0004 | manager | Unmapped (path family: `library-fine-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-fine-payments (index.js:L18540) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `library-fine-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-fine-payments (index.js:L18540) |
| 1 / ROL0001 | admin | Unmapped (path family: `library-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-books (index.js:L18642) |
| 2 / ROL0002 | teacher | Unmapped (path family: `library-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-books (index.js:L18642) |
| 7 / ROL0003 | principle | Unmapped (path family: `library-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-books (index.js:L18642) |
| 8 / ROL0004 | manager | Unmapped (path family: `library-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-books (index.js:L18642) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `library-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-books (index.js:L18642) |
| 1 / ROL0001 | admin | Unmapped (path family: `library-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-books (index.js:L18708) |
| 2 / ROL0002 | teacher | Unmapped (path family: `library-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-books (index.js:L18708) |
| 7 / ROL0003 | principle | Unmapped (path family: `library-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-books (index.js:L18708) |
| 8 / ROL0004 | manager | Unmapped (path family: `library-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-books (index.js:L18708) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `library-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-books (index.js:L18708) |
| 1 / ROL0001 | admin | Unmapped (path family: `library-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/library-books/:id (index.js:L18788) |
| 2 / ROL0002 | teacher | Unmapped (path family: `library-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/library-books/:id (index.js:L18788) |
| 7 / ROL0003 | principle | Unmapped (path family: `library-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/library-books/:id (index.js:L18788) |
| 8 / ROL0004 | manager | Unmapped (path family: `library-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/library-books/:id (index.js:L18788) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `library-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/library-books/:id (index.js:L18788) |
| 1 / ROL0001 | admin | Unmapped (path family: `library-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/library-books/:id (index.js:L18858) |
| 2 / ROL0002 | teacher | Unmapped (path family: `library-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/library-books/:id (index.js:L18858) |
| 7 / ROL0003 | principle | Unmapped (path family: `library-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/library-books/:id (index.js:L18858) |
| 8 / ROL0004 | manager | Unmapped (path family: `library-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/library-books/:id (index.js:L18858) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `library-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/library-books/:id (index.js:L18858) |
| 1 / ROL0001 | admin | Unmapped (path family: `library-card-requests`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-card-requests (index.js:L18941) |
| 2 / ROL0002 | teacher | Unmapped (path family: `library-card-requests`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-card-requests (index.js:L18941) |
| 7 / ROL0003 | principle | Unmapped (path family: `library-card-requests`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-card-requests (index.js:L18941) |
| 8 / ROL0004 | manager | Unmapped (path family: `library-card-requests`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-card-requests (index.js:L18941) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `library-card-requests`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/library-card-requests (index.js:L18941) |
| 1 / ROL0001 | admin | Unmapped (path family: `library-card-requests`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-card-requests (index.js:L19025) |
| 2 / ROL0002 | teacher | Unmapped (path family: `library-card-requests`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-card-requests (index.js:L19025) |
| 7 / ROL0003 | principle | Unmapped (path family: `library-card-requests`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-card-requests (index.js:L19025) |
| 8 / ROL0004 | manager | Unmapped (path family: `library-card-requests`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-card-requests (index.js:L19025) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `library-card-requests`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-card-requests (index.js:L19025) |
| 1 / ROL0001 | admin | Unmapped (path family: `library-card-requests`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/library-card-requests/:id/status (index.js:L19093) |
| 2 / ROL0002 | teacher | Unmapped (path family: `library-card-requests`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/library-card-requests/:id/status (index.js:L19093) |
| 7 / ROL0003 | principle | Unmapped (path family: `library-card-requests`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/library-card-requests/:id/status (index.js:L19093) |
| 8 / ROL0004 | manager | Unmapped (path family: `library-card-requests`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/library-card-requests/:id/status (index.js:L19093) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `library-card-requests`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/library-card-requests/:id/status (index.js:L19093) |
| 1 / ROL0001 | admin | Unmapped (path family: `library-pay-fine`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-pay-fine (index.js:L19151) |
| 2 / ROL0002 | teacher | Unmapped (path family: `library-pay-fine`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-pay-fine (index.js:L19151) |
| 7 / ROL0003 | principle | Unmapped (path family: `library-pay-fine`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-pay-fine (index.js:L19151) |
| 8 / ROL0004 | manager | Unmapped (path family: `library-pay-fine`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-pay-fine (index.js:L19151) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `library-pay-fine`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-pay-fine (index.js:L19151) |
| 1 / ROL0001 | admin | Unmapped (path family: `library-fine-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/library-fine-payments/:id (index.js:L19239) |
| 2 / ROL0002 | teacher | Unmapped (path family: `library-fine-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/library-fine-payments/:id (index.js:L19239) |
| 7 / ROL0003 | principle | Unmapped (path family: `library-fine-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/library-fine-payments/:id (index.js:L19239) |
| 8 / ROL0004 | manager | Unmapped (path family: `library-fine-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/library-fine-payments/:id (index.js:L19239) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `library-fine-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/library-fine-payments/:id (index.js:L19239) |
| 1 / ROL0001 | admin | Unmapped (path family: `library-fine-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/library-fine-payments/:id (index.js:L19297) |
| 2 / ROL0002 | teacher | Unmapped (path family: `library-fine-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/library-fine-payments/:id (index.js:L19297) |
| 7 / ROL0003 | principle | Unmapped (path family: `library-fine-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/library-fine-payments/:id (index.js:L19297) |
| 8 / ROL0004 | manager | Unmapped (path family: `library-fine-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/library-fine-payments/:id (index.js:L19297) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `library-fine-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/library-fine-payments/:id (index.js:L19297) |
| 1 / ROL0001 | admin | Unmapped (path family: `library-issued-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/library-issued-books/:id (index.js:L19339) |
| 2 / ROL0002 | teacher | Unmapped (path family: `library-issued-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/library-issued-books/:id (index.js:L19339) |
| 7 / ROL0003 | principle | Unmapped (path family: `library-issued-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/library-issued-books/:id (index.js:L19339) |
| 8 / ROL0004 | manager | Unmapped (path family: `library-issued-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/library-issued-books/:id (index.js:L19339) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `library-issued-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/library-issued-books/:id (index.js:L19339) |
| 1 / ROL0001 | admin | Unmapped (path family: `library-issued-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/library-issued-books/:id (index.js:L19400) |
| 2 / ROL0002 | teacher | Unmapped (path family: `library-issued-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/library-issued-books/:id (index.js:L19400) |
| 7 / ROL0003 | principle | Unmapped (path family: `library-issued-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/library-issued-books/:id (index.js:L19400) |
| 8 / ROL0004 | manager | Unmapped (path family: `library-issued-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/library-issued-books/:id (index.js:L19400) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `library-issued-books`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/library-issued-books/:id (index.js:L19400) |
| 1 / ROL0001 | admin | Unmapped (path family: `library-fine-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-fine-payments/manual (index.js:L19465) |
| 2 / ROL0002 | teacher | Unmapped (path family: `library-fine-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-fine-payments/manual (index.js:L19465) |
| 7 / ROL0003 | principle | Unmapped (path family: `library-fine-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-fine-payments/manual (index.js:L19465) |
| 8 / ROL0004 | manager | Unmapped (path family: `library-fine-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-fine-payments/manual (index.js:L19465) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `library-fine-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/library-fine-payments/manual (index.js:L19465) |
| 1 / ROL0001 | admin | Unmapped (path family: `expense-heads`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/expense-heads (index.js:L19594) |
| 2 / ROL0002 | teacher | Unmapped (path family: `expense-heads`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/expense-heads (index.js:L19594) |
| 7 / ROL0003 | principle | Unmapped (path family: `expense-heads`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/expense-heads (index.js:L19594) |
| 8 / ROL0004 | manager | Unmapped (path family: `expense-heads`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/expense-heads (index.js:L19594) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `expense-heads`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/expense-heads (index.js:L19594) |
| 1 / ROL0001 | admin | Unmapped (path family: `expense-heads`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/expense-heads/:id (index.js:L19622) |
| 2 / ROL0002 | teacher | Unmapped (path family: `expense-heads`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/expense-heads/:id (index.js:L19622) |
| 7 / ROL0003 | principle | Unmapped (path family: `expense-heads`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/expense-heads/:id (index.js:L19622) |
| 8 / ROL0004 | manager | Unmapped (path family: `expense-heads`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/expense-heads/:id (index.js:L19622) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `expense-heads`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/expense-heads/:id (index.js:L19622) |
| 1 / ROL0001 | admin | Unmapped (path family: `expense-heads`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/expense-heads/:id (index.js:L19708) |
| 2 / ROL0002 | teacher | Unmapped (path family: `expense-heads`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/expense-heads/:id (index.js:L19708) |
| 7 / ROL0003 | principle | Unmapped (path family: `expense-heads`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/expense-heads/:id (index.js:L19708) |
| 8 / ROL0004 | manager | Unmapped (path family: `expense-heads`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/expense-heads/:id (index.js:L19708) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `expense-heads`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/expense-heads/:id (index.js:L19708) |
| 1 / ROL0001 | admin | Unmapped (path family: `expense-heads`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/expense-heads (index.js:L19753) |
| 2 / ROL0002 | teacher | Unmapped (path family: `expense-heads`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/expense-heads (index.js:L19753) |
| 7 / ROL0003 | principle | Unmapped (path family: `expense-heads`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/expense-heads (index.js:L19753) |
| 8 / ROL0004 | manager | Unmapped (path family: `expense-heads`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/expense-heads (index.js:L19753) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `expense-heads`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/expense-heads (index.js:L19753) |
| 1 / ROL0001 | admin | Unmapped (path family: `expenses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/expenses/:id (index.js:L19828) |
| 2 / ROL0002 | teacher | Unmapped (path family: `expenses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/expenses/:id (index.js:L19828) |
| 7 / ROL0003 | principle | Unmapped (path family: `expenses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/expenses/:id (index.js:L19828) |
| 8 / ROL0004 | manager | Unmapped (path family: `expenses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/expenses/:id (index.js:L19828) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `expenses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/expenses/:id (index.js:L19828) |
| 1 / ROL0001 | admin | Unmapped (path family: `expense-heads`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/expense-heads/:id (index.js:L19885) |
| 2 / ROL0002 | teacher | Unmapped (path family: `expense-heads`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/expense-heads/:id (index.js:L19885) |
| 7 / ROL0003 | principle | Unmapped (path family: `expense-heads`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/expense-heads/:id (index.js:L19885) |
| 8 / ROL0004 | manager | Unmapped (path family: `expense-heads`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/expense-heads/:id (index.js:L19885) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `expense-heads`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/expense-heads/:id (index.js:L19885) |
| 1 / ROL0001 | admin | Unmapped (path family: `expenses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/expenses (index.js:L19930) |
| 2 / ROL0002 | teacher | Unmapped (path family: `expenses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/expenses (index.js:L19930) |
| 7 / ROL0003 | principle | Unmapped (path family: `expenses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/expenses (index.js:L19930) |
| 8 / ROL0004 | manager | Unmapped (path family: `expenses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/expenses (index.js:L19930) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `expenses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/expenses (index.js:L19930) |
| 1 / ROL0001 | admin | Unmapped (path family: `expenses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/expenses (index.js:L19963) |
| 2 / ROL0002 | teacher | Unmapped (path family: `expenses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/expenses (index.js:L19963) |
| 7 / ROL0003 | principle | Unmapped (path family: `expenses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/expenses (index.js:L19963) |
| 8 / ROL0004 | manager | Unmapped (path family: `expenses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/expenses (index.js:L19963) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `expenses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/expenses (index.js:L19963) |
| 1 / ROL0001 | admin | Unmapped (path family: `expenses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/expenses/:id (index.js:L20035) |
| 2 / ROL0002 | teacher | Unmapped (path family: `expenses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/expenses/:id (index.js:L20035) |
| 7 / ROL0003 | principle | Unmapped (path family: `expenses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/expenses/:id (index.js:L20035) |
| 8 / ROL0004 | manager | Unmapped (path family: `expenses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/expenses/:id (index.js:L20035) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `expenses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/expenses/:id (index.js:L20035) |
| 1 / ROL0001 | admin | Unmapped (path family: `expenses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/expenses/:id (index.js:L20094) |
| 2 / ROL0002 | teacher | Unmapped (path family: `expenses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/expenses/:id (index.js:L20094) |
| 7 / ROL0003 | principle | Unmapped (path family: `expenses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/expenses/:id (index.js:L20094) |
| 8 / ROL0004 | manager | Unmapped (path family: `expenses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/expenses/:id (index.js:L20094) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `expenses`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/expenses/:id (index.js:L20094) |
| 1 / ROL0001 | admin | Unmapped (path family: `financial-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/financial-summary (index.js:L20139) |
| 2 / ROL0002 | teacher | Unmapped (path family: `financial-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/financial-summary (index.js:L20139) |
| 7 / ROL0003 | principle | Unmapped (path family: `financial-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/financial-summary (index.js:L20139) |
| 8 / ROL0004 | manager | Unmapped (path family: `financial-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/financial-summary (index.js:L20139) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `financial-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/financial-summary (index.js:L20139) |
| 1 / ROL0001 | admin | Unmapped (path family: `financial-summary-monthly`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/financial-summary-monthly (index.js:L20242) |
| 2 / ROL0002 | teacher | Unmapped (path family: `financial-summary-monthly`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/financial-summary-monthly (index.js:L20242) |
| 7 / ROL0003 | principle | Unmapped (path family: `financial-summary-monthly`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/financial-summary-monthly (index.js:L20242) |
| 8 / ROL0004 | manager | Unmapped (path family: `financial-summary-monthly`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/financial-summary-monthly (index.js:L20242) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `financial-summary-monthly`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/financial-summary-monthly (index.js:L20242) |
| 1 / ROL0001 | admin | Unmapped (path family: `attendance-summary-all`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-summary-all (index.js:L20353) |
| 2 / ROL0002 | teacher | Unmapped (path family: `attendance-summary-all`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-summary-all (index.js:L20353) |
| 7 / ROL0003 | principle | Unmapped (path family: `attendance-summary-all`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-summary-all (index.js:L20353) |
| 8 / ROL0004 | manager | Unmapped (path family: `attendance-summary-all`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-summary-all (index.js:L20353) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `attendance-summary-all`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/attendance-summary-all (index.js:L20353) |
| 1 / ROL0001 | admin | Unmapped (path family: `fee-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-payments (index.js:L20489) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fee-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-payments (index.js:L20489) |
| 7 / ROL0003 | principle | Unmapped (path family: `fee-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-payments (index.js:L20489) |
| 8 / ROL0004 | manager | Unmapped (path family: `fee-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-payments (index.js:L20489) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fee-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-payments (index.js:L20489) |
| 1 / ROL0001 | admin | Unmapped (path family: `event-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/event-types (index.js:L20504) |
| 2 / ROL0002 | teacher | Unmapped (path family: `event-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/event-types (index.js:L20504) |
| 7 / ROL0003 | principle | Unmapped (path family: `event-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/event-types (index.js:L20504) |
| 8 / ROL0004 | manager | Unmapped (path family: `event-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/event-types (index.js:L20504) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `event-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/event-types (index.js:L20504) |
| 1 / ROL0001 | admin | Unmapped (path family: `event-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/event-types/:id (index.js:L20527) |
| 2 / ROL0002 | teacher | Unmapped (path family: `event-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/event-types/:id (index.js:L20527) |
| 7 / ROL0003 | principle | Unmapped (path family: `event-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/event-types/:id (index.js:L20527) |
| 8 / ROL0004 | manager | Unmapped (path family: `event-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/event-types/:id (index.js:L20527) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `event-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/event-types/:id (index.js:L20527) |
| 1 / ROL0001 | admin | Unmapped (path family: `event-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/event-types (index.js:L20553) |
| 2 / ROL0002 | teacher | Unmapped (path family: `event-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/event-types (index.js:L20553) |
| 7 / ROL0003 | principle | Unmapped (path family: `event-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/event-types (index.js:L20553) |
| 8 / ROL0004 | manager | Unmapped (path family: `event-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/event-types (index.js:L20553) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `event-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/event-types (index.js:L20553) |
| 1 / ROL0001 | admin | Unmapped (path family: `event-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/event-types/:id (index.js:L20615) |
| 2 / ROL0002 | teacher | Unmapped (path family: `event-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/event-types/:id (index.js:L20615) |
| 7 / ROL0003 | principle | Unmapped (path family: `event-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/event-types/:id (index.js:L20615) |
| 8 / ROL0004 | manager | Unmapped (path family: `event-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/event-types/:id (index.js:L20615) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `event-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/event-types/:id (index.js:L20615) |
| 1 / ROL0001 | admin | Unmapped (path family: `event-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/event-types/:id (index.js:L20672) |
| 2 / ROL0002 | teacher | Unmapped (path family: `event-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/event-types/:id (index.js:L20672) |
| 7 / ROL0003 | principle | Unmapped (path family: `event-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/event-types/:id (index.js:L20672) |
| 8 / ROL0004 | manager | Unmapped (path family: `event-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/event-types/:id (index.js:L20672) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `event-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/event-types/:id (index.js:L20672) |
| 1 / ROL0001 | admin | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events (index.js:L20782) |
| 2 / ROL0002 | teacher | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events (index.js:L20782) |
| 7 / ROL0003 | principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events (index.js:L20782) |
| 8 / ROL0004 | manager | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events (index.js:L20782) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events (index.js:L20782) |
| 1 / ROL0001 | admin | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/events (index.js:L20851) |
| 2 / ROL0002 | teacher | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/events (index.js:L20851) |
| 7 / ROL0003 | principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/events (index.js:L20851) |
| 8 / ROL0004 | manager | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/events (index.js:L20851) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/events (index.js:L20851) |
| 1 / ROL0001 | admin | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/events/:event_id (index.js:L20952) |
| 2 / ROL0002 | teacher | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/events/:event_id (index.js:L20952) |
| 7 / ROL0003 | principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/events/:event_id (index.js:L20952) |
| 8 / ROL0004 | manager | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/events/:event_id (index.js:L20952) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/events/:event_id (index.js:L20952) |
| 1 / ROL0001 | admin | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/events/:event_id (index.js:L21065) |
| 2 / ROL0002 | teacher | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/events/:event_id (index.js:L21065) |
| 7 / ROL0003 | principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/events/:event_id (index.js:L21065) |
| 8 / ROL0004 | manager | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/events/:event_id (index.js:L21065) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/events/:event_id (index.js:L21065) |
| 1 / ROL0001 | admin | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/events/:event_id/registrations/all (index.js:L21135) |
| 2 / ROL0002 | teacher | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/events/:event_id/registrations/all (index.js:L21135) |
| 7 / ROL0003 | principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/events/:event_id/registrations/all (index.js:L21135) |
| 8 / ROL0004 | manager | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/events/:event_id/registrations/all (index.js:L21135) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/events/:event_id/registrations/all (index.js:L21135) |
| 1 / ROL0001 | admin | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/events/agenda (index.js:L21177) |
| 2 / ROL0002 | teacher | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/events/agenda (index.js:L21177) |
| 7 / ROL0003 | principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/events/agenda (index.js:L21177) |
| 8 / ROL0004 | manager | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/events/agenda (index.js:L21177) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/events/agenda (index.js:L21177) |
| 1 / ROL0001 | admin | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/events/agenda/:agenda_id (index.js:L21194) |
| 2 / ROL0002 | teacher | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/events/agenda/:agenda_id (index.js:L21194) |
| 7 / ROL0003 | principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/events/agenda/:agenda_id (index.js:L21194) |
| 8 / ROL0004 | manager | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/events/agenda/:agenda_id (index.js:L21194) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/events/agenda/:agenda_id (index.js:L21194) |
| 1 / ROL0001 | admin | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/:event_id/registrations (index.js:L21205) |
| 2 / ROL0002 | teacher | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/:event_id/registrations (index.js:L21205) |
| 7 / ROL0003 | principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/:event_id/registrations (index.js:L21205) |
| 8 / ROL0004 | manager | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/:event_id/registrations (index.js:L21205) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/:event_id/registrations (index.js:L21205) |
| 1 / ROL0001 | admin | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/events/register (index.js:L21291) |
| 2 / ROL0002 | teacher | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/events/register (index.js:L21291) |
| 7 / ROL0003 | principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/events/register (index.js:L21291) |
| 8 / ROL0004 | manager | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/events/register (index.js:L21291) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/events/register (index.js:L21291) |
| 1 / ROL0001 | admin | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/events/registrations/:event_registration_id (index.js:L21548) |
| 2 / ROL0002 | teacher | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/events/registrations/:event_registration_id (index.js:L21548) |
| 7 / ROL0003 | principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/events/registrations/:event_registration_id (index.js:L21548) |
| 8 / ROL0004 | manager | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/events/registrations/:event_registration_id (index.js:L21548) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/events/registrations/:event_registration_id (index.js:L21548) |
| 1 / ROL0001 | admin | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/events/registrations/:event_registration_id (index.js:L21604) |
| 2 / ROL0002 | teacher | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/events/registrations/:event_registration_id (index.js:L21604) |
| 7 / ROL0003 | principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/events/registrations/:event_registration_id (index.js:L21604) |
| 8 / ROL0004 | manager | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/events/registrations/:event_registration_id (index.js:L21604) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/events/registrations/:event_registration_id (index.js:L21604) |
| 1 / ROL0001 | admin | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/stats (index.js:L21648) |
| 2 / ROL0002 | teacher | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/stats (index.js:L21648) |
| 7 / ROL0003 | principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/stats (index.js:L21648) |
| 8 / ROL0004 | manager | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/stats (index.js:L21648) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/stats (index.js:L21648) |
| 1 / ROL0001 | admin | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/:event_id/fee-details (index.js:L21691) |
| 2 / ROL0002 | teacher | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/:event_id/fee-details (index.js:L21691) |
| 7 / ROL0003 | principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/:event_id/fee-details (index.js:L21691) |
| 8 / ROL0004 | manager | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/:event_id/fee-details (index.js:L21691) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/:event_id/fee-details (index.js:L21691) |
| 1 / ROL0001 | admin | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/:event_id/payments (index.js:L21708) |
| 2 / ROL0002 | teacher | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/:event_id/payments (index.js:L21708) |
| 7 / ROL0003 | principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/:event_id/payments (index.js:L21708) |
| 8 / ROL0004 | manager | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/:event_id/payments (index.js:L21708) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/:event_id/payments (index.js:L21708) |
| 1 / ROL0001 | admin | Unmapped (path family: `event-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/event-payments/receipt/:receipt_number (index.js:L21770) |
| 2 / ROL0002 | teacher | Unmapped (path family: `event-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/event-payments/receipt/:receipt_number (index.js:L21770) |
| 7 / ROL0003 | principle | Unmapped (path family: `event-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/event-payments/receipt/:receipt_number (index.js:L21770) |
| 8 / ROL0004 | manager | Unmapped (path family: `event-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/event-payments/receipt/:receipt_number (index.js:L21770) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `event-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/event-payments/receipt/:receipt_number (index.js:L21770) |
| 1 / ROL0001 | admin | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/events/collect-fee (index.js:L21850) |
| 2 / ROL0002 | teacher | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/events/collect-fee (index.js:L21850) |
| 7 / ROL0003 | principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/events/collect-fee (index.js:L21850) |
| 8 / ROL0004 | manager | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/events/collect-fee (index.js:L21850) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/events/collect-fee (index.js:L21850) |
| 1 / ROL0001 | admin | Unmapped (path family: `student-event-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-event-payments/:student_id (index.js:L21978) |
| 2 / ROL0002 | teacher | Unmapped (path family: `student-event-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-event-payments/:student_id (index.js:L21978) |
| 7 / ROL0003 | principle | Unmapped (path family: `student-event-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-event-payments/:student_id (index.js:L21978) |
| 8 / ROL0004 | manager | Unmapped (path family: `student-event-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-event-payments/:student_id (index.js:L21978) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `student-event-payments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-event-payments/:student_id (index.js:L21978) |
| 1 / ROL0001 | admin | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/:event_id/payment-summary (index.js:L21988) |
| 2 / ROL0002 | teacher | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/:event_id/payment-summary (index.js:L21988) |
| 7 / ROL0003 | principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/:event_id/payment-summary (index.js:L21988) |
| 8 / ROL0004 | manager | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/:event_id/payment-summary (index.js:L21988) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/:event_id/payment-summary (index.js:L21988) |
| 1 / ROL0001 | admin | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/:event_id (index.js:L22004) |
| 2 / ROL0002 | teacher | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/:event_id (index.js:L22004) |
| 7 / ROL0003 | principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/:event_id (index.js:L22004) |
| 8 / ROL0004 | manager | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/:event_id (index.js:L22004) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `events`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/events/:event_id (index.js:L22004) |
| 1 / ROL0001 | admin | Unmapped (path family: `visitor-purposes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/visitor-purposes (index.js:L22068) |
| 2 / ROL0002 | teacher | Unmapped (path family: `visitor-purposes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/visitor-purposes (index.js:L22068) |
| 7 / ROL0003 | principle | Unmapped (path family: `visitor-purposes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/visitor-purposes (index.js:L22068) |
| 8 / ROL0004 | manager | Unmapped (path family: `visitor-purposes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/visitor-purposes (index.js:L22068) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `visitor-purposes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/visitor-purposes (index.js:L22068) |
| 1 / ROL0001 | admin | Unmapped (path family: `visitor-purposes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/visitor-purposes/:id (index.js:L22092) |
| 2 / ROL0002 | teacher | Unmapped (path family: `visitor-purposes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/visitor-purposes/:id (index.js:L22092) |
| 7 / ROL0003 | principle | Unmapped (path family: `visitor-purposes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/visitor-purposes/:id (index.js:L22092) |
| 8 / ROL0004 | manager | Unmapped (path family: `visitor-purposes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/visitor-purposes/:id (index.js:L22092) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `visitor-purposes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/visitor-purposes/:id (index.js:L22092) |
| 1 / ROL0001 | admin | Unmapped (path family: `visitor-purposes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/visitor-purposes (index.js:L22134) |
| 2 / ROL0002 | teacher | Unmapped (path family: `visitor-purposes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/visitor-purposes (index.js:L22134) |
| 7 / ROL0003 | principle | Unmapped (path family: `visitor-purposes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/visitor-purposes (index.js:L22134) |
| 8 / ROL0004 | manager | Unmapped (path family: `visitor-purposes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/visitor-purposes (index.js:L22134) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `visitor-purposes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/visitor-purposes (index.js:L22134) |
| 1 / ROL0001 | admin | Unmapped (path family: `visitor-purposes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/visitor-purposes/:id (index.js:L22186) |
| 2 / ROL0002 | teacher | Unmapped (path family: `visitor-purposes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/visitor-purposes/:id (index.js:L22186) |
| 7 / ROL0003 | principle | Unmapped (path family: `visitor-purposes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/visitor-purposes/:id (index.js:L22186) |
| 8 / ROL0004 | manager | Unmapped (path family: `visitor-purposes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/visitor-purposes/:id (index.js:L22186) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `visitor-purposes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/visitor-purposes/:id (index.js:L22186) |
| 1 / ROL0001 | admin | Unmapped (path family: `visitor-purposes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/visitor-purposes/:id (index.js:L22229) |
| 2 / ROL0002 | teacher | Unmapped (path family: `visitor-purposes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/visitor-purposes/:id (index.js:L22229) |
| 7 / ROL0003 | principle | Unmapped (path family: `visitor-purposes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/visitor-purposes/:id (index.js:L22229) |
| 8 / ROL0004 | manager | Unmapped (path family: `visitor-purposes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/visitor-purposes/:id (index.js:L22229) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `visitor-purposes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/visitor-purposes/:id (index.js:L22229) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-members`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-members (index.js:L22293) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-members`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-members (index.js:L22293) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-members`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-members (index.js:L22293) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-members`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-members (index.js:L22293) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-members`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-members (index.js:L22293) |
| 1 / ROL0001 | admin | Unmapped (path family: `designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/designations (index.js:L22323) |
| 2 / ROL0002 | teacher | Unmapped (path family: `designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/designations (index.js:L22323) |
| 7 / ROL0003 | principle | Unmapped (path family: `designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/designations (index.js:L22323) |
| 8 / ROL0004 | manager | Unmapped (path family: `designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/designations (index.js:L22323) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `designations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/designations (index.js:L22323) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-departments (index.js:L22338) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-departments (index.js:L22338) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-departments (index.js:L22338) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-departments (index.js:L22338) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-departments (index.js:L22338) |
| 1 / ROL0001 | admin | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/visitors (index.js:L22353) |
| 2 / ROL0002 | teacher | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/visitors (index.js:L22353) |
| 7 / ROL0003 | principle | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/visitors (index.js:L22353) |
| 8 / ROL0004 | manager | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/visitors (index.js:L22353) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/visitors (index.js:L22353) |
| 1 / ROL0001 | admin | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/visitors/checkin (index.js:L22395) |
| 2 / ROL0002 | teacher | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/visitors/checkin (index.js:L22395) |
| 7 / ROL0003 | principle | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/visitors/checkin (index.js:L22395) |
| 8 / ROL0004 | manager | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/visitors/checkin (index.js:L22395) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/visitors/checkin (index.js:L22395) |
| 1 / ROL0001 | admin | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/visitors/checkout/:visitor_id (index.js:L22477) |
| 2 / ROL0002 | teacher | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/visitors/checkout/:visitor_id (index.js:L22477) |
| 7 / ROL0003 | principle | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/visitors/checkout/:visitor_id (index.js:L22477) |
| 8 / ROL0004 | manager | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/visitors/checkout/:visitor_id (index.js:L22477) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/visitors/checkout/:visitor_id (index.js:L22477) |
| 1 / ROL0001 | admin | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/visitors/:visitor_id (index.js:L22540) |
| 2 / ROL0002 | teacher | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/visitors/:visitor_id (index.js:L22540) |
| 7 / ROL0003 | principle | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/visitors/:visitor_id (index.js:L22540) |
| 8 / ROL0004 | manager | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/visitors/:visitor_id (index.js:L22540) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/visitors/:visitor_id (index.js:L22540) |
| 1 / ROL0001 | admin | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/visitors/:visitor_id (index.js:L22602) |
| 2 / ROL0002 | teacher | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/visitors/:visitor_id (index.js:L22602) |
| 7 / ROL0003 | principle | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/visitors/:visitor_id (index.js:L22602) |
| 8 / ROL0004 | manager | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/visitors/:visitor_id (index.js:L22602) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/visitors/:visitor_id (index.js:L22602) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-by-department`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-by-department/:department_id (index.js:L22648) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-by-department`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-by-department/:department_id (index.js:L22648) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-by-department`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-by-department/:department_id (index.js:L22648) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-by-department`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-by-department/:department_id (index.js:L22648) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-by-department`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-by-department/:department_id (index.js:L22648) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-departments (index.js:L22697) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-departments (index.js:L22697) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-departments (index.js:L22697) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-departments (index.js:L22697) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-departments`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-departments (index.js:L22697) |
| 1 / ROL0001 | admin | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/visitors/checkin (index.js:L22709) |
| 2 / ROL0002 | teacher | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/visitors/checkin (index.js:L22709) |
| 7 / ROL0003 | principle | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/visitors/checkin (index.js:L22709) |
| 8 / ROL0004 | manager | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/visitors/checkin (index.js:L22709) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/visitors/checkin (index.js:L22709) |
| 1 / ROL0001 | admin | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/visitors/checkout/:visitor_id (index.js:L22746) |
| 2 / ROL0002 | teacher | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/visitors/checkout/:visitor_id (index.js:L22746) |
| 7 / ROL0003 | principle | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/visitors/checkout/:visitor_id (index.js:L22746) |
| 8 / ROL0004 | manager | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/visitors/checkout/:visitor_id (index.js:L22746) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `visitors`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/visitors/checkout/:visitor_id (index.js:L22746) |
| 1 / ROL0001 | admin | Unmapped (path family: `holiday-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holiday-types (index.js:L22780) |
| 2 / ROL0002 | teacher | Unmapped (path family: `holiday-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holiday-types (index.js:L22780) |
| 7 / ROL0003 | principle | Unmapped (path family: `holiday-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holiday-types (index.js:L22780) |
| 8 / ROL0004 | manager | Unmapped (path family: `holiday-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holiday-types (index.js:L22780) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `holiday-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holiday-types (index.js:L22780) |
| 1 / ROL0001 | admin | Unmapped (path family: `holiday-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holiday-types/:id (index.js:L22809) |
| 2 / ROL0002 | teacher | Unmapped (path family: `holiday-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holiday-types/:id (index.js:L22809) |
| 7 / ROL0003 | principle | Unmapped (path family: `holiday-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holiday-types/:id (index.js:L22809) |
| 8 / ROL0004 | manager | Unmapped (path family: `holiday-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holiday-types/:id (index.js:L22809) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `holiday-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holiday-types/:id (index.js:L22809) |
| 1 / ROL0001 | admin | Unmapped (path family: `holiday-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/holiday-types (index.js:L22851) |
| 2 / ROL0002 | teacher | Unmapped (path family: `holiday-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/holiday-types (index.js:L22851) |
| 7 / ROL0003 | principle | Unmapped (path family: `holiday-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/holiday-types (index.js:L22851) |
| 8 / ROL0004 | manager | Unmapped (path family: `holiday-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/holiday-types (index.js:L22851) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `holiday-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/holiday-types (index.js:L22851) |
| 1 / ROL0001 | admin | Unmapped (path family: `holiday-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/holiday-types/:id (index.js:L22905) |
| 2 / ROL0002 | teacher | Unmapped (path family: `holiday-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/holiday-types/:id (index.js:L22905) |
| 7 / ROL0003 | principle | Unmapped (path family: `holiday-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/holiday-types/:id (index.js:L22905) |
| 8 / ROL0004 | manager | Unmapped (path family: `holiday-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/holiday-types/:id (index.js:L22905) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `holiday-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/holiday-types/:id (index.js:L22905) |
| 1 / ROL0001 | admin | Unmapped (path family: `holiday-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/holiday-types/:id (index.js:L22952) |
| 2 / ROL0002 | teacher | Unmapped (path family: `holiday-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/holiday-types/:id (index.js:L22952) |
| 7 / ROL0003 | principle | Unmapped (path family: `holiday-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/holiday-types/:id (index.js:L22952) |
| 8 / ROL0004 | manager | Unmapped (path family: `holiday-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/holiday-types/:id (index.js:L22952) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `holiday-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/holiday-types/:id (index.js:L22952) |
| 1 / ROL0001 | admin | Unmapped (path family: `holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holidays (index.js:L23019) |
| 2 / ROL0002 | teacher | Unmapped (path family: `holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holidays (index.js:L23019) |
| 7 / ROL0003 | principle | Unmapped (path family: `holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holidays (index.js:L23019) |
| 8 / ROL0004 | manager | Unmapped (path family: `holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holidays (index.js:L23019) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holidays (index.js:L23019) |
| 1 / ROL0001 | admin | Unmapped (path family: `holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holidays/:id (index.js:L23055) |
| 2 / ROL0002 | teacher | Unmapped (path family: `holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holidays/:id (index.js:L23055) |
| 7 / ROL0003 | principle | Unmapped (path family: `holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holidays/:id (index.js:L23055) |
| 8 / ROL0004 | manager | Unmapped (path family: `holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holidays/:id (index.js:L23055) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holidays/:id (index.js:L23055) |
| 1 / ROL0001 | admin | Unmapped (path family: `holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/holidays (index.js:L23074) |
| 2 / ROL0002 | teacher | Unmapped (path family: `holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/holidays (index.js:L23074) |
| 7 / ROL0003 | principle | Unmapped (path family: `holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/holidays (index.js:L23074) |
| 8 / ROL0004 | manager | Unmapped (path family: `holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/holidays (index.js:L23074) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/holidays (index.js:L23074) |
| 1 / ROL0001 | admin | Unmapped (path family: `holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/holidays/:id (index.js:L23162) |
| 2 / ROL0002 | teacher | Unmapped (path family: `holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/holidays/:id (index.js:L23162) |
| 7 / ROL0003 | principle | Unmapped (path family: `holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/holidays/:id (index.js:L23162) |
| 8 / ROL0004 | manager | Unmapped (path family: `holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/holidays/:id (index.js:L23162) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/holidays/:id (index.js:L23162) |
| 1 / ROL0001 | admin | Unmapped (path family: `holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/holidays/:id (index.js:L23251) |
| 2 / ROL0002 | teacher | Unmapped (path family: `holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/holidays/:id (index.js:L23251) |
| 7 / ROL0003 | principle | Unmapped (path family: `holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/holidays/:id (index.js:L23251) |
| 8 / ROL0004 | manager | Unmapped (path family: `holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/holidays/:id (index.js:L23251) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `holidays`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/holidays/:id (index.js:L23251) |
| 1 / ROL0001 | admin | Unmapped (path family: `holiday-check`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holiday-check (index.js:L23308) |
| 2 / ROL0002 | teacher | Unmapped (path family: `holiday-check`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holiday-check (index.js:L23308) |
| 7 / ROL0003 | principle | Unmapped (path family: `holiday-check`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holiday-check (index.js:L23308) |
| 8 / ROL0004 | manager | Unmapped (path family: `holiday-check`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holiday-check (index.js:L23308) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `holiday-check`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holiday-check (index.js:L23308) |
| 1 / ROL0001 | admin | Unmapped (path family: `holidays-by-year`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holidays-by-year (index.js:L23367) |
| 2 / ROL0002 | teacher | Unmapped (path family: `holidays-by-year`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holidays-by-year (index.js:L23367) |
| 7 / ROL0003 | principle | Unmapped (path family: `holidays-by-year`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holidays-by-year (index.js:L23367) |
| 8 / ROL0004 | manager | Unmapped (path family: `holidays-by-year`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holidays-by-year (index.js:L23367) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `holidays-by-year`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holidays-by-year (index.js:L23367) |
| 1 / ROL0001 | admin | Unmapped (path family: `holidays-by-type`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holidays-by-type/:type_id (index.js:L23397) |
| 2 / ROL0002 | teacher | Unmapped (path family: `holidays-by-type`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holidays-by-type/:type_id (index.js:L23397) |
| 7 / ROL0003 | principle | Unmapped (path family: `holidays-by-type`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holidays-by-type/:type_id (index.js:L23397) |
| 8 / ROL0004 | manager | Unmapped (path family: `holidays-by-type`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holidays-by-type/:type_id (index.js:L23397) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `holidays-by-type`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holidays-by-type/:type_id (index.js:L23397) |
| 1 / ROL0001 | admin | Unmapped (path family: `holiday-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holiday-summary (index.js:L23420) |
| 2 / ROL0002 | teacher | Unmapped (path family: `holiday-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holiday-summary (index.js:L23420) |
| 7 / ROL0003 | principle | Unmapped (path family: `holiday-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holiday-summary (index.js:L23420) |
| 8 / ROL0004 | manager | Unmapped (path family: `holiday-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holiday-summary (index.js:L23420) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `holiday-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/holiday-summary (index.js:L23420) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-bank-details`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-bank-details/:employee_id (index.js:L23475) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-bank-details`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-bank-details/:employee_id (index.js:L23475) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-bank-details`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-bank-details/:employee_id (index.js:L23475) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-bank-details`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-bank-details/:employee_id (index.js:L23475) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-bank-details`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-bank-details/:employee_id (index.js:L23475) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-bank-details`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-bank-details (index.js:L23486) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-bank-details`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-bank-details (index.js:L23486) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-bank-details`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-bank-details (index.js:L23486) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-bank-details`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-bank-details (index.js:L23486) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-bank-details`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/staff-bank-details (index.js:L23486) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-bank-details`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-bank-details/:employee_id (index.js:L23518) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-bank-details`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-bank-details/:employee_id (index.js:L23518) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-bank-details`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-bank-details/:employee_id (index.js:L23518) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-bank-details`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-bank-details/:employee_id (index.js:L23518) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-bank-details`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/staff-bank-details/:employee_id (index.js:L23518) |
| 1 / ROL0001 | admin | Unmapped (path family: `notices`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/notices (index.js:L23896) |
| 2 / ROL0002 | teacher | Unmapped (path family: `notices`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/notices (index.js:L23896) |
| 7 / ROL0003 | principle | Unmapped (path family: `notices`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/notices (index.js:L23896) |
| 8 / ROL0004 | manager | Unmapped (path family: `notices`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/notices (index.js:L23896) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `notices`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/notices (index.js:L23896) |
| 1 / ROL0001 | admin | Unmapped (path family: `notices`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/notices (index.js:L23932) |
| 2 / ROL0002 | teacher | Unmapped (path family: `notices`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/notices (index.js:L23932) |
| 7 / ROL0003 | principle | Unmapped (path family: `notices`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/notices (index.js:L23932) |
| 8 / ROL0004 | manager | Unmapped (path family: `notices`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/notices (index.js:L23932) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `notices`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/notices (index.js:L23932) |
| 1 / ROL0001 | admin | Unmapped (path family: `notices`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/notices/:notice_id (index.js:L24040) |
| 2 / ROL0002 | teacher | Unmapped (path family: `notices`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/notices/:notice_id (index.js:L24040) |
| 7 / ROL0003 | principle | Unmapped (path family: `notices`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/notices/:notice_id (index.js:L24040) |
| 8 / ROL0004 | manager | Unmapped (path family: `notices`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/notices/:notice_id (index.js:L24040) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `notices`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/notices/:notice_id (index.js:L24040) |
| 1 / ROL0001 | admin | Unmapped (path family: `notices`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/notices/:notice_id (index.js:L24167) |
| 2 / ROL0002 | teacher | Unmapped (path family: `notices`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/notices/:notice_id (index.js:L24167) |
| 7 / ROL0003 | principle | Unmapped (path family: `notices`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/notices/:notice_id (index.js:L24167) |
| 8 / ROL0004 | manager | Unmapped (path family: `notices`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/notices/:notice_id (index.js:L24167) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `notices`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/notices/:notice_id (index.js:L24167) |
| 1 / ROL0001 | admin | Unmapped (path family: `notices`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/notices/stats (index.js:L24227) |
| 2 / ROL0002 | teacher | Unmapped (path family: `notices`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/notices/stats (index.js:L24227) |
| 7 / ROL0003 | principle | Unmapped (path family: `notices`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/notices/stats (index.js:L24227) |
| 8 / ROL0004 | manager | Unmapped (path family: `notices`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/notices/stats (index.js:L24227) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `notices`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/notices/stats (index.js:L24227) |
| 1 / ROL0001 | admin | Unmapped (path family: `live-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/live-classes (index.js:L24342) |
| 2 / ROL0002 | teacher | Unmapped (path family: `live-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/live-classes (index.js:L24342) |
| 7 / ROL0003 | principle | Unmapped (path family: `live-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/live-classes (index.js:L24342) |
| 8 / ROL0004 | manager | Unmapped (path family: `live-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/live-classes (index.js:L24342) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `live-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/live-classes (index.js:L24342) |
| 1 / ROL0001 | admin | Unmapped (path family: `upcoming-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/upcoming-classes (index.js:L24438) |
| 2 / ROL0002 | teacher | Unmapped (path family: `upcoming-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/upcoming-classes (index.js:L24438) |
| 7 / ROL0003 | principle | Unmapped (path family: `upcoming-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/upcoming-classes (index.js:L24438) |
| 8 / ROL0004 | manager | Unmapped (path family: `upcoming-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/upcoming-classes (index.js:L24438) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `upcoming-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/upcoming-classes (index.js:L24438) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-recordings`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-recordings (index.js:L24535) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-recordings`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-recordings (index.js:L24535) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-recordings`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-recordings (index.js:L24535) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-recordings`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-recordings (index.js:L24535) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-recordings`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-recordings (index.js:L24535) |
| 1 / ROL0001 | admin | Unmapped (path family: `quizzes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/quizzes (index.js:L24618) |
| 2 / ROL0002 | teacher | Unmapped (path family: `quizzes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/quizzes (index.js:L24618) |
| 7 / ROL0003 | principle | Unmapped (path family: `quizzes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/quizzes (index.js:L24618) |
| 8 / ROL0004 | manager | Unmapped (path family: `quizzes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/quizzes (index.js:L24618) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `quizzes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/quizzes (index.js:L24618) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-stats`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-stats (index.js:L24711) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-stats`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-stats (index.js:L24711) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-stats`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-stats (index.js:L24711) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-stats`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-stats (index.js:L24711) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-stats`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-stats (index.js:L24711) |
| 1 / ROL0001 | admin | Unmapped (path family: `live-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/live-classes (index.js:L24781) |
| 2 / ROL0002 | teacher | Unmapped (path family: `live-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/live-classes (index.js:L24781) |
| 7 / ROL0003 | principle | Unmapped (path family: `live-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/live-classes (index.js:L24781) |
| 8 / ROL0004 | manager | Unmapped (path family: `live-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/live-classes (index.js:L24781) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `live-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/live-classes (index.js:L24781) |
| 1 / ROL0001 | admin | Unmapped (path family: `live-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/live-classes/:class_id (index.js:L24830) |
| 2 / ROL0002 | teacher | Unmapped (path family: `live-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/live-classes/:class_id (index.js:L24830) |
| 7 / ROL0003 | principle | Unmapped (path family: `live-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/live-classes/:class_id (index.js:L24830) |
| 8 / ROL0004 | manager | Unmapped (path family: `live-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/live-classes/:class_id (index.js:L24830) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `live-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/live-classes/:class_id (index.js:L24830) |
| 1 / ROL0001 | admin | Unmapped (path family: `live-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/live-classes/:class_id (index.js:L24876) |
| 2 / ROL0002 | teacher | Unmapped (path family: `live-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/live-classes/:class_id (index.js:L24876) |
| 7 / ROL0003 | principle | Unmapped (path family: `live-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/live-classes/:class_id (index.js:L24876) |
| 8 / ROL0004 | manager | Unmapped (path family: `live-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/live-classes/:class_id (index.js:L24876) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `live-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/live-classes/:class_id (index.js:L24876) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-recordings`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/class-recordings (index.js:L24907) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-recordings`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/class-recordings (index.js:L24907) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-recordings`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/class-recordings (index.js:L24907) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-recordings`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/class-recordings (index.js:L24907) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-recordings`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/class-recordings (index.js:L24907) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-recordings`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/class-recordings/:recording_id (index.js:L25007) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-recordings`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/class-recordings/:recording_id (index.js:L25007) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-recordings`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/class-recordings/:recording_id (index.js:L25007) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-recordings`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/class-recordings/:recording_id (index.js:L25007) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-recordings`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/class-recordings/:recording_id (index.js:L25007) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-recordings`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/class-recordings/:recording_id (index.js:L25110) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-recordings`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/class-recordings/:recording_id (index.js:L25110) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-recordings`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/class-recordings/:recording_id (index.js:L25110) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-recordings`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/class-recordings/:recording_id (index.js:L25110) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-recordings`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/class-recordings/:recording_id (index.js:L25110) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-recordings`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-recordings/:recording_id (index.js:L25171) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-recordings`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-recordings/:recording_id (index.js:L25171) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-recordings`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-recordings/:recording_id (index.js:L25171) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-recordings`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-recordings/:recording_id (index.js:L25171) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-recordings`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-recordings/:recording_id (index.js:L25171) |
| 1 / ROL0001 | admin | Unmapped (path family: `quizzes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/quizzes (index.js:L25223) |
| 2 / ROL0002 | teacher | Unmapped (path family: `quizzes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/quizzes (index.js:L25223) |
| 7 / ROL0003 | principle | Unmapped (path family: `quizzes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/quizzes (index.js:L25223) |
| 8 / ROL0004 | manager | Unmapped (path family: `quizzes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/quizzes (index.js:L25223) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `quizzes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/quizzes (index.js:L25223) |
| 1 / ROL0001 | admin | Unmapped (path family: `quizzes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/quizzes/:quiz_id (index.js:L25290) |
| 2 / ROL0002 | teacher | Unmapped (path family: `quizzes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/quizzes/:quiz_id (index.js:L25290) |
| 7 / ROL0003 | principle | Unmapped (path family: `quizzes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/quizzes/:quiz_id (index.js:L25290) |
| 8 / ROL0004 | manager | Unmapped (path family: `quizzes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/quizzes/:quiz_id (index.js:L25290) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `quizzes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/quizzes/:quiz_id (index.js:L25290) |
| 1 / ROL0001 | admin | Unmapped (path family: `quizzes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/quizzes/:quiz_id (index.js:L25338) |
| 2 / ROL0002 | teacher | Unmapped (path family: `quizzes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/quizzes/:quiz_id (index.js:L25338) |
| 7 / ROL0003 | principle | Unmapped (path family: `quizzes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/quizzes/:quiz_id (index.js:L25338) |
| 8 / ROL0004 | manager | Unmapped (path family: `quizzes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/quizzes/:quiz_id (index.js:L25338) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `quizzes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/quizzes/:quiz_id (index.js:L25338) |
| 1 / ROL0001 | admin | Unmapped (path family: `class-stats`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-stats (index.js:L25370) |
| 2 / ROL0002 | teacher | Unmapped (path family: `class-stats`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-stats (index.js:L25370) |
| 7 / ROL0003 | principle | Unmapped (path family: `class-stats`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-stats (index.js:L25370) |
| 8 / ROL0004 | manager | Unmapped (path family: `class-stats`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-stats (index.js:L25370) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `class-stats`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/class-stats (index.js:L25370) |
| 1 / ROL0001 | admin | Unmapped (path family: `upcoming-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/upcoming-classes (index.js:L25386) |
| 2 / ROL0002 | teacher | Unmapped (path family: `upcoming-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/upcoming-classes (index.js:L25386) |
| 7 / ROL0003 | principle | Unmapped (path family: `upcoming-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/upcoming-classes (index.js:L25386) |
| 8 / ROL0004 | manager | Unmapped (path family: `upcoming-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/upcoming-classes (index.js:L25386) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `upcoming-classes`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/upcoming-classes (index.js:L25386) |
| 1 / ROL0001 | admin | Unmapped (path family: `fee-session-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-session-report (index.js:L25417) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fee-session-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-session-report (index.js:L25417) |
| 7 / ROL0003 | principle | Unmapped (path family: `fee-session-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-session-report (index.js:L25417) |
| 8 / ROL0004 | manager | Unmapped (path family: `fee-session-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-session-report (index.js:L25417) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fee-session-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-session-report (index.js:L25417) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-monthly-attendance-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-monthly-attendance-report (index.js:L25506) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-monthly-attendance-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-monthly-attendance-report (index.js:L25506) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-monthly-attendance-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-monthly-attendance-report (index.js:L25506) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-monthly-attendance-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-monthly-attendance-report (index.js:L25506) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-monthly-attendance-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-monthly-attendance-report (index.js:L25506) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff-monthly-attendance-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-monthly-attendance-report (index.js:L25591) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff-monthly-attendance-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-monthly-attendance-report (index.js:L25591) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff-monthly-attendance-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-monthly-attendance-report (index.js:L25591) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff-monthly-attendance-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-monthly-attendance-report (index.js:L25591) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff-monthly-attendance-report`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/staff-monthly-attendance-report (index.js:L25591) |
| 1 / ROL0001 | admin | Unmapped (path family: `school-staff-by-roles`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/school-staff-by-roles (index.js:L25676) |
| 2 / ROL0002 | teacher | Unmapped (path family: `school-staff-by-roles`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/school-staff-by-roles (index.js:L25676) |
| 7 / ROL0003 | principle | Unmapped (path family: `school-staff-by-roles`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/school-staff-by-roles (index.js:L25676) |
| 8 / ROL0004 | manager | Unmapped (path family: `school-staff-by-roles`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/school-staff-by-roles (index.js:L25676) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `school-staff-by-roles`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/school-staff-by-roles (index.js:L25676) |
| 1 / ROL0001 | admin | Unmapped (path family: `auto-update-school-profile`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/auto-update-school-profile (index.js:L25745) |
| 2 / ROL0002 | teacher | Unmapped (path family: `auto-update-school-profile`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/auto-update-school-profile (index.js:L25745) |
| 7 / ROL0003 | principle | Unmapped (path family: `auto-update-school-profile`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/auto-update-school-profile (index.js:L25745) |
| 8 / ROL0004 | manager | Unmapped (path family: `auto-update-school-profile`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/auto-update-school-profile (index.js:L25745) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `auto-update-school-profile`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/auto-update-school-profile (index.js:L25745) |
| 1 / ROL0001 | admin | Unmapped (path family: `qualifications`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/qualifications (index.js:L25845) |
| 2 / ROL0002 | teacher | Unmapped (path family: `qualifications`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/qualifications (index.js:L25845) |
| 7 / ROL0003 | principle | Unmapped (path family: `qualifications`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/qualifications (index.js:L25845) |
| 8 / ROL0004 | manager | Unmapped (path family: `qualifications`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/qualifications (index.js:L25845) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `qualifications`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/qualifications (index.js:L25845) |
| 1 / ROL0001 | admin | Unmapped (path family: `qualifications`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/qualifications/:id (index.js:L25865) |
| 2 / ROL0002 | teacher | Unmapped (path family: `qualifications`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/qualifications/:id (index.js:L25865) |
| 7 / ROL0003 | principle | Unmapped (path family: `qualifications`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/qualifications/:id (index.js:L25865) |
| 8 / ROL0004 | manager | Unmapped (path family: `qualifications`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/qualifications/:id (index.js:L25865) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `qualifications`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/qualifications/:id (index.js:L25865) |
| 1 / ROL0001 | admin | Unmapped (path family: `qualifications`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/qualifications (index.js:L25892) |
| 2 / ROL0002 | teacher | Unmapped (path family: `qualifications`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/qualifications (index.js:L25892) |
| 7 / ROL0003 | principle | Unmapped (path family: `qualifications`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/qualifications (index.js:L25892) |
| 8 / ROL0004 | manager | Unmapped (path family: `qualifications`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/qualifications (index.js:L25892) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `qualifications`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/qualifications (index.js:L25892) |
| 1 / ROL0001 | admin | Unmapped (path family: `qualifications`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/qualifications/:id (index.js:L25980) |
| 2 / ROL0002 | teacher | Unmapped (path family: `qualifications`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/qualifications/:id (index.js:L25980) |
| 7 / ROL0003 | principle | Unmapped (path family: `qualifications`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/qualifications/:id (index.js:L25980) |
| 8 / ROL0004 | manager | Unmapped (path family: `qualifications`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/qualifications/:id (index.js:L25980) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `qualifications`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/qualifications/:id (index.js:L25980) |
| 1 / ROL0001 | admin | Unmapped (path family: `qualifications`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/qualifications/:id (index.js:L26044) |
| 2 / ROL0002 | teacher | Unmapped (path family: `qualifications`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/qualifications/:id (index.js:L26044) |
| 7 / ROL0003 | principle | Unmapped (path family: `qualifications`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/qualifications/:id (index.js:L26044) |
| 8 / ROL0004 | manager | Unmapped (path family: `qualifications`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/qualifications/:id (index.js:L26044) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `qualifications`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/qualifications/:id (index.js:L26044) |
| 1 / ROL0001 | admin | Unmapped (path family: `qualifications-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/qualifications-summary (index.js:L26099) |
| 2 / ROL0002 | teacher | Unmapped (path family: `qualifications-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/qualifications-summary (index.js:L26099) |
| 7 / ROL0003 | principle | Unmapped (path family: `qualifications-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/qualifications-summary (index.js:L26099) |
| 8 / ROL0004 | manager | Unmapped (path family: `qualifications-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/qualifications-summary (index.js:L26099) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `qualifications-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/qualifications-summary (index.js:L26099) |
| 1 / ROL0001 | admin | Unmapped (path family: `occupations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/occupations (index.js:L26132) |
| 2 / ROL0002 | teacher | Unmapped (path family: `occupations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/occupations (index.js:L26132) |
| 7 / ROL0003 | principle | Unmapped (path family: `occupations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/occupations (index.js:L26132) |
| 8 / ROL0004 | manager | Unmapped (path family: `occupations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/occupations (index.js:L26132) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `occupations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/occupations (index.js:L26132) |
| 1 / ROL0001 | admin | Unmapped (path family: `occupations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/occupations/:id (index.js:L26152) |
| 2 / ROL0002 | teacher | Unmapped (path family: `occupations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/occupations/:id (index.js:L26152) |
| 7 / ROL0003 | principle | Unmapped (path family: `occupations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/occupations/:id (index.js:L26152) |
| 8 / ROL0004 | manager | Unmapped (path family: `occupations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/occupations/:id (index.js:L26152) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `occupations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/occupations/:id (index.js:L26152) |
| 1 / ROL0001 | admin | Unmapped (path family: `occupations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/occupations (index.js:L26178) |
| 2 / ROL0002 | teacher | Unmapped (path family: `occupations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/occupations (index.js:L26178) |
| 7 / ROL0003 | principle | Unmapped (path family: `occupations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/occupations (index.js:L26178) |
| 8 / ROL0004 | manager | Unmapped (path family: `occupations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/occupations (index.js:L26178) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `occupations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/occupations (index.js:L26178) |
| 1 / ROL0001 | admin | Unmapped (path family: `occupations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/occupations/:id (index.js:L26264) |
| 2 / ROL0002 | teacher | Unmapped (path family: `occupations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/occupations/:id (index.js:L26264) |
| 7 / ROL0003 | principle | Unmapped (path family: `occupations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/occupations/:id (index.js:L26264) |
| 8 / ROL0004 | manager | Unmapped (path family: `occupations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/occupations/:id (index.js:L26264) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `occupations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/occupations/:id (index.js:L26264) |
| 1 / ROL0001 | admin | Unmapped (path family: `occupations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/occupations/:id (index.js:L26336) |
| 2 / ROL0002 | teacher | Unmapped (path family: `occupations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/occupations/:id (index.js:L26336) |
| 7 / ROL0003 | principle | Unmapped (path family: `occupations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/occupations/:id (index.js:L26336) |
| 8 / ROL0004 | manager | Unmapped (path family: `occupations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/occupations/:id (index.js:L26336) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `occupations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/occupations/:id (index.js:L26336) |
| 1 / ROL0001 | admin | Unmapped (path family: `occupations-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/occupations-summary (index.js:L26391) |
| 2 / ROL0002 | teacher | Unmapped (path family: `occupations-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/occupations-summary (index.js:L26391) |
| 7 / ROL0003 | principle | Unmapped (path family: `occupations-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/occupations-summary (index.js:L26391) |
| 8 / ROL0004 | manager | Unmapped (path family: `occupations-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/occupations-summary (index.js:L26391) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `occupations-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/occupations-summary (index.js:L26391) |
| 1 / ROL0001 | admin | Unmapped (path family: `guardian-relations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/guardian-relations (index.js:L26423) |
| 2 / ROL0002 | teacher | Unmapped (path family: `guardian-relations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/guardian-relations (index.js:L26423) |
| 7 / ROL0003 | principle | Unmapped (path family: `guardian-relations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/guardian-relations (index.js:L26423) |
| 8 / ROL0004 | manager | Unmapped (path family: `guardian-relations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/guardian-relations (index.js:L26423) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `guardian-relations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/guardian-relations (index.js:L26423) |
| 1 / ROL0001 | admin | Unmapped (path family: `guardian-relations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/guardian-relations/:id (index.js:L26443) |
| 2 / ROL0002 | teacher | Unmapped (path family: `guardian-relations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/guardian-relations/:id (index.js:L26443) |
| 7 / ROL0003 | principle | Unmapped (path family: `guardian-relations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/guardian-relations/:id (index.js:L26443) |
| 8 / ROL0004 | manager | Unmapped (path family: `guardian-relations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/guardian-relations/:id (index.js:L26443) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `guardian-relations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/guardian-relations/:id (index.js:L26443) |
| 1 / ROL0001 | admin | Unmapped (path family: `guardian-relations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/guardian-relations (index.js:L26469) |
| 2 / ROL0002 | teacher | Unmapped (path family: `guardian-relations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/guardian-relations (index.js:L26469) |
| 7 / ROL0003 | principle | Unmapped (path family: `guardian-relations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/guardian-relations (index.js:L26469) |
| 8 / ROL0004 | manager | Unmapped (path family: `guardian-relations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/guardian-relations (index.js:L26469) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `guardian-relations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/guardian-relations (index.js:L26469) |
| 1 / ROL0001 | admin | Unmapped (path family: `guardian-relations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/guardian-relations/:id (index.js:L26555) |
| 2 / ROL0002 | teacher | Unmapped (path family: `guardian-relations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/guardian-relations/:id (index.js:L26555) |
| 7 / ROL0003 | principle | Unmapped (path family: `guardian-relations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/guardian-relations/:id (index.js:L26555) |
| 8 / ROL0004 | manager | Unmapped (path family: `guardian-relations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/guardian-relations/:id (index.js:L26555) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `guardian-relations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/guardian-relations/:id (index.js:L26555) |
| 1 / ROL0001 | admin | Unmapped (path family: `guardian-relations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/guardian-relations/:id (index.js:L26614) |
| 2 / ROL0002 | teacher | Unmapped (path family: `guardian-relations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/guardian-relations/:id (index.js:L26614) |
| 7 / ROL0003 | principle | Unmapped (path family: `guardian-relations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/guardian-relations/:id (index.js:L26614) |
| 8 / ROL0004 | manager | Unmapped (path family: `guardian-relations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/guardian-relations/:id (index.js:L26614) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `guardian-relations`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/guardian-relations/:id (index.js:L26614) |
| 1 / ROL0001 | admin | Unmapped (path family: `guardian-relations-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/guardian-relations-summary (index.js:L26698) |
| 2 / ROL0002 | teacher | Unmapped (path family: `guardian-relations-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/guardian-relations-summary (index.js:L26698) |
| 7 / ROL0003 | principle | Unmapped (path family: `guardian-relations-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/guardian-relations-summary (index.js:L26698) |
| 8 / ROL0004 | manager | Unmapped (path family: `guardian-relations-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/guardian-relations-summary (index.js:L26698) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `guardian-relations-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/guardian-relations-summary (index.js:L26698) |
| 1 / ROL0001 | admin | Unmapped (path family: `fee-names`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-names (index.js:L26732) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fee-names`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-names (index.js:L26732) |
| 7 / ROL0003 | principle | Unmapped (path family: `fee-names`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-names (index.js:L26732) |
| 8 / ROL0004 | manager | Unmapped (path family: `fee-names`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-names (index.js:L26732) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fee-names`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-names (index.js:L26732) |
| 1 / ROL0001 | admin | Unmapped (path family: `fee-names`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-names/:id (index.js:L26747) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fee-names`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-names/:id (index.js:L26747) |
| 7 / ROL0003 | principle | Unmapped (path family: `fee-names`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-names/:id (index.js:L26747) |
| 8 / ROL0004 | manager | Unmapped (path family: `fee-names`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-names/:id (index.js:L26747) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fee-names`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-names/:id (index.js:L26747) |
| 1 / ROL0001 | admin | Unmapped (path family: `fee-names`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/fee-names (index.js:L26799) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fee-names`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/fee-names (index.js:L26799) |
| 7 / ROL0003 | principle | Unmapped (path family: `fee-names`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/fee-names (index.js:L26799) |
| 8 / ROL0004 | manager | Unmapped (path family: `fee-names`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/fee-names (index.js:L26799) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fee-names`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/fee-names (index.js:L26799) |
| 1 / ROL0001 | admin | Unmapped (path family: `fee-names`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/fee-names/:id (index.js:L26859) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fee-names`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/fee-names/:id (index.js:L26859) |
| 7 / ROL0003 | principle | Unmapped (path family: `fee-names`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/fee-names/:id (index.js:L26859) |
| 8 / ROL0004 | manager | Unmapped (path family: `fee-names`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/fee-names/:id (index.js:L26859) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fee-names`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/fee-names/:id (index.js:L26859) |
| 1 / ROL0001 | admin | Unmapped (path family: `fee-names`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/fee-names/:id (index.js:L26915) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fee-names`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/fee-names/:id (index.js:L26915) |
| 7 / ROL0003 | principle | Unmapped (path family: `fee-names`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/fee-names/:id (index.js:L26915) |
| 8 / ROL0004 | manager | Unmapped (path family: `fee-names`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/fee-names/:id (index.js:L26915) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fee-names`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/fee-names/:id (index.js:L26915) |
| 1 / ROL0001 | admin | Unmapped (path family: `fee-names-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-names-summary (index.js:L26963) |
| 2 / ROL0002 | teacher | Unmapped (path family: `fee-names-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-names-summary (index.js:L26963) |
| 7 / ROL0003 | principle | Unmapped (path family: `fee-names-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-names-summary (index.js:L26963) |
| 8 / ROL0004 | manager | Unmapped (path family: `fee-names-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-names-summary (index.js:L26963) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `fee-names-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/fee-names-summary (index.js:L26963) |
| 1 / ROL0001 | admin | Unmapped (path family: `super-admin`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/super-admin/login (index.js:L27053) |
| 2 / ROL0002 | teacher | Unmapped (path family: `super-admin`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/super-admin/login (index.js:L27053) |
| 7 / ROL0003 | principle | Unmapped (path family: `super-admin`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/super-admin/login (index.js:L27053) |
| 8 / ROL0004 | manager | Unmapped (path family: `super-admin`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/super-admin/login (index.js:L27053) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `super-admin`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/super-admin/login (index.js:L27053) |
| 1 / ROL0001 | admin | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/schools/register (index.js:L27191) |
| 2 / ROL0002 | teacher | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/schools/register (index.js:L27191) |
| 7 / ROL0003 | principle | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/schools/register (index.js:L27191) |
| 8 / ROL0004 | manager | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/schools/register (index.js:L27191) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/schools/register (index.js:L27191) |
| 1 / ROL0001 | admin | Unmapped (path family: `school-documents`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/school-documents/:school_id (index.js:L27483) |
| 2 / ROL0002 | teacher | Unmapped (path family: `school-documents`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/school-documents/:school_id (index.js:L27483) |
| 7 / ROL0003 | principle | Unmapped (path family: `school-documents`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/school-documents/:school_id (index.js:L27483) |
| 8 / ROL0004 | manager | Unmapped (path family: `school-documents`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/school-documents/:school_id (index.js:L27483) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `school-documents`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/school-documents/:school_id (index.js:L27483) |
| 1 / ROL0001 | admin | Unmapped (path family: `school-documents`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/school-documents/:id (index.js:L27507) |
| 2 / ROL0002 | teacher | Unmapped (path family: `school-documents`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/school-documents/:id (index.js:L27507) |
| 7 / ROL0003 | principle | Unmapped (path family: `school-documents`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/school-documents/:id (index.js:L27507) |
| 8 / ROL0004 | manager | Unmapped (path family: `school-documents`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/school-documents/:id (index.js:L27507) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `school-documents`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/school-documents/:id (index.js:L27507) |
| 1 / ROL0001 | admin | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools (index.js:L27560) |
| 2 / ROL0002 | teacher | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools (index.js:L27560) |
| 7 / ROL0003 | principle | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools (index.js:L27560) |
| 8 / ROL0004 | manager | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools (index.js:L27560) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools (index.js:L27560) |
| 1 / ROL0001 | admin | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools/:school_id (index.js:L27622) |
| 2 / ROL0002 | teacher | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools/:school_id (index.js:L27622) |
| 7 / ROL0003 | principle | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools/:school_id (index.js:L27622) |
| 8 / ROL0004 | manager | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools/:school_id (index.js:L27622) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools/:school_id (index.js:L27622) |
| 1 / ROL0001 | admin | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/schools/:school_id (index.js:L27704) |
| 2 / ROL0002 | teacher | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/schools/:school_id (index.js:L27704) |
| 7 / ROL0003 | principle | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/schools/:school_id (index.js:L27704) |
| 8 / ROL0004 | manager | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/schools/:school_id (index.js:L27704) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/schools/:school_id (index.js:L27704) |
| 1 / ROL0001 | admin | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/schools/login (index.js:L27738) |
| 2 / ROL0002 | teacher | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/schools/login (index.js:L27738) |
| 7 / ROL0003 | principle | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/schools/login (index.js:L27738) |
| 8 / ROL0004 | manager | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/schools/login (index.js:L27738) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/schools/login (index.js:L27738) |
| 1 / ROL0001 | admin | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools/:school_id (index.js:L27900) |
| 2 / ROL0002 | teacher | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools/:school_id (index.js:L27900) |
| 7 / ROL0003 | principle | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools/:school_id (index.js:L27900) |
| 8 / ROL0004 | manager | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools/:school_id (index.js:L27900) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools/:school_id (index.js:L27900) |
| 1 / ROL0001 | admin | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/schools/:school_id (index.js:L27992) |
| 2 / ROL0002 | teacher | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/schools/:school_id (index.js:L27992) |
| 7 / ROL0003 | principle | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/schools/:school_id (index.js:L27992) |
| 8 / ROL0004 | manager | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/schools/:school_id (index.js:L27992) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/schools/:school_id (index.js:L27992) |
| 1 / ROL0001 | admin | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools/check-email (index.js:L28192) |
| 2 / ROL0002 | teacher | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools/check-email (index.js:L28192) |
| 7 / ROL0003 | principle | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools/check-email (index.js:L28192) |
| 8 / ROL0004 | manager | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools/check-email (index.js:L28192) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools/check-email (index.js:L28192) |
| 1 / ROL0001 | admin | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools/stats (index.js:L28224) |
| 2 / ROL0002 | teacher | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools/stats (index.js:L28224) |
| 7 / ROL0003 | principle | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools/stats (index.js:L28224) |
| 8 / ROL0004 | manager | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools/stats (index.js:L28224) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools/stats (index.js:L28224) |
| 1 / ROL0001 | admin | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/schools/:school_id (index.js:L28255) |
| 2 / ROL0002 | teacher | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/schools/:school_id (index.js:L28255) |
| 7 / ROL0003 | principle | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/schools/:school_id (index.js:L28255) |
| 8 / ROL0004 | manager | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/schools/:school_id (index.js:L28255) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/schools/:school_id (index.js:L28255) |
| 1 / ROL0001 | admin | Unmapped (path family: `master-school-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/master-school-document-types (index.js:L28563) |
| 2 / ROL0002 | teacher | Unmapped (path family: `master-school-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/master-school-document-types (index.js:L28563) |
| 7 / ROL0003 | principle | Unmapped (path family: `master-school-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/master-school-document-types (index.js:L28563) |
| 8 / ROL0004 | manager | Unmapped (path family: `master-school-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/master-school-document-types (index.js:L28563) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `master-school-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/master-school-document-types (index.js:L28563) |
| 1 / ROL0001 | admin | Unmapped (path family: `master-school-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/master-school-document-types/:id (index.js:L28583) |
| 2 / ROL0002 | teacher | Unmapped (path family: `master-school-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/master-school-document-types/:id (index.js:L28583) |
| 7 / ROL0003 | principle | Unmapped (path family: `master-school-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/master-school-document-types/:id (index.js:L28583) |
| 8 / ROL0004 | manager | Unmapped (path family: `master-school-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/master-school-document-types/:id (index.js:L28583) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `master-school-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/master-school-document-types/:id (index.js:L28583) |
| 1 / ROL0001 | admin | Unmapped (path family: `master-school-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/master-school-document-types (index.js:L28610) |
| 2 / ROL0002 | teacher | Unmapped (path family: `master-school-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/master-school-document-types (index.js:L28610) |
| 7 / ROL0003 | principle | Unmapped (path family: `master-school-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/master-school-document-types (index.js:L28610) |
| 8 / ROL0004 | manager | Unmapped (path family: `master-school-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/master-school-document-types (index.js:L28610) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `master-school-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/master-school-document-types (index.js:L28610) |
| 1 / ROL0001 | admin | Unmapped (path family: `master-school-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/master-school-document-types/:id (index.js:L28673) |
| 2 / ROL0002 | teacher | Unmapped (path family: `master-school-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/master-school-document-types/:id (index.js:L28673) |
| 7 / ROL0003 | principle | Unmapped (path family: `master-school-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/master-school-document-types/:id (index.js:L28673) |
| 8 / ROL0004 | manager | Unmapped (path family: `master-school-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/master-school-document-types/:id (index.js:L28673) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `master-school-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/master-school-document-types/:id (index.js:L28673) |
| 1 / ROL0001 | admin | Unmapped (path family: `master-school-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/master-school-document-types/:id (index.js:L28731) |
| 2 / ROL0002 | teacher | Unmapped (path family: `master-school-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/master-school-document-types/:id (index.js:L28731) |
| 7 / ROL0003 | principle | Unmapped (path family: `master-school-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/master-school-document-types/:id (index.js:L28731) |
| 8 / ROL0004 | manager | Unmapped (path family: `master-school-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/master-school-document-types/:id (index.js:L28731) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `master-school-document-types`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/master-school-document-types/:id (index.js:L28731) |
| 1 / ROL0001 | admin | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/schools/:school_id/permissions (index.js:L28784) |
| 2 / ROL0002 | teacher | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/schools/:school_id/permissions (index.js:L28784) |
| 7 / ROL0003 | principle | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/schools/:school_id/permissions (index.js:L28784) |
| 8 / ROL0004 | manager | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/schools/:school_id/permissions (index.js:L28784) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/schools/:school_id/permissions (index.js:L28784) |
| 1 / ROL0001 | admin | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools/:school_id/permissions (index.js:L28882) |
| 2 / ROL0002 | teacher | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools/:school_id/permissions (index.js:L28882) |
| 7 / ROL0003 | principle | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools/:school_id/permissions (index.js:L28882) |
| 8 / ROL0004 | manager | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools/:school_id/permissions (index.js:L28882) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `schools`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/schools/:school_id/permissions (index.js:L28882) |
| 1 / ROL0001 | admin | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff/:id/permissions (index.js:L28948) |
| 2 / ROL0002 | teacher | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff/:id/permissions (index.js:L28948) |
| 7 / ROL0003 | principle | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff/:id/permissions (index.js:L28948) |
| 8 / ROL0004 | manager | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff/:id/permissions (index.js:L28948) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `staff`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/staff/:id/permissions (index.js:L28948) |
| 1 / ROL0001 | admin | Unmapped (path family: `student-fee-breakdown-v2`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-fee-breakdown-v2/:student_id (index.js:L29069) |
| 2 / ROL0002 | teacher | Unmapped (path family: `student-fee-breakdown-v2`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-fee-breakdown-v2/:student_id (index.js:L29069) |
| 7 / ROL0003 | principle | Unmapped (path family: `student-fee-breakdown-v2`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-fee-breakdown-v2/:student_id (index.js:L29069) |
| 8 / ROL0004 | manager | Unmapped (path family: `student-fee-breakdown-v2`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-fee-breakdown-v2/:student_id (index.js:L29069) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `student-fee-breakdown-v2`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-fee-breakdown-v2/:student_id (index.js:L29069) |
| 1 / ROL0001 | admin | Unmapped (path family: `admit-card-students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-students (index.js:L29408) |
| 2 / ROL0002 | teacher | Unmapped (path family: `admit-card-students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-students (index.js:L29408) |
| 7 / ROL0003 | principle | Unmapped (path family: `admit-card-students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-students (index.js:L29408) |
| 8 / ROL0004 | manager | Unmapped (path family: `admit-card-students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-students (index.js:L29408) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `admit-card-students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-students (index.js:L29408) |
| 1 / ROL0001 | admin | Unmapped (path family: `admit-card-subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-subjects (index.js:L29482) |
| 2 / ROL0002 | teacher | Unmapped (path family: `admit-card-subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-subjects (index.js:L29482) |
| 7 / ROL0003 | principle | Unmapped (path family: `admit-card-subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-subjects (index.js:L29482) |
| 8 / ROL0004 | manager | Unmapped (path family: `admit-card-subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-subjects (index.js:L29482) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `admit-card-subjects`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-subjects (index.js:L29482) |
| 1 / ROL0001 | admin | Unmapped (path family: `admit-card-exam-details`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-exam-details/:exam_id (index.js:L29536) |
| 2 / ROL0002 | teacher | Unmapped (path family: `admit-card-exam-details`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-exam-details/:exam_id (index.js:L29536) |
| 7 / ROL0003 | principle | Unmapped (path family: `admit-card-exam-details`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-exam-details/:exam_id (index.js:L29536) |
| 8 / ROL0004 | manager | Unmapped (path family: `admit-card-exam-details`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-exam-details/:exam_id (index.js:L29536) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `admit-card-exam-details`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-exam-details/:exam_id (index.js:L29536) |
| 1 / ROL0001 | admin | Unmapped (path family: `admit-card-student`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-student/:student_id (index.js:L29588) |
| 2 / ROL0002 | teacher | Unmapped (path family: `admit-card-student`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-student/:student_id (index.js:L29588) |
| 7 / ROL0003 | principle | Unmapped (path family: `admit-card-student`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-student/:student_id (index.js:L29588) |
| 8 / ROL0004 | manager | Unmapped (path family: `admit-card-student`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-student/:student_id (index.js:L29588) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `admit-card-student`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-student/:student_id (index.js:L29588) |
| 1 / ROL0001 | admin | Unmapped (path family: `admit-card-school-profile`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-school-profile (index.js:L29649) |
| 2 / ROL0002 | teacher | Unmapped (path family: `admit-card-school-profile`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-school-profile (index.js:L29649) |
| 7 / ROL0003 | principle | Unmapped (path family: `admit-card-school-profile`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-school-profile (index.js:L29649) |
| 8 / ROL0004 | manager | Unmapped (path family: `admit-card-school-profile`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-school-profile (index.js:L29649) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `admit-card-school-profile`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-school-profile (index.js:L29649) |
| 1 / ROL0001 | admin | Unmapped (path family: `admit-card-data`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-data/:student_id (index.js:L29707) |
| 2 / ROL0002 | teacher | Unmapped (path family: `admit-card-data`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-data/:student_id (index.js:L29707) |
| 7 / ROL0003 | principle | Unmapped (path family: `admit-card-data`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-data/:student_id (index.js:L29707) |
| 8 / ROL0004 | manager | Unmapped (path family: `admit-card-data`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-data/:student_id (index.js:L29707) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `admit-card-data`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/admit-card-data/:student_id (index.js:L29707) |
| 1 / ROL0001 | admin | Unmapped (path family: `admit-card`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/admit-card/bulk (index.js:L29846) |
| 2 / ROL0002 | teacher | Unmapped (path family: `admit-card`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/admit-card/bulk (index.js:L29846) |
| 7 / ROL0003 | principle | Unmapped (path family: `admit-card`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/admit-card/bulk (index.js:L29846) |
| 8 / ROL0004 | manager | Unmapped (path family: `admit-card`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/admit-card/bulk (index.js:L29846) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `admit-card`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/admit-card/bulk (index.js:L29846) |
| 1 / ROL0001 | admin | Unmapped (path family: `exam-students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exam-students (index.js:L29956) |
| 2 / ROL0002 | teacher | Unmapped (path family: `exam-students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exam-students (index.js:L29956) |
| 7 / ROL0003 | principle | Unmapped (path family: `exam-students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exam-students (index.js:L29956) |
| 8 / ROL0004 | manager | Unmapped (path family: `exam-students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exam-students (index.js:L29956) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `exam-students`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exam-students (index.js:L29956) |
| 1 / ROL0001 | admin | Unmapped (path family: `exam-results`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exam-results (index.js:L30045) |
| 2 / ROL0002 | teacher | Unmapped (path family: `exam-results`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exam-results (index.js:L30045) |
| 7 / ROL0003 | principle | Unmapped (path family: `exam-results`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exam-results (index.js:L30045) |
| 8 / ROL0004 | manager | Unmapped (path family: `exam-results`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exam-results (index.js:L30045) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `exam-results`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/exam-results (index.js:L30045) |
| 1 / ROL0001 | admin | Unmapped (path family: `save-result`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-result (index.js:L30149) |
| 2 / ROL0002 | teacher | Unmapped (path family: `save-result`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-result (index.js:L30149) |
| 7 / ROL0003 | principle | Unmapped (path family: `save-result`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-result (index.js:L30149) |
| 8 / ROL0004 | manager | Unmapped (path family: `save-result`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-result (index.js:L30149) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `save-result`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-result (index.js:L30149) |
| 1 / ROL0001 | admin | Unmapped (path family: `student-marksheet`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-marksheet (index.js:L30302) |
| 2 / ROL0002 | teacher | Unmapped (path family: `student-marksheet`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-marksheet (index.js:L30302) |
| 7 / ROL0003 | principle | Unmapped (path family: `student-marksheet`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-marksheet (index.js:L30302) |
| 8 / ROL0004 | manager | Unmapped (path family: `student-marksheet`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-marksheet (index.js:L30302) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `student-marksheet`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/student-marksheet (index.js:L30302) |
| 1 / ROL0001 | admin | Unmapped (path family: `save-bulk-payment-v2`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-bulk-payment-v2 (index.js:L30402) |
| 2 / ROL0002 | teacher | Unmapped (path family: `save-bulk-payment-v2`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-bulk-payment-v2 (index.js:L30402) |
| 7 / ROL0003 | principle | Unmapped (path family: `save-bulk-payment-v2`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-bulk-payment-v2 (index.js:L30402) |
| 8 / ROL0004 | manager | Unmapped (path family: `save-bulk-payment-v2`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-bulk-payment-v2 (index.js:L30402) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `save-bulk-payment-v2`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/save-bulk-payment-v2 (index.js:L30402) |
| 1 / ROL0001 | admin | Unmapped (path family: `transport-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-fees (index.js:L30754) |
| 2 / ROL0002 | teacher | Unmapped (path family: `transport-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-fees (index.js:L30754) |
| 7 / ROL0003 | principle | Unmapped (path family: `transport-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-fees (index.js:L30754) |
| 8 / ROL0004 | manager | Unmapped (path family: `transport-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-fees (index.js:L30754) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `transport-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-fees (index.js:L30754) |
| 1 / ROL0001 | admin | Unmapped (path family: `transport-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-fees/:id (index.js:L30798) |
| 2 / ROL0002 | teacher | Unmapped (path family: `transport-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-fees/:id (index.js:L30798) |
| 7 / ROL0003 | principle | Unmapped (path family: `transport-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-fees/:id (index.js:L30798) |
| 8 / ROL0004 | manager | Unmapped (path family: `transport-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-fees/:id (index.js:L30798) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `transport-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-fees/:id (index.js:L30798) |
| 1 / ROL0001 | admin | Unmapped (path family: `transport-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/transport-fees (index.js:L30848) |
| 2 / ROL0002 | teacher | Unmapped (path family: `transport-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/transport-fees (index.js:L30848) |
| 7 / ROL0003 | principle | Unmapped (path family: `transport-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/transport-fees (index.js:L30848) |
| 8 / ROL0004 | manager | Unmapped (path family: `transport-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/transport-fees (index.js:L30848) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `transport-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | POST /erp/transport-fees (index.js:L30848) |
| 1 / ROL0001 | admin | Unmapped (path family: `transport-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/transport-fees/:id (index.js:L30943) |
| 2 / ROL0002 | teacher | Unmapped (path family: `transport-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/transport-fees/:id (index.js:L30943) |
| 7 / ROL0003 | principle | Unmapped (path family: `transport-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/transport-fees/:id (index.js:L30943) |
| 8 / ROL0004 | manager | Unmapped (path family: `transport-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/transport-fees/:id (index.js:L30943) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `transport-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | PUT /erp/transport-fees/:id (index.js:L30943) |
| 1 / ROL0001 | admin | Unmapped (path family: `transport-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/transport-fees/:id (index.js:L31039) |
| 2 / ROL0002 | teacher | Unmapped (path family: `transport-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/transport-fees/:id (index.js:L31039) |
| 7 / ROL0003 | principle | Unmapped (path family: `transport-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/transport-fees/:id (index.js:L31039) |
| 8 / ROL0004 | manager | Unmapped (path family: `transport-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/transport-fees/:id (index.js:L31039) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `transport-fees`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | DELETE /erp/transport-fees/:id (index.js:L31039) |
| 1 / ROL0001 | admin | Unmapped (path family: `transport-fees-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-fees-summary (index.js:L31121) |
| 2 / ROL0002 | teacher | Unmapped (path family: `transport-fees-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-fees-summary (index.js:L31121) |
| 7 / ROL0003 | principle | Unmapped (path family: `transport-fees-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-fees-summary (index.js:L31121) |
| 8 / ROL0004 | manager | Unmapped (path family: `transport-fees-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-fees-summary (index.js:L31121) |
| 9 / ROL0005 | voice principle | Unmapped (path family: `transport-fees-summary`) | OWNER APPROVAL REQUIRED | TBD | TBD | TBD | TBD | TBD | GET /erp/transport-fees-summary (index.js:L31121) |

## 4. Full connected database schema inventory

The following lists all 133 base tables and all 1820 discovered columns with type, nullability, default, key marker and extra metadata. Table constraints and index entries follow. No record values, credentials, or secrets are included.

| Table | Columns (ordinal order) |
|---|---|
| `admin_member` | id int(11) NOT NULL PRI auto_increment; admin_id varchar(11) NOT NULL; email varchar(255) NOT NULL UNI; employee_id varchar(255) NOT NULL; role_id varchar(255) NOT NULL; status int(11) NOT NULL; access_permission text NULL DEFAULT NULL |
| `assignments` | id int(11) NOT NULL PRI auto_increment; assignment_id varchar(30) NOT NULL UNI; title varchar(255) NOT NULL; subject_id varchar(50) NOT NULL; teacher_id varchar(50) NOT NULL; description text NULL DEFAULT NULL; due_date date NOT NULL; total_marks int(11) NULL DEFAULT 20; attachment_url varchar(500) NULL DEFAULT NULL; class_id varchar(50) NULL DEFAULT NULL; section_id varchar(50) NULL DEFAULT NULL; session_id varchar(50) NULL DEFAULT NULL; status varchar(20) NULL DEFAULT 'Active'; created_at datetime NULL DEFAULT NULL; created_by varchar(100) NULL DEFAULT NULL; updated_at datetime NULL DEFAULT NULL; updated_by varchar(100) NULL DEFAULT NULL |
| `assignment_submissions` | id int(11) NOT NULL PRI auto_increment; submission_id varchar(30) NOT NULL UNI; assignment_id varchar(30) NOT NULL; student_id varchar(50) NOT NULL; student_name varchar(255) NULL DEFAULT NULL; submission_url varchar(500) NULL DEFAULT NULL; submitted_at datetime NULL DEFAULT NULL; obtained_marks int(11) NULL DEFAULT NULL; remarks text NULL DEFAULT NULL; status varchar(20) NULL DEFAULT 'Pending'; created_at datetime NULL DEFAULT NULL |
| `class_attendance` | id int(11) NOT NULL PRI auto_increment; attendance_id varchar(30) NOT NULL UNI; class_id varchar(30) NOT NULL; school_id varchar(255) NULL DEFAULT NULL; student_id varchar(50) NOT NULL; student_name varchar(255) NULL DEFAULT NULL; attendance_status varchar(20) NULL DEFAULT 'Present'; join_time datetime NULL DEFAULT NULL; leave_time datetime NULL DEFAULT NULL; duration_minutes int(11) NULL DEFAULT 0; date date NOT NULL; created_at datetime NULL DEFAULT NULL; created_by varchar(100) NULL DEFAULT NULL |
| `class_master` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; class_id varchar(255) NULL DEFAULT NULL; class_name varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; create_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `class_rack_no` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; rack_no_id varchar(255) NULL DEFAULT NULL; rack_no_name varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; create_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `class_recordings` | id int(11) NOT NULL PRI auto_increment; recording_id varchar(30) NULL DEFAULT NULL UNI; class_id varchar(30) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; subject_id varchar(50) NULL DEFAULT NULL; teacher_id varchar(50) NULL DEFAULT NULL; topic varchar(255) NULL DEFAULT NULL; description text NULL DEFAULT NULL; recording_url varchar(500) NULL DEFAULT NULL; thumbnail_url varchar(500) NULL DEFAULT NULL; duration int(11) NULL DEFAULT NULL; date date NULL DEFAULT NULL; views int(11) NULL DEFAULT NULL; downloads int(11) NULL DEFAULT NULL; status varchar(20) NULL DEFAULT 'Active'; created_at datetime NULL DEFAULT NULL; created_by varchar(100) NULL DEFAULT NULL; updated_at datetime NULL DEFAULT NULL; updated_by varchar(100) NULL DEFAULT NULL |
| `class_timetable` | id int(255) NOT NULL PRI auto_increment; role_id varchar(255) NULL DEFAULT NULL; timetable_id varchar(255) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; session_id varchar(255) NULL DEFAULT NULL; class_id varchar(255) NULL DEFAULT NULL; section_id varchar(255) NULL DEFAULT NULL; department_id varchar(255) NULL DEFAULT NULL; subject_id varchar(255) NULL DEFAULT NULL; employee_id varchar(255) NULL DEFAULT NULL; class_room_id varchar(255) NULL DEFAULT NULL; day_name varchar(255) NULL DEFAULT NULL; period_id varchar(255) NULL DEFAULT NULL; start_time varchar(255) NULL DEFAULT NULL; from_date varchar(255) NULL DEFAULT NULL; to_date varchar(255) NULL DEFAULT NULL; break_type varchar(255) NULL DEFAULT NULL; is_break varchar(255) NULL DEFAULT NULL; timetable_type varchar(255) NULL DEFAULT NULL; remarks varchar(255) NULL DEFAULT NULL; end_time varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `document_type_master` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; student_id varchar(255) NULL DEFAULT NULL; document_type_id varchar(255) NULL DEFAULT NULL; document_type_name varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `employee_attendance` | id int(11) NOT NULL PRI auto_increment; attendance_id varchar(255) NULL DEFAULT NULL; employee_id varchar(1255) NULL DEFAULT NULL; school_id varchar(50) NULL DEFAULT NULL; attendance_status varchar(255) NULL DEFAULT NULL; check_in_time varchar(50) NULL DEFAULT NULL; check_out_time varchar(50) NULL DEFAULT NULL; month varchar(255) NULL DEFAULT NULL; year varchar(255) NULL DEFAULT NULL; date varchar(255) NULL DEFAULT NULL; status varchar(100) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(100) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `employee_salary` | id int(11) NOT NULL PRI auto_increment; salary_id varchar(100) NULL DEFAULT NULL; employee_id varchar(100) NULL DEFAULT NULL; school_id varchar(50) NULL DEFAULT NULL; salary_in_rupee varchar(255) NULL DEFAULT NULL; holiday varchar(255) NULL DEFAULT NULL; overtime varchar(255) NULL DEFAULT NULL; basic varchar(255) NULL DEFAULT NULL; total_days varchar(255) NULL DEFAULT NULL; basic_salary varchar(255) NULL DEFAULT NULL; incentive varchar(255) NULL DEFAULT NULL; hra varchar(255) NULL DEFAULT NULL; ca varchar(255) NULL DEFAULT NULL; mda varchar(255) NULL DEFAULT NULL; year varchar(255) NULL DEFAULT NULL; month varchar(20) NULL DEFAULT NULL; month_days varchar(255) NULL DEFAULT NULL; working_day varchar(255) NULL DEFAULT NULL; total_salary varchar(255) NULL DEFAULT NULL; advance_deducted decimal(10,2) NULL DEFAULT 0.00; net_payable decimal(10,2) NULL DEFAULT 0.00; present_days varchar(255) NULL DEFAULT NULL; entry_time varchar(255) NULL DEFAULT NULL; working_days varchar(255) NULL DEFAULT NULL; half_days varchar(255) NULL DEFAULT NULL; official_holidays varchar(255) NULL DEFAULT NULL; extra_holidays varchar(255) NULL DEFAULT NULL; per_day_salary varchar(255) NULL DEFAULT NULL; remarks varchar(255) NULL DEFAULT NULL; status varchar(100) NULL DEFAULT NULL; created_at varchar(100) NULL DEFAULT NULL; updated_at varchar(100) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL; absent_days varchar(255) NULL DEFAULT NULL |
| `event_agenda` | id int(11) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; agenda_id varchar(50) NOT NULL; event_id varchar(50) NOT NULL; agenda_time varchar(50) NULL DEFAULT NULL; activity varchar(255) NULL DEFAULT NULL; venue varchar(255) NULL DEFAULT NULL; status varchar(50) NULL DEFAULT NULL; created_at varchar(50) NULL DEFAULT NULL; created_by varchar(100) NULL DEFAULT NULL; updated_at varchar(50) NULL DEFAULT NULL; updated_by varchar(100) NULL DEFAULT NULL |
| `event_master` | id int(255) NOT NULL PRI auto_increment; event_id varchar(50) NOT NULL; school_id varchar(50) NULL DEFAULT '1'; event_type_id varchar(255) NOT NULL; event_name varchar(100) NULL DEFAULT NULL; description text NULL DEFAULT NULL; venue varchar(255) NULL DEFAULT NULL; start_date varchar(50) NULL DEFAULT NULL; end_date varchar(50) NULL DEFAULT NULL; start_time varchar(50) NULL DEFAULT NULL; end_time varchar(50) NULL DEFAULT NULL; organizer varchar(255) NULL DEFAULT NULL; coordinator varchar(255) NULL DEFAULT NULL; contact varchar(50) NULL DEFAULT NULL; total_seats varchar(50) NULL DEFAULT NULL; fee varchar(50) NULL DEFAULT NULL; event_status varchar(50) NULL DEFAULT NULL; featured varchar(10) NULL DEFAULT NULL; image_url varchar(500) NULL DEFAULT NULL; status varchar(50) NULL DEFAULT NULL; created_at varchar(50) NULL DEFAULT NULL; created_by varchar(100) NULL DEFAULT NULL; updated_at varchar(50) NULL DEFAULT NULL; updated_by varchar(100) NULL DEFAULT NULL |
| `event_payments` | id int(11) NOT NULL PRI auto_increment; payment_id varchar(50) NOT NULL; event_id varchar(50) NOT NULL; student_id varchar(50) NOT NULL; class_id varchar(50) NULL DEFAULT NULL; section_id varchar(50) NULL DEFAULT NULL; session_id varchar(50) NULL DEFAULT NULL; registration_id varchar(50) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; amount varchar(50) NOT NULL; payment_mode varchar(50) NULL DEFAULT 'cash'; transaction_id varchar(100) NULL DEFAULT NULL; receipt_number varchar(50) NOT NULL; payment_date varchar(50) NULL DEFAULT NULL; payment_status varchar(50) NULL DEFAULT 'Paid'; remarks text NULL DEFAULT NULL; status varchar(50) NULL DEFAULT 'Active'; created_at varchar(50) NULL DEFAULT NULL; created_by varchar(100) NULL DEFAULT NULL; updated_at varchar(50) NULL DEFAULT NULL; updated_by varchar(100) NULL DEFAULT NULL |
| `event_registrations` | id int(11) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; event_registration_id varchar(50) NOT NULL; event_id varchar(50) NOT NULL; session_id varchar(255) NULL DEFAULT NULL; section_id varchar(255) NULL DEFAULT NULL; student_id varchar(255) NOT NULL; class_id varchar(100) NULL DEFAULT NULL; mobile varchar(50) NULL DEFAULT NULL; registration_date varchar(50) NULL DEFAULT NULL; payment_status varchar(50) NULL DEFAULT NULL; registration_status varchar(50) NULL DEFAULT NULL; qr_code varchar(255) NULL DEFAULT NULL; receipt_number varchar(50) NULL DEFAULT NULL; status varchar(50) NULL DEFAULT NULL; created_at varchar(50) NULL DEFAULT NULL; created_by varchar(100) NULL DEFAULT NULL; updated_at varchar(50) NULL DEFAULT NULL; updated_by varchar(100) NULL DEFAULT NULL |
| `exam_master` | id int(255) NOT NULL PRI auto_increment; exam_id varchar(50) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; class_id varchar(255) NULL DEFAULT NULL; session_id varchar(50) NULL DEFAULT NULL; section_id varchar(50) NULL DEFAULT NULL; exam_name varchar(255) NULL DEFAULT NULL; academic_year varchar(255) NULL DEFAULT NULL; start_date varchar(255) NULL DEFAULT NULL; end_date varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `exam_schedule` | id int(11) NOT NULL PRI auto_increment; school_id varchar(20) NULL DEFAULT NULL MUL; schedule_id varchar(50) NULL DEFAULT NULL; exam_id varchar(50) NULL DEFAULT NULL; class_id varchar(50) NULL DEFAULT NULL; section_id varchar(50) NULL DEFAULT NULL; subject_id varchar(50) NULL DEFAULT NULL; exam_date varchar(50) NULL DEFAULT NULL; start_time varchar(50) NULL DEFAULT NULL; end_time varchar(50) NULL DEFAULT NULL; room_id varchar(50) NULL DEFAULT NULL; room_name varchar(100) NULL DEFAULT NULL; employee_id varchar(255) NULL DEFAULT NULL; status varchar(20) NULL DEFAULT 'Active'; created_at varchar(50) NULL DEFAULT NULL; updated_at varchar(50) NULL DEFAULT NULL; created_by varchar(50) NULL DEFAULT NULL; updated_by varchar(50) NULL DEFAULT NULL |
| `exam_subjects` | id int(255) NULL DEFAULT NULL; school_id varchar(20) NULL DEFAULT NULL MUL; exam_subjects_id varchar(255) NULL DEFAULT NULL; department_id varchar(255) NULL DEFAULT NULL; exam_id varchar(255) NULL DEFAULT NULL; student_id varchar(255) NULL DEFAULT NULL; subject_id varchar(255) NULL DEFAULT NULL; total_marks varchar(50) NULL DEFAULT NULL; passing_marks varchar(50) NULL DEFAULT NULL; max_marks varchar(255) NULL DEFAULT NULL; pass_marks varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `expenses` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; expense_head_id varchar(255) NULL DEFAULT NULL; expense_id varchar(255) NULL DEFAULT NULL; expense_date varchar(255) NULL DEFAULT NULL; amount varchar(255) NULL DEFAULT NULL; description varchar(255) NULL DEFAULT NULL; session_id varchar(255) NULL DEFAULT NULL; month varchar(255) NULL DEFAULT NULL; year varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `expense_head` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; expense_head_id varchar(255) NULL DEFAULT NULL; expense_head_name varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `fee_collection_details` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; fee_collection_id varchar(255) NULL DEFAULT NULL; fee_name_id varchar(255) NULL DEFAULT NULL; amount varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; update_by varchar(255) NOT NULL |
| `fee_due` | id int(11) NOT NULL PRI auto_increment; due_id varchar(255) NULL DEFAULT NULL; student_id varchar(255) NULL DEFAULT NULL; class_id varchar(255) NULL DEFAULT NULL; section_id varchar(255) NULL DEFAULT NULL; session_id varchar(255) NULL DEFAULT NULL; school_id varchar(50) NULL DEFAULT NULL; total_fee varchar(255) NULL DEFAULT NULL; paid_fee varchar(255) NULL DEFAULT NULL; due_fee varchar(255) NULL DEFAULT NULL; last_payment_date varchar(255) NULL DEFAULT NULL; regular_fee varchar(255) NULL DEFAULT NULL; month varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; year varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL; add_on_fee varchar(255) NULL DEFAULT NULL; discount_applied decimal(10,2) NULL DEFAULT NULL; advance_applied decimal(10,2) NULL DEFAULT NULL; late_fine_applied decimal(10,2) NULL DEFAULT NULL; transport_fee_applied decimal(10,2) NULL DEFAULT NULL |
| `fee_ledger` | id int(11) NOT NULL PRI auto_increment; fee_ledger_id varchar(255) NULL DEFAULT NULL; student_id varchar(50) NOT NULL; school_id varchar(50) NOT NULL; receipt_number varchar(50) NULL DEFAULT NULL; transaction_date date NOT NULL; description varchar(255) NULL DEFAULT NULL; debit decimal(10,2) NULL DEFAULT 0.00; credit decimal(10,2) NULL DEFAULT 0.00; balance decimal(10,2) NULL DEFAULT 0.00; transaction_type enum('Payment','Advance','Waiver','Discount','Fine','Refund','Adjustment') NOT NULL; month varchar(20) NULL DEFAULT NULL; year int(11) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_by varchar(100) NULL DEFAULT NULL; created_at datetime NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL |
| `fee_name` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; fee_name varchar(255) NULL DEFAULT NULL; fee_type varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; update_by varchar(255) NULL DEFAULT NULL |
| `fee_payments` | id int(11) NOT NULL PRI auto_increment; payment_id varchar(255) NULL DEFAULT NULL; student_id varchar(255) NULL DEFAULT NULL; class_id varchar(255) NULL DEFAULT NULL; section_id varchar(255) NULL DEFAULT NULL; session_id varchar(255) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; amount varchar(255) NULL DEFAULT NULL; discount_amount decimal(10,2) NULL DEFAULT NULL; discount_reason varchar(255) NULL DEFAULT NULL; waiver_amount decimal(10,2) NULL DEFAULT NULL; waiver_reason varchar(255) NULL DEFAULT NULL; waiver_by varchar(100) NULL DEFAULT NULL; fine_amount decimal(10,2) NULL DEFAULT NULL; fine_waived decimal(10,2) NULL DEFAULT NULL; advance_used decimal(10,2) NULL DEFAULT NULL; previous_due decimal(10,2) NULL DEFAULT NULL; payment_type enum('Regular','Advance','Refund','Partial','Full') NULL DEFAULT NULL; paid_amount varchar(255) NULL DEFAULT NULL; total_original_amount decimal(10,2) NULL DEFAULT NULL; payment_date varchar(255) NULL DEFAULT NULL; payment_method varchar(255) NULL DEFAULT NULL; receipt_number varchar(255) NULL DEFAULT NULL; transaction_id varchar(255) NULL DEFAULT NULL; fee_structure_id text NULL DEFAULT NULL; fee_name_id varchar(255) NULL DEFAULT NULL; fee_details text NULL DEFAULT NULL; fee_plan_id varchar(255) NULL DEFAULT NULL; add_on_fee_id varchar(255) NULL DEFAULT NULL; fee_type varchar(255) NULL DEFAULT NULL; date varchar(255) NULL DEFAULT NULL; month varchar(255) NULL DEFAULT NULL; year varchar(255) NULL DEFAULT NULL; remarks varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL; advance_amount decimal(10,2) NULL DEFAULT NULL; late_fine_amount decimal(10,2) NULL DEFAULT NULL; transport_fee decimal(10,2) NULL DEFAULT NULL; net_amount decimal(10,2) NULL DEFAULT NULL; advance_from_previous decimal(10,2) NULL DEFAULT NULL; due_amount decimal(10,2) NULL DEFAULT NULL |
| `fee_structure` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; class_id varchar(255) NULL DEFAULT NULL; academic_year varchar(255) NULL DEFAULT NULL; fee_name_id varchar(255) NULL DEFAULT NULL; amount varchar(255) NULL DEFAULT NULL; due_date int(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `fee_type_master` | id int(255) NOT NULL PRI auto_increment; fee_type_id varchar(255) NULL DEFAULT NULL; fee_type_name varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `gallery_master` | id int(11) NOT NULL PRI auto_increment; gallery_id varchar(30) NOT NULL; school_id varchar(50) NULL DEFAULT '1'; title varchar(255) NOT NULL; description text NULL DEFAULT NULL; gallery_type varchar(50) NULL DEFAULT 'Image'; category_id varchar(50) NULL DEFAULT NULL; media_url varchar(500) NULL DEFAULT NULL; thumbnail_url varchar(500) NULL DEFAULT NULL; event_date varchar(50) NULL DEFAULT NULL; tags varchar(500) NULL DEFAULT NULL; is_featured varchar(10) NULL DEFAULT 'No'; views int(11) NULL DEFAULT 0; likes int(11) NULL DEFAULT 0; status varchar(20) NULL DEFAULT 'Active'; created_at varchar(50) NULL DEFAULT NULL; created_by varchar(100) NULL DEFAULT NULL; updated_at varchar(50) NULL DEFAULT NULL; updated_by varchar(100) NULL DEFAULT NULL |
| `grade_master` | id int(11) NOT NULL PRI auto_increment; grade_id varchar(20) NULL DEFAULT NULL; min_marks int(11) NULL DEFAULT NULL; max_marks int(11) NULL DEFAULT NULL; grade varchar(10) NULL DEFAULT NULL; status varchar(20) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `holiday` | id int(255) NOT NULL PRI auto_increment; employee_id varchar(255) NULL DEFAULT NULL; school_id varchar(50) NULL DEFAULT NULL; year varchar(255) NULL DEFAULT NULL; month varchar(255) NULL DEFAULT NULL; working_day text NULL DEFAULT NULL; holiday varchar(255) NULL DEFAULT NULL; extra_holiday varchar(255) NULL DEFAULT NULL; total_day varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; working_day_name text NULL DEFAULT NULL; update_by varchar(100) NULL DEFAULT NULL; created_by varchar(100) NULL DEFAULT NULL |
| `library_card_requests` | id int(255) NOT NULL PRI auto_increment; request_id varchar(255) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; student_id varchar(255) NULL DEFAULT NULL; class_id varchar(255) NULL DEFAULT NULL; session_id varchar(255) NULL DEFAULT NULL; card_fee varchar(255) NULL DEFAULT NULL; fee_paid varchar(255) NULL DEFAULT NULL; payment_date varchar(255) NULL DEFAULT NULL; payment_mode varchar(255) NULL DEFAULT NULL; receipt_number varchar(255) NULL DEFAULT NULL; card_status varchar(255) NULL DEFAULT NULL; card_issued_date varchar(255) NULL DEFAULT NULL; card_expiry_date varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `library_categories` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; category_id varchar(255) NULL DEFAULT NULL; category_name varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `library_fine_payments` | id int(255) NOT NULL PRI auto_increment; payment_id varchar(255) NULL DEFAULT NULL; issue_id varchar(255) NULL DEFAULT NULL; student_id varchar(255) NULL DEFAULT NULL; fine_amount varchar(255) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; fine_id varchar(255) NULL DEFAULT NULL; paid_amount varchar(255) NULL DEFAULT NULL; payment_date varchar(255) NULL DEFAULT NULL; book_id varchar(255) NULL DEFAULT NULL; payment_method varchar(255) NULL DEFAULT NULL; receipt_number varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `library_issued_books` | id int(255) NOT NULL PRI auto_increment; issue_id varchar(255) NULL DEFAULT NULL; book_id varchar(255) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; session_id varchar(255) NULL DEFAULT NULL; student_id varchar(255) NULL DEFAULT NULL; class_id varchar(255) NULL DEFAULT NULL; section_id varchar(255) NULL DEFAULT NULL; issue_date varchar(255) NULL DEFAULT NULL; due_date varchar(255) NULL DEFAULT NULL; return_date varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; fine_id varchar(255) NULL DEFAULT NULL; fine_paid varchar(255) NULL DEFAULT NULL; days_overdue varchar(255) NULL DEFAULT NULL; fine_amount varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `live_classes` | id int(11) NOT NULL PRI auto_increment; class_id varchar(30) NOT NULL UNI; subject_id varchar(50) NULL DEFAULT NULL; teacher_id varchar(50) NOT NULL; school_id varchar(255) NULL DEFAULT NULL; topic varchar(255) NULL DEFAULT NULL; description text NULL DEFAULT NULL; date date NOT NULL; start_time time NOT NULL; end_time time NOT NULL; meet_link varchar(500) NULL DEFAULT NULL; meet_password varchar(50) NULL DEFAULT NULL; class_room_id varchar(50) NULL DEFAULT NULL; status varchar(20) NULL DEFAULT 'scheduled'; is_recorded varchar(10) NULL DEFAULT 'No'; recording_url varchar(500) NULL DEFAULT NULL; students_count int(11) NULL DEFAULT 0; created_at datetime NULL DEFAULT NULL; created_by varchar(100) NULL DEFAULT NULL; updated_at datetime NULL DEFAULT NULL; updated_by varchar(100) NULL DEFAULT NULL |
| `login` | id int(255) NOT NULL PRI auto_increment; login_id varchar(20) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; role_id varchar(255) NULL DEFAULT NULL; email varchar(255) NULL DEFAULT NULL; password varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `master_add_on_fee` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; add_on_fee_id varchar(255) NULL DEFAULT NULL; class_id varchar(255) NULL DEFAULT NULL; month varchar(255) NULL DEFAULT NULL; fee_name_id varchar(255) NULL DEFAULT NULL; amount varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL |
| `master_author` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; author_id varchar(255) NULL DEFAULT NULL; author_name varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `master_blood_groups` | id int(255) NOT NULL PRI auto_increment; bloodgroup_id varchar(20) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; bloodgroup_name varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL |
| `master_boards` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; boards_type varchar(255) NULL DEFAULT NULL; boards_name varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `master_categories` | id int(255) NOT NULL PRI auto_increment; category_id varchar(20) NULL DEFAULT NULL; categories varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `master_class_room` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; class_room_id varchar(50) NULL DEFAULT NULL; room_name varchar(255) NULL DEFAULT NULL; capacity varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `master_courses` | id int(255) NOT NULL PRI auto_increment; course_id varchar(20) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; courses_name varchar(255) NULL DEFAULT NULL; duration varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `master_degree` | id int(255) NOT NULL PRI auto_increment; degree_id varchar(20) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; degree_name varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL |
| `master_district` | id int(11) NOT NULL PRI auto_increment; district_id varchar(100) NULL DEFAULT NULL; district_name varchar(100) NULL DEFAULT NULL; state_id varchar(100) NULL DEFAULT NULL; country_code varchar(100) NULL DEFAULT NULL |
| `master_edition` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; edition_id varchar(255) NULL DEFAULT NULL; edition_name varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL |
| `master_established_year` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; established_year _id varchar(255) NULL DEFAULT NULL; established_year varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `master_event_type` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; event_type_id varchar(255) NULL DEFAULT NULL; event_name varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `master_fee_name` | id int(255) NOT NULL PRI auto_increment; fee_name_id varchar(200) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; fee_name varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL |
| `master_fee_plans` | id int(255) NOT NULL PRI auto_increment; fee_plan_id varchar(20) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; class_id varchar(255) NULL DEFAULT NULL; fee_name varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `master_fee_structure` | id int(255) NOT NULL PRI auto_increment; fee_structure_id varchar(244) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; class_id varchar(255) NULL DEFAULT NULL; fee_name_id varchar(255) NULL DEFAULT NULL; fee_plan_id varchar(255) NULL DEFAULT NULL; amount varchar(255) NULL DEFAULT NULL; description varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `master_fine` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; fine_id varchar(255) NULL DEFAULT NULL; fine_name varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `master_gardian_relatation` | id int(255) NOT NULL PRI auto_increment; master_gardian_relatation_id varchar(200) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; gardian_relatation_name varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL |
| `master_genders` | id int(255) NOT NULL PRI auto_increment; gender_id varchar(20) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; gender varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `master_holiday` | id int(11) NOT NULL PRI auto_increment; holiday_id varchar(30) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; holiday_name varchar(200) NULL DEFAULT NULL; holiday_date varchar(50) NULL DEFAULT NULL; holiday_type_id varchar(30) NULL DEFAULT NULL; description text NULL DEFAULT NULL; applicable_for varchar(50) NULL DEFAULT NULL; session_id varchar(50) NULL DEFAULT NULL; year varchar(10) NULL DEFAULT NULL; is_optional varchar(10) NULL DEFAULT NULL; status varchar(20) NULL DEFAULT 'Active'; created_at varchar(50) NULL DEFAULT NULL; created_by varchar(100) NULL DEFAULT NULL; updated_at varchar(50) NULL DEFAULT NULL; updated_by varchar(100) NULL DEFAULT NULL |
| `master_holiday_type` | id int(11) NOT NULL PRI auto_increment; holiday_type_id varchar(30) NOT NULL; holiday_type_name varchar(100) NOT NULL; holiday_type_code varchar(20) NULL DEFAULT NULL; color_code varchar(20) NULL DEFAULT '#3B82F6'; school_id varchar(255) NULL DEFAULT NULL; status varchar(20) NULL DEFAULT 'Active'; created_at varchar(50) NULL DEFAULT NULL; created_by varchar(100) NULL DEFAULT NULL; updated_at varchar(50) NULL DEFAULT NULL; updated_by varchar(100) NULL DEFAULT NULL |
| `master_hostels` | id int(255) NOT NULL PRI auto_increment; hostel_id varchar(20) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; hostel_name varchar(255) NULL DEFAULT NULL; capacity varchar(255) NULL DEFAULT NULL; hostel_fee varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL |
| `master_library_books` | id int(255) NOT NULL PRI auto_increment; book_id varchar(255) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; title varchar(255) NULL DEFAULT NULL; author_id varchar(255) NULL DEFAULT NULL; publisher_id varchar(255) NULL DEFAULT NULL; category_id varchar(255) NULL DEFAULT NULL; edition_id varchar(255) NULL DEFAULT NULL; total_copies varchar(255) NULL DEFAULT NULL; available_copies varchar(255) NULL DEFAULT NULL; issued_copies varchar(255) NULL DEFAULT NULL; location_id varchar(255) NULL DEFAULT NULL; rack_no_id varchar(255) NULL DEFAULT NULL; price varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; added_date varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `master_location` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; location_id varchar(255) NULL DEFAULT NULL; location_name varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL |
| `master_mediums` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; mediums_id varchar(255) NULL DEFAULT NULL; mediums_name varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `master_occupation` | id int(255) NOT NULL PRI auto_increment; master_occupation_id varchar(200) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; occupation_name varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL |
| `master_period` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; period_id varchar(255) NULL DEFAULT NULL; period_name varchar(250) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `master_player_roles` | id int(255) NOT NULL PRI auto_increment; role_id varchar(255) NULL DEFAULT NULL; role_name varchar(255) NULL DEFAULT NULL; sport_id varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `master_previous_years` | id int(11) NOT NULL PRI auto_increment; previous_year_id varchar(20) NULL DEFAULT NULL; previous_year_name varchar(100) NULL DEFAULT NULL; status varchar(50) NULL DEFAULT 'Active'; created_at datetime NULL DEFAULT NULL; updated_at datetime NULL DEFAULT NULL; created_by varchar(50) NULL DEFAULT NULL; updated_by varchar(50) NULL DEFAULT NULL |
| `master_publisher` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; publisher_id varchar(255) NULL DEFAULT NULL; publisher_name varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL |
| `master_qualification` | id int(255) NOT NULL PRI auto_increment; master_qualification_id varchar(200) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; qualification_name varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL |
| `master_religions` | id int(255) NOT NULL PRI auto_increment; religion_id varchar(20) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; religions varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `master_routes` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; name varchar(255) NULL DEFAULT NULL; bus_no varchar(255) NULL DEFAULT NULL; stops varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; update_at varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `master_school_document_type` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; document_type_id varchar(255) NULL DEFAULT NULL; document_type_name varchar(255) NULL DEFAULT NULL; status varchar(250) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `master_school_type` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; school_type_id varchar(255) NULL DEFAULT NULL; school_type_name varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `master_sections` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; start_year varchar(255) NULL DEFAULT NULL; end_year varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL |
| `master_session` | id int(255) NOT NULL PRI auto_increment; session_id varchar(20) NULL DEFAULT NULL; session_name varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `master_sports` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; sport_id varchar(255) NULL DEFAULT NULL; sport_name varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `master_staff_document_type` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; document_type_id varchar(255) NULL DEFAULT NULL; document_name varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; update_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `master_state` | id int(11) NOT NULL PRI auto_increment; state_id varchar(200) NULL DEFAULT NULL; state_name varchar(200) NULL DEFAULT NULL; country_code varchar(200) NULL DEFAULT NULL |
| `master_subjects` | id int(255) NOT NULL PRI auto_increment; subject_id varchar(255) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; subject_name varchar(255) NULL DEFAULT NULL; department_id varchar(50) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; create_at varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL |
| `master_transport` | id int(255) NOT NULL PRI auto_increment; bloodgroup_id varchar(20) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; bloodgroup_name varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL |
| `master_transport_fee` | id int(255) NOT NULL PRI auto_increment; transport_fee_id varchar(20) NULL DEFAULT NULL; transport_type varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `master_transport_route` | id int(255) NOT NULL PRI auto_increment; route_id varchar(20) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; route_name varchar(255) NULL DEFAULT NULL; bus_no varchar(255) NULL DEFAULT NULL; pickup_point varchar(255) NULL DEFAULT NULL; monthly_fee varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `master_transport_type` | id int(11) NOT NULL PRI auto_increment; transport_type_id varchar(50) NOT NULL UNI; transport_type varchar(100) NOT NULL; school_id varchar(50) NULL DEFAULT NULL; status varchar(50) NULL DEFAULT 'Active'; created_at datetime NULL DEFAULT NULL; updated_at datetime NULL DEFAULT NULL; created_by varchar(50) NULL DEFAULT NULL; updated_by varchar(50) NULL DEFAULT NULL |
| `membership_master` | id int(255) NOT NULL PRI auto_increment; plan_name varchar(255) NULL DEFAULT NULL; plan_code varchar(255) NULL DEFAULT NULL; price_monthly varchar(255) NULL DEFAULT NULL; price_yearly varchar(255) NULL DEFAULT NULL; features varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `menu_items` | id int(255) NOT NULL PRI auto_increment; menu_id varchar(255) NULL DEFAULT NULL; label varchar(255) NULL DEFAULT NULL; icon varchar(255) NULL DEFAULT NULL; category varchar(255) NULL DEFAULT NULL; parent_id varchar(255) NULL DEFAULT NULL; sequence varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `menu_permissions` | id int(11) NOT NULL PRI auto_increment; menu_permission_id varchar(50) NULL DEFAULT NULL; role_id varchar(50) NULL DEFAULT NULL; menu_id varchar(50) NULL DEFAULT NULL; can_view tinyint(1) NULL DEFAULT 0; can_edit tinyint(1) NULL DEFAULT 0; can_delete tinyint(1) NULL DEFAULT 0; can_create tinyint(1) NULL DEFAULT 0; status varchar(20) NULL DEFAULT 'Active'; created_at datetime NULL DEFAULT NULL; updated_at datetime NULL DEFAULT NULL; created_by varchar(100) NULL DEFAULT NULL; updated_by varchar(100) NULL DEFAULT NULL |
| `notice_board` | id int(11) NOT NULL PRI auto_increment; notice_id varchar(30) NOT NULL UNI; title varchar(255) NOT NULL; description text NOT NULL; notice_type varchar(50) NULL DEFAULT 'General'; target_audience varchar(50) NULL DEFAULT 'All'; role_id varchar(50) NULL DEFAULT NULL; department_id varchar(50) NULL DEFAULT NULL; class_id varchar(50) NULL DEFAULT NULL; section_id varchar(50) NULL DEFAULT NULL; session_id varchar(50) NULL DEFAULT NULL; specific_user_id varchar(100) NULL DEFAULT NULL; priority varchar(20) NULL DEFAULT 'Normal'; send_email varchar(10) NULL DEFAULT 'No'; is_pinned varchar(10) NULL DEFAULT 'No'; start_date varchar(50) NULL DEFAULT NULL; end_date varchar(50) NULL DEFAULT NULL; attachment_url varchar(500) NULL DEFAULT NULL; status varchar(20) NULL DEFAULT 'Active'; created_at varchar(50) NULL DEFAULT NULL; created_by varchar(100) NULL DEFAULT NULL; updated_at varchar(50) NULL DEFAULT NULL; updated_by varchar(100) NULL DEFAULT NULL; school_id varchar(20) NULL DEFAULT NULL MUL |
| `notice_views` | id int(11) NOT NULL PRI auto_increment; notice_id varchar(30) NOT NULL; user_id varchar(100) NOT NULL; user_type varchar(50) NULL DEFAULT NULL; viewed_at varchar(50) NULL DEFAULT NULL; ip_address varchar(50) NULL DEFAULT NULL |
| `passing_year` | id int(255) NOT NULL PRI auto_increment; passing_year_id varchar(20) NULL DEFAULT NULL; paasing_year varchar(255) NULL DEFAULT NULL; starus varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `payment_methods` | id int(255) NOT NULL PRI auto_increment; method_id varchar(255) NULL DEFAULT NULL; method_name varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL |
| `previous_class` | id int(255) NOT NULL PRI auto_increment; previous_class_id varchar(255) NULL DEFAULT NULL; previous_class_name varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `quizzes` | id int(11) NOT NULL PRI auto_increment; quiz_id varchar(30) NOT NULL UNI; title varchar(255) NOT NULL; subject_id varchar(50) NOT NULL; teacher_id varchar(50) NULL DEFAULT NULL; description text NULL DEFAULT NULL; date date NOT NULL; start_time time NULL DEFAULT NULL; end_time time NULL DEFAULT NULL; duration_minutes int(11) NULL DEFAULT 30; total_marks int(11) NULL DEFAULT 20; total_questions int(11) NULL DEFAULT 10; passing_marks int(11) NULL DEFAULT 10; class_id varchar(50) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; section_id varchar(50) NULL DEFAULT NULL; session_id varchar(50) NULL DEFAULT NULL; status varchar(20) NULL DEFAULT 'scheduled'; created_at datetime NULL DEFAULT NULL; created_by varchar(100) NULL DEFAULT NULL; updated_at datetime NULL DEFAULT NULL; updated_by varchar(100) NULL DEFAULT NULL |
| `quiz_results` | id int(11) NOT NULL PRI auto_increment; result_id varchar(30) NOT NULL UNI; quiz_id varchar(30) NOT NULL; student_id varchar(50) NOT NULL; student_name varchar(255) NULL DEFAULT NULL; obtained_marks int(11) NULL DEFAULT 0; percentage decimal(5,2) NULL DEFAULT 0.00; grade varchar(10) NULL DEFAULT NULL; submitted_at datetime NULL DEFAULT NULL; status varchar(20) NULL DEFAULT 'Completed' |
| `report_card_comments` | id int(11) NOT NULL PRI auto_increment; student_id varchar(250) NULL DEFAULT NULL; exam_id varchar(250) NULL DEFAULT NULL; teacher_remarks text NULL DEFAULT NULL; principal_remarks text NULL DEFAULT NULL; status varchar(20) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; created_by varchar(50) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; updated_by varchar(50) NULL DEFAULT NULL |
| `result_master` | id int(255) NOT NULL PRI auto_increment; result_id varchar(255) NULL DEFAULT NULL; exam_id varchar(255) NULL DEFAULT NULL; subject_id varchar(50) NULL DEFAULT NULL; student_id varchar(255) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; total_marks varchar(255) NULL DEFAULT NULL; obtained_marks varchar(255) NULL DEFAULT NULL; subject_status varchar(50) NULL DEFAULT NULL; percentage varchar(255) NULL DEFAULT NULL; grade varchar(255) NULL DEFAULT NULL; result_status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL |
| `role_master` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; role_id varchar(255) NULL DEFAULT NULL; role varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `role_permissions` | id int(255) NOT NULL PRI auto_increment; role_permissions_id varchar(255) NULL DEFAULT NULL; role_id varchar(255) NULL DEFAULT NULL; category varchar(255) NULL DEFAULT NULL; can_view varchar(255) NULL DEFAULT NULL; can_edit varchar(255) NULL DEFAULT NULL; can_delete varchar(255) NULL DEFAULT NULL; can_create varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL |
| `school_academic` | id int(255) NOT NULL PRI auto_increment; academic_year varchar(255) NULL DEFAULT NULL; total_students varchar(255) NULL DEFAULT NULL; total_teachers varchar(255) NULL DEFAULT NULL; total_classes varchar(255) NULL DEFAULT NULL; total_sections varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; update_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `school_admins` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; email varchar(255) NULL DEFAULT NULL; mobile varchar(255) NULL DEFAULT NULL; password varchar(255) NULL DEFAULT NULL; last_login varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `school_documents` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; document_type varchar(255) NULL DEFAULT NULL; document_name varchar(255) NULL DEFAULT NULL; document_file varchar(255) NULL DEFAULT NULL; document_type_id varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; update_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `school_registration` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; school_code varchar(255) NULL DEFAULT NULL; registration_id varchar(255) NULL DEFAULT NULL; school_name varchar(255) NULL DEFAULT NULL; short_name varchar(255) NULL DEFAULT NULL; school_logo_url varchar(255) NULL DEFAULT NULL; school_type varchar(255) NULL DEFAULT NULL; board varchar(255) NULL DEFAULT NULL; medium varchar(255) NULL DEFAULT NULL; established_year varchar(255) NULL DEFAULT NULL; established_date varchar(255) NULL DEFAULT NULL; principal_name varchar(255) NULL DEFAULT NULL; principal_mobile varchar(255) NULL DEFAULT NULL; vice_principal_name varchar(255) NULL DEFAULT NULL; vice_principal_mobile varchar(20) NULL DEFAULT NULL; management_name varchar(255) NULL DEFAULT NULL; management_mobile varchar(255) NULL DEFAULT NULL; director_name varchar(255) NULL DEFAULT NULL; director_mobile varchar(20) NULL DEFAULT NULL; email varchar(255) NULL DEFAULT NULL; password varchar(255) NULL DEFAULT NULL; alternate_email varchar(255) NULL DEFAULT NULL; mobile varchar(255) NULL DEFAULT NULL; alternate_mobile varchar(255) NULL DEFAULT NULL; website varchar(255) NULL DEFAULT NULL; permissions text NULL DEFAULT NULL; address varchar(255) NULL DEFAULT NULL; city varchar(255) NULL DEFAULT NULL; district varchar(255) NULL DEFAULT NULL; state varchar(255) NULL DEFAULT NULL; country varchar(255) NULL DEFAULT NULL; phone varchar(255) NULL DEFAULT NULL; pincode varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `school_subscription` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; plan_name varchar(255) NULL DEFAULT NULL; plan_type varchar(255) NULL DEFAULT NULL; amount varchar(255) NULL DEFAULT NULL; discount_amount varchar(255) NULL DEFAULT NULL; final_amount varchar(255) NULL DEFAULT NULL; start_date varchar(255) NULL DEFAULT NULL; end_date varchar(255) NULL DEFAULT NULL; payment_status varchar(255) NULL DEFAULT NULL; payment_mode varchar(255) NULL DEFAULT NULL; payment_reference_id varchar(255) NULL DEFAULT NULL; transaction_id varchar(255) NULL DEFAULT NULL; invoice_number varchar(255) NULL DEFAULT NULL; invoice_file varchar(255) NULL DEFAULT NULL; renew varchar(255) NULL DEFAULT NULL; qr_image varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `section_master` | id int(11) NOT NULL PRI auto_increment; section_id varchar(20) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; section_name varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `staff` | id int(11) NOT NULL PRI auto_increment; school_id varchar(50) NULL DEFAULT NULL MUL; employee_id varchar(50) NULL DEFAULT NULL; registration_id varchar(50) NULL DEFAULT NULL; first_name varchar(100) NULL DEFAULT NULL; last_name varchar(100) NULL DEFAULT NULL; gender varchar(20) NULL DEFAULT NULL; dob date NULL DEFAULT NULL; blood_group varchar(20) NULL DEFAULT NULL; mobile varchar(15) NULL DEFAULT NULL; secondary_mobile varchar(200) NULL DEFAULT NULL; email varchar(100) NULL DEFAULT NULL; password varchar(255) NOT NULL; department_id varchar(50) NULL DEFAULT NULL; designation_id varchar(50) NULL DEFAULT NULL; joining_date date NULL DEFAULT NULL; role_id varchar(50) NULL DEFAULT NULL; subject_id text NULL DEFAULT NULL; access_permission text NULL DEFAULT NULL; basic_salary decimal(10,2) NULL DEFAULT 0.00; profile_photo varchar(255) NULL DEFAULT NULL; status enum('Active','Inactive') NULL DEFAULT 'Active'; created_at datetime NULL DEFAULT NULL; updated_at datetime NULL DEFAULT NULL; created_by varchar(50) NULL DEFAULT NULL; updated_by varchar(50) NULL DEFAULT NULL |
| `staff_address` | id int(11) NOT NULL PRI auto_increment; employee_id varchar(255) NULL DEFAULT NULL MUL; school_id varchar(50) NULL DEFAULT NULL; address_type enum('current','permanent') NULL DEFAULT NULL MUL; address text NULL DEFAULT NULL; city varchar(100) NULL DEFAULT NULL; state_id varchar(50) NULL DEFAULT NULL; district_id varchar(50) NULL DEFAULT NULL; pincode varchar(10) NULL DEFAULT NULL; country varchar(50) NULL DEFAULT 'India'; status enum('Active','Inactive') NULL DEFAULT 'Active'; created_at datetime NULL DEFAULT NULL; updated_at datetime NULL DEFAULT NULL; created_by varchar(50) NULL DEFAULT NULL; updated_by varchar(50) NULL DEFAULT NULL |
| `staff_bank_details` | id int(255) NOT NULL PRI auto_increment; bank_details_id varchar(255) NULL DEFAULT NULL; employee_id varchar(255) NULL DEFAULT NULL; registration_id varchar(255) NULL DEFAULT NULL; bank_name varchar(255) NULL DEFAULT NULL; account_number varchar(255) NULL DEFAULT NULL; ifsc_code varchar(255) NULL DEFAULT NULL; branch_name varchar(255) NULL DEFAULT NULL; upi_id varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `staff_departments_master` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; department_id varchar(255) NULL DEFAULT NULL; department_name varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `staff_designation_master` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; designation_id varchar(255) NULL DEFAULT NULL; designation_name varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `staff_document` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; employee_id varchar(255) NULL DEFAULT NULL; document_type_id varchar(255) NULL DEFAULT NULL; document_name_url varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `staff_education` | id int(11) NOT NULL PRI auto_increment; employee_id varchar(50) NULL DEFAULT NULL MUL; school_id varchar(50) NULL DEFAULT NULL; degree varchar(100) NULL DEFAULT NULL; degree_id varchar(50) NULL DEFAULT NULL; institution varchar(255) NULL DEFAULT NULL; year_of_passing year(4) NULL DEFAULT NULL; percentage decimal(5,2) NULL DEFAULT NULL; grade varchar(10) NULL DEFAULT NULL; certificate_url varchar(255) NULL DEFAULT NULL; status enum('Active','Inactive') NULL DEFAULT 'Active'; created_at datetime NULL DEFAULT NULL; updated_at datetime NULL DEFAULT NULL; created_by varchar(50) NULL DEFAULT NULL; updated_by varchar(50) NULL DEFAULT NULL |
| `staff_emergency_contact` | id int(11) NOT NULL PRI auto_increment; employee_id varchar(50) NULL DEFAULT NULL MUL; school_id varchar(50) NULL DEFAULT NULL; contact_name varchar(100) NULL DEFAULT NULL; relation varchar(50) NULL DEFAULT NULL; mobile varchar(255) NULL DEFAULT NULL; alternate_mobile varchar(15) NULL DEFAULT NULL; email varchar(100) NULL DEFAULT NULL; address text NULL DEFAULT NULL; status enum('Active','Inactive') NULL DEFAULT 'Active'; created_at datetime NULL DEFAULT NULL; updated_at datetime NULL DEFAULT NULL; created_by varchar(50) NULL DEFAULT NULL; updated_by varchar(50) NULL DEFAULT NULL |
| `staff_experience` | id int(11) NOT NULL PRI auto_increment; employee_id varchar(255) NULL DEFAULT NULL MUL; school_id varchar(50) NULL DEFAULT NULL; company_name varchar(255) NULL DEFAULT NULL; designation varchar(100) NULL DEFAULT NULL; start_date date NULL DEFAULT NULL; end_date date NULL DEFAULT NULL; is_current enum('Yes','No') NULL DEFAULT 'No'; total_experience_years decimal(5,2) NULL DEFAULT NULL; designation_id varchar(255) NULL DEFAULT NULL; experience_letter varchar(255) NULL DEFAULT NULL; remarks text NULL DEFAULT NULL; status enum('Active','Inactive') NULL DEFAULT 'Active'; created_at datetime NULL DEFAULT NULL; updated_at datetime NULL DEFAULT NULL; created_by varchar(50) NULL DEFAULT NULL; updated_by varchar(50) NULL DEFAULT NULL |
| `staff_family` | id int(11) NOT NULL PRI auto_increment; employee_id varchar(50) NULL DEFAULT NULL MUL; school_id varchar(50) NULL DEFAULT NULL; member_name varchar(100) NULL DEFAULT NULL; relation varchar(50) NULL DEFAULT NULL; dob date NULL DEFAULT NULL; occupation varchar(100) NULL DEFAULT NULL; mobile varchar(15) NULL DEFAULT NULL; status enum('Active','Inactive') NULL DEFAULT 'Active'; created_at datetime NULL DEFAULT NULL; updated_at datetime NULL DEFAULT NULL; created_by varchar(50) NULL DEFAULT NULL; updated_by varchar(50) NULL DEFAULT NULL |
| `staff_log` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; employee_id varchar(255) NULL DEFAULT NULL; registration_id varchar(255) NULL DEFAULT NULL; first_name varchar(255) NULL DEFAULT NULL; last_name varchar(255) NULL DEFAULT NULL; gender varchar(255) NULL DEFAULT NULL; dob varchar(255) NULL DEFAULT NULL; blood_group varchar(255) NULL DEFAULT NULL; mobile varchar(255) NULL DEFAULT NULL; email varchar(255) NULL DEFAULT NULL; address varchar(255) NULL DEFAULT NULL; city varchar(255) NULL DEFAULT NULL; state_id varchar(255) NULL DEFAULT NULL; district_id varchar(255) NULL DEFAULT NULL; pincode varchar(255) NULL DEFAULT NULL; joining_date varchar(255) NULL DEFAULT NULL; designation_id varchar(255) NULL DEFAULT NULL; department_id varchar(255) NULL DEFAULT NULL; role_id varchar(255) NULL DEFAULT NULL; subject_id text NULL DEFAULT NULL; profile_photo varchar(255) NULL DEFAULT NULL; password varchar(255) NULL DEFAULT NULL; basic_salary varchar(255) NULL DEFAULT NULL; access_permission varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; action varchar(50) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL; current_address text NULL DEFAULT NULL; current_city varchar(100) NULL DEFAULT NULL; current_state_id varchar(50) NULL DEFAULT NULL; current_district_id varchar(50) NULL DEFAULT NULL; current_pincode varchar(10) NULL DEFAULT NULL; permanent_address text NULL DEFAULT NULL; permanent_city varchar(100) NULL DEFAULT NULL; permanent_state_id varchar(50) NULL DEFAULT NULL; permanent_district_id varchar(50) NULL DEFAULT NULL; permanent_pincode varchar(10) NULL DEFAULT NULL |
| `staff_payment` | id int(11) NOT NULL PRI auto_increment; payment_id varchar(255) NULL DEFAULT NULL; employee_id varchar(255) NULL DEFAULT NULL MUL; school_id varchar(50) NULL DEFAULT NULL MUL; amount varchar(255) NULL DEFAULT NULL; mode_of_payment varchar(100) NULL DEFAULT NULL; remarks varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(200) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL; status varchar(200) NULL DEFAULT NULL; payment_date varchar(255) NULL DEFAULT NULL; advance varchar(200) NULL DEFAULT NULL; transaction_id varchar(100) NULL DEFAULT NULL |
| `student_address` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; student_id varchar(255) NULL DEFAULT NULL; p_state varchar(255) NULL DEFAULT NULL; p_district varchar(255) NULL DEFAULT NULL; p_city varchar(255) NULL DEFAULT NULL; p_pincode varchar(255) NULL DEFAULT NULL; country varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `student_attendance` | id int(255) NOT NULL PRI auto_increment; attendance_id varchar(255) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; student_id varchar(255) NULL DEFAULT NULL; section_id varchar(255) NULL DEFAULT NULL; class_id varchar(255) NULL DEFAULT NULL; session_id varchar(255) NULL DEFAULT NULL; session_type varchar(255) NULL DEFAULT NULL; session_type_id int(11) NULL DEFAULT 1; attendance_status varchar(255) NULL DEFAULT NULL; month varchar(255) NULL DEFAULT NULL; year varchar(255) NULL DEFAULT NULL; date varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; update_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL; period_id varchar(255) NULL DEFAULT NULL; subject_id varchar(255) NULL DEFAULT NULL |
| `student_class` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; student_id varchar(255) NULL DEFAULT NULL; class_id varchar(255) NULL DEFAULT NULL; promotion_status varchar(255) NULL DEFAULT NULL; admission_type varchar(255) NULL DEFAULT NULL; admission_date varchar(255) NULL DEFAULT NULL; section_id varchar(255) NULL DEFAULT NULL; academic_year varchar(255) NULL DEFAULT NULL; remarks varchar(255) NULL DEFAULT NULL; transfer varchar(255) NULL DEFAULT NULL; readmission varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; update_by varchar(255) NULL DEFAULT NULL |
| `student_class_enrollment` | id int(11) NOT NULL PRI auto_increment; enrollment_id varchar(30) NOT NULL UNI; student_id varchar(50) NOT NULL; class_id varchar(50) NOT NULL; section_id varchar(50) NULL DEFAULT NULL; session_id varchar(50) NOT NULL; subject_id varchar(50) NULL DEFAULT NULL; enrollment_date date NULL DEFAULT NULL; status varchar(20) NULL DEFAULT 'Active'; created_at datetime NULL DEFAULT NULL; created_by varchar(100) NULL DEFAULT NULL |
| `student_details` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; student_id varchar(255) NULL DEFAULT NULL; class_id varchar(255) NULL DEFAULT NULL; hostel_required varchar(255) NULL DEFAULT NULL; transport_required varchar(255) NULL DEFAULT NULL; route_id varchar(255) NULL DEFAULT NULL; transport_type_id varchar(255) NULL DEFAULT NULL; distance_range varchar(100) NULL DEFAULT NULL; transport_fee_id varchar(255) NULL DEFAULT NULL; bus_no varchar(255) NULL DEFAULT NULL; hostel_id varchar(255) NULL DEFAULT NULL; hostel_room_no varchar(100) NULL DEFAULT NULL; class_roll_number varchar(255) NULL DEFAULT NULL; section_id varchar(255) NULL DEFAULT NULL; session_id varchar(222) NULL DEFAULT NULL; student_image_url varchar(255) NULL DEFAULT NULL; state_id varchar(50) NULL DEFAULT NULL; district_id varchar(50) NULL DEFAULT NULL; fee_details text NULL DEFAULT NULL; course_id varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL; fee_plan_id varchar(255) NULL DEFAULT NULL; passing_year_id varchar(255) NULL DEFAULT NULL; grade_id varchar(255) NULL DEFAULT NULL |
| `student_details_log` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; student_id varchar(255) NULL DEFAULT NULL; class_id varchar(255) NULL DEFAULT NULL; promote_to_class_id varchar(50) NULL DEFAULT NULL; hostel_required varchar(255) NULL DEFAULT NULL; transport_required varchar(255) NULL DEFAULT NULL; route_id varchar(255) NULL DEFAULT NULL; transport_type_id varchar(255) NULL DEFAULT NULL; bus_no varchar(255) NULL DEFAULT NULL; hostel_id varchar(255) NULL DEFAULT NULL; hostel_room_no varchar(100) NULL DEFAULT NULL; class_roll_number varchar(255) NULL DEFAULT NULL; new_roll_number varchar(20) NULL DEFAULT NULL; section_id varchar(255) NULL DEFAULT NULL; promote_to_section_id varchar(50) NULL DEFAULT NULL; session_id varchar(222) NULL DEFAULT NULL; new_session_id varchar(50) NULL DEFAULT NULL; student_image_url varchar(255) NULL DEFAULT NULL; fee_details text NULL DEFAULT NULL; course_id varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL; fee_plan_id varchar(255) NULL DEFAULT NULL; passing_year_id varchar(255) NULL DEFAULT NULL; grade_id varchar(255) NULL DEFAULT NULL; promotion_note text NULL DEFAULT NULL; promotion_date datetime NULL DEFAULT NULL |
| `student_documents` | id int(255) NOT NULL PRI auto_increment; document_id varchar(255) NULL DEFAULT NULL; student_id varchar(245) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; document_type_id varchar(255) NULL DEFAULT NULL; document_name_url varchar(255) NULL DEFAULT NULL; document_type_name varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(245) NULL DEFAULT NULL; created_by varchar(200) NULL DEFAULT NULL; updated_by varchar(200) NULL DEFAULT NULL |
| `student_fee_monthly` | id int(11) NOT NULL PRI auto_increment; student_fee_monthly_id varchar(255) NULL DEFAULT NULL; student_id varchar(50) NOT NULL MUL; school_id varchar(50) NOT NULL; class_id varchar(50) NULL DEFAULT NULL; section_id varchar(50) NULL DEFAULT NULL; session_id varchar(50) NULL DEFAULT NULL; month varchar(20) NOT NULL; year int(11) NOT NULL; total_amount decimal(10,2) NULL DEFAULT 0.00; discount_amount decimal(10,2) NULL DEFAULT 0.00; discount_reason text NULL DEFAULT NULL; waiver_amount decimal(10,2) NULL DEFAULT 0.00; waiver_reason text NULL DEFAULT NULL; waiver_by varchar(100) NULL DEFAULT NULL; fine_amount decimal(10,2) NULL DEFAULT 0.00; fine_waived decimal(10,2) NULL DEFAULT 0.00; advance_used decimal(10,2) NULL DEFAULT 0.00; previous_due decimal(10,2) NULL DEFAULT 0.00; payable_amount decimal(10,2) NULL DEFAULT 0.00; paid_amount decimal(10,2) NULL DEFAULT 0.00; due_amount decimal(10,2) NULL DEFAULT 0.00; status enum('Pending','Paid','Partial','Waived','Advance','Overdue') NULL DEFAULT 'Pending'; due_date date NULL DEFAULT NULL; paid_date date NULL DEFAULT NULL; created_at datetime NULL DEFAULT NULL; updated_at datetime NULL DEFAULT NULL |
| `student_fee_wallet` | id int(11) NOT NULL PRI auto_increment; student_wallet_id varchar(255) NULL DEFAULT NULL; student_id varchar(50) NOT NULL UNI; school_id varchar(50) NOT NULL; advance_balance decimal(10,2) NULL DEFAULT 0.00; total_advance_paid decimal(10,2) NULL DEFAULT 0.00; total_advance_used decimal(10,2) NULL DEFAULT 0.00; status varchar(255) NULL DEFAULT NULL; updated_at datetime NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `student_marks` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NOT NULL; class_id varchar(255) NOT NULL; subject_id varchar(255) NOT NULL; max_obtained varchar(255) NOT NULL; attendance_status varchar(255) NOT NULL; status varchar(255) NOT NULL; created_at varchar(255) NOT NULL; update_at varchar(255) NOT NULL; created_by varchar(255) NOT NULL; updated_by varchar(255) NOT NULL |
| `student_parent_details` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NOT NULL; student_id varchar(255) NOT NULL; parent_mobile_number varchar(255) NULL DEFAULT NULL; father_name varchar(255) NULL DEFAULT NULL; mother_name varchar(255) NULL DEFAULT NULL; guardian_name varchar(255) NULL DEFAULT NULL; guardian_phone varchar(255) NULL DEFAULT NULL; mother_qualification varchar(255) NULL DEFAULT NULL; mother_occupation varchar(255) NULL DEFAULT NULL; father_qualification varchar(255) NULL DEFAULT NULL; father_occupation varchar(255) NULL DEFAULT NULL; guardian_qualification varchar(255) NULL DEFAULT NULL; guardian_occupation varchar(255) NULL DEFAULT NULL; guardian_relation varchar(255) NULL DEFAULT NULL; emergency_number varchar(255) NULL DEFAULT NULL; father_income varchar(255) NULL DEFAULT NULL; mother_income varchar(255) NULL DEFAULT NULL; father_adhar_card varchar(255) NULL DEFAULT NULL; mother_adhar_card varchar(255) NULL DEFAULT NULL; mother_email_id varchar(255) NULL DEFAULT NULL; father_email_id varchar(255) NULL DEFAULT NULL; guardian_adhar varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `student_registration` | id int(11) NOT NULL PRI auto_increment; school_id varchar(256) NULL DEFAULT NULL; registration_id varchar(245) NULL DEFAULT NULL; student_id varchar(200) NULL DEFAULT NULL; student_name varchar(200) NULL DEFAULT NULL; email varchar(255) NULL DEFAULT NULL; gender_id varchar(200) NULL DEFAULT NULL; bloodgroup_id varchar(255) NULL DEFAULT NULL; dob varchar(200) NULL DEFAULT NULL; weight varchar(255) NULL DEFAULT NULL; hight varchar(255) NULL DEFAULT NULL; pen_no varchar(255) NULL DEFAULT NULL; mobile_number varchar(245) NULL DEFAULT NULL; city varchar(255) NULL DEFAULT NULL; pincode varchar(255) NULL DEFAULT NULL; address varchar(200) NULL DEFAULT NULL; permanent_address varchar(200) NULL DEFAULT NULL; adhar_number varchar(200) NULL DEFAULT NULL; admission_date varchar(200) NULL DEFAULT NULL; admission_No varchar(255) NULL DEFAULT NULL; joining_date varchar(255) NULL DEFAULT NULL; previous_class_id varchar(255) NULL DEFAULT NULL; passing_year varchar(255) NULL DEFAULT NULL; school_name varchar(255) NULL DEFAULT NULL; previous_year_id varchar(100) NULL DEFAULT NULL; status varchar(200) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(245) NULL DEFAULT NULL; created_by varchar(245) NULL DEFAULT NULL; studimg_url varchar(500) NULL DEFAULT NULL; updated_by varchar(200) NULL DEFAULT NULL; religion_id varchar(255) NULL DEFAULT NULL; category_id varchar(255) NULL DEFAULT NULL |
| `subject_master` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; subject_name varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `super_admin` | id int(11) NOT NULL PRI auto_increment; admin_id varchar(50) NOT NULL UNI; username varchar(100) NOT NULL; email varchar(255) NOT NULL UNI; password varchar(255) NOT NULL; phone varchar(20) NULL DEFAULT NULL; profile_photo varchar(255) NULL DEFAULT NULL; status enum('Active','Inactive') NULL DEFAULT 'Active'; created_by varchar(100) NULL DEFAULT NULL; created_at datetime NULL DEFAULT NULL; updated_by varchar(100) NULL DEFAULT NULL; updated_at datetime NULL DEFAULT NULL |
| `teacher_class_assign` | id int(255) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; class_id varchar(255) NULL DEFAULT NULL; department_id varchar(255) NULL DEFAULT NULL; section_id varchar(255) NULL DEFAULT NULL; session_id varchar(255) NULL DEFAULT NULL; subject_id text NULL DEFAULT NULL; employee_id varchar(255) NULL DEFAULT NULL; role_id varchar(255) NULL DEFAULT NULL; teacher_assign_id varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `timetable_settings` | id int(11) NOT NULL PRI auto_increment; setting_key varchar(100) NOT NULL UNI; setting_value text NULL DEFAULT NULL; created_at datetime NULL DEFAULT NULL; updated_at datetime NULL DEFAULT NULL |
| `transport_fee_master` | id int(255) NOT NULL PRI auto_increment; transport_fee_id varchar(20) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; transport_fee_name varchar(255) NULL DEFAULT NULL; distance_range varchar(255) NULL DEFAULT NULL; amount varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |
| `visitors` | id int(11) NOT NULL PRI auto_increment; visitor_id varchar(50) NULL DEFAULT NULL; school_id varchar(50) NULL DEFAULT '1'; visitor_name varchar(255) NULL DEFAULT NULL; phone varchar(20) NULL DEFAULT NULL; email varchar(255) NULL DEFAULT NULL; purpose_id varchar(50) NULL DEFAULT NULL; whome_to_meet varchar(255) NULL DEFAULT NULL; department_id varchar(255) NULL DEFAULT NULL; check_in varchar(50) NULL DEFAULT NULL; check_out varchar(50) NULL DEFAULT NULL; visit_status varchar(50) NULL DEFAULT NULL; id_card_issued varchar(10) NULL DEFAULT NULL; vehicle_no varchar(100) NULL DEFAULT NULL; address text NULL DEFAULT NULL; remarks text NULL DEFAULT NULL; status varchar(50) NULL DEFAULT NULL; created_at varchar(50) NULL DEFAULT NULL; created_by varchar(100) NULL DEFAULT NULL; updated_at varchar(50) NULL DEFAULT NULL; updated_by varchar(100) NULL DEFAULT NULL |
| `visitors_log` | id int(11) NOT NULL PRI auto_increment; visitor_id varchar(50) NULL DEFAULT NULL; school_id varchar(50) NULL DEFAULT '1'; visitor_name varchar(255) NULL DEFAULT NULL; phone varchar(20) NULL DEFAULT NULL; email varchar(255) NULL DEFAULT NULL; purpose_id varchar(50) NULL DEFAULT NULL; whome_to_meet varchar(255) NULL DEFAULT NULL; department_id varchar(255) NULL DEFAULT NULL; check_in varchar(50) NULL DEFAULT NULL; check_out varchar(50) NULL DEFAULT NULL; visit_status varchar(50) NULL DEFAULT NULL; id_card_issued varchar(10) NULL DEFAULT NULL; vehicle_no varchar(100) NULL DEFAULT NULL; address text NULL DEFAULT NULL; remarks text NULL DEFAULT NULL; status varchar(50) NULL DEFAULT NULL; created_at varchar(50) NULL DEFAULT NULL; created_by varchar(100) NULL DEFAULT NULL; updated_at varchar(50) NULL DEFAULT NULL; updated_by varchar(100) NULL DEFAULT NULL |
| `visitor_purpose_master` | id int(11) NOT NULL PRI auto_increment; school_id varchar(255) NULL DEFAULT NULL; purpose_id varchar(50) NOT NULL; purpose_name varchar(100) NOT NULL; status varchar(20) NULL DEFAULT 'Active'; created_at varchar(50) NULL DEFAULT NULL; created_by varchar(100) NULL DEFAULT NULL; updated_at varchar(50) NULL DEFAULT NULL; updated_by varchar(100) NULL DEFAULT NULL |
| `_transport_fee` | id int(255) NOT NULL PRI auto_increment; course_id varchar(20) NULL DEFAULT NULL; school_id varchar(255) NULL DEFAULT NULL; courses_name varchar(255) NULL DEFAULT NULL; duration varchar(255) NULL DEFAULT NULL; status varchar(255) NULL DEFAULT NULL; created_at varchar(255) NULL DEFAULT NULL; updated_at varchar(255) NULL DEFAULT NULL; created_by varchar(255) NULL DEFAULT NULL; updated_by varchar(255) NULL DEFAULT NULL |

### Table constraints

| Table | Constraint | Type |
|---|---|---|
| admin_member | PRIMARY | PRIMARY KEY |
| admin_member | email | UNIQUE |
| admin_member | email_2 | UNIQUE |
| assignments | PRIMARY | PRIMARY KEY |
| assignments | assignment_id | UNIQUE |
| assignment_submissions | PRIMARY | PRIMARY KEY |
| assignment_submissions | submission_id | UNIQUE |
| class_attendance | PRIMARY | PRIMARY KEY |
| class_attendance | attendance_id | UNIQUE |
| class_master | PRIMARY | PRIMARY KEY |
| class_rack_no | PRIMARY | PRIMARY KEY |
| class_recordings | PRIMARY | PRIMARY KEY |
| class_recordings | recording_id | UNIQUE |
| class_timetable | PRIMARY | PRIMARY KEY |
| document_type_master | PRIMARY | PRIMARY KEY |
| employee_attendance | PRIMARY | PRIMARY KEY |
| employee_salary | PRIMARY | PRIMARY KEY |
| event_agenda | PRIMARY | PRIMARY KEY |
| event_master | PRIMARY | PRIMARY KEY |
| event_payments | PRIMARY | PRIMARY KEY |
| event_registrations | PRIMARY | PRIMARY KEY |
| exam_master | PRIMARY | PRIMARY KEY |
| exam_schedule | PRIMARY | PRIMARY KEY |
| expenses | PRIMARY | PRIMARY KEY |
| expense_head | PRIMARY | PRIMARY KEY |
| fee_collection_details | PRIMARY | PRIMARY KEY |
| fee_due | PRIMARY | PRIMARY KEY |
| fee_ledger | PRIMARY | PRIMARY KEY |
| fee_name | PRIMARY | PRIMARY KEY |
| fee_payments | PRIMARY | PRIMARY KEY |
| fee_structure | PRIMARY | PRIMARY KEY |
| fee_type_master | PRIMARY | PRIMARY KEY |
| gallery_master | PRIMARY | PRIMARY KEY |
| grade_master | PRIMARY | PRIMARY KEY |
| holiday | PRIMARY | PRIMARY KEY |
| library_card_requests | PRIMARY | PRIMARY KEY |
| library_categories | PRIMARY | PRIMARY KEY |
| library_fine_payments | PRIMARY | PRIMARY KEY |
| library_issued_books | PRIMARY | PRIMARY KEY |
| live_classes | PRIMARY | PRIMARY KEY |
| live_classes | class_id | UNIQUE |
| login | PRIMARY | PRIMARY KEY |
| master_add_on_fee | PRIMARY | PRIMARY KEY |
| master_author | PRIMARY | PRIMARY KEY |
| master_blood_groups | PRIMARY | PRIMARY KEY |
| master_boards | PRIMARY | PRIMARY KEY |
| master_categories | PRIMARY | PRIMARY KEY |
| master_class_room | PRIMARY | PRIMARY KEY |
| master_courses | PRIMARY | PRIMARY KEY |
| master_degree | PRIMARY | PRIMARY KEY |
| master_district | PRIMARY | PRIMARY KEY |
| master_edition | PRIMARY | PRIMARY KEY |
| master_established_year | PRIMARY | PRIMARY KEY |
| master_event_type | PRIMARY | PRIMARY KEY |
| master_fee_name | PRIMARY | PRIMARY KEY |
| master_fee_plans | PRIMARY | PRIMARY KEY |
| master_fee_structure | PRIMARY | PRIMARY KEY |
| master_fine | PRIMARY | PRIMARY KEY |
| master_gardian_relatation | PRIMARY | PRIMARY KEY |
| master_genders | PRIMARY | PRIMARY KEY |
| master_holiday | PRIMARY | PRIMARY KEY |
| master_holiday_type | PRIMARY | PRIMARY KEY |
| master_hostels | PRIMARY | PRIMARY KEY |
| master_library_books | PRIMARY | PRIMARY KEY |
| master_location | PRIMARY | PRIMARY KEY |
| master_mediums | PRIMARY | PRIMARY KEY |
| master_occupation | PRIMARY | PRIMARY KEY |
| master_period | PRIMARY | PRIMARY KEY |
| master_player_roles | PRIMARY | PRIMARY KEY |
| master_previous_years | PRIMARY | PRIMARY KEY |
| master_publisher | PRIMARY | PRIMARY KEY |
| master_qualification | PRIMARY | PRIMARY KEY |
| master_religions | PRIMARY | PRIMARY KEY |
| master_routes | PRIMARY | PRIMARY KEY |
| master_school_document_type | PRIMARY | PRIMARY KEY |
| master_school_type | PRIMARY | PRIMARY KEY |
| master_sections | PRIMARY | PRIMARY KEY |
| master_session | PRIMARY | PRIMARY KEY |
| master_sports | PRIMARY | PRIMARY KEY |
| master_staff_document_type | PRIMARY | PRIMARY KEY |
| master_state | PRIMARY | PRIMARY KEY |
| master_subjects | PRIMARY | PRIMARY KEY |
| master_transport | PRIMARY | PRIMARY KEY |
| master_transport_fee | PRIMARY | PRIMARY KEY |
| master_transport_route | PRIMARY | PRIMARY KEY |
| master_transport_type | PRIMARY | PRIMARY KEY |
| master_transport_type | transport_type_id | UNIQUE |
| membership_master | PRIMARY | PRIMARY KEY |
| menu_items | PRIMARY | PRIMARY KEY |
| menu_permissions | PRIMARY | PRIMARY KEY |
| notice_board | PRIMARY | PRIMARY KEY |
| notice_board | notice_id | UNIQUE |
| notice_views | PRIMARY | PRIMARY KEY |
| passing_year | PRIMARY | PRIMARY KEY |
| payment_methods | PRIMARY | PRIMARY KEY |
| previous_class | PRIMARY | PRIMARY KEY |
| quizzes | PRIMARY | PRIMARY KEY |
| quizzes | quiz_id | UNIQUE |
| quiz_results | PRIMARY | PRIMARY KEY |
| quiz_results | result_id | UNIQUE |
| report_card_comments | PRIMARY | PRIMARY KEY |
| result_master | PRIMARY | PRIMARY KEY |
| role_master | PRIMARY | PRIMARY KEY |
| role_permissions | PRIMARY | PRIMARY KEY |
| school_academic | PRIMARY | PRIMARY KEY |
| school_admins | PRIMARY | PRIMARY KEY |
| school_documents | PRIMARY | PRIMARY KEY |
| school_registration | PRIMARY | PRIMARY KEY |
| school_subscription | PRIMARY | PRIMARY KEY |
| section_master | PRIMARY | PRIMARY KEY |
| staff | PRIMARY | PRIMARY KEY |
| staff_address | PRIMARY | PRIMARY KEY |
| staff_bank_details | PRIMARY | PRIMARY KEY |
| staff_departments_master | PRIMARY | PRIMARY KEY |
| staff_designation_master | PRIMARY | PRIMARY KEY |
| staff_document | PRIMARY | PRIMARY KEY |
| staff_education | PRIMARY | PRIMARY KEY |
| staff_emergency_contact | PRIMARY | PRIMARY KEY |
| staff_experience | PRIMARY | PRIMARY KEY |
| staff_family | PRIMARY | PRIMARY KEY |
| staff_log | PRIMARY | PRIMARY KEY |
| staff_payment | PRIMARY | PRIMARY KEY |
| student_address | PRIMARY | PRIMARY KEY |
| student_attendance | PRIMARY | PRIMARY KEY |
| student_class | PRIMARY | PRIMARY KEY |
| student_class_enrollment | PRIMARY | PRIMARY KEY |
| student_class_enrollment | enrollment_id | UNIQUE |
| student_details | PRIMARY | PRIMARY KEY |
| student_details_log | PRIMARY | PRIMARY KEY |
| student_documents | PRIMARY | PRIMARY KEY |
| student_fee_monthly | PRIMARY | PRIMARY KEY |
| student_fee_monthly | unique_month | UNIQUE |
| student_fee_wallet | PRIMARY | PRIMARY KEY |
| student_fee_wallet | student_id | UNIQUE |
| student_fee_wallet | unique_student | UNIQUE |
| student_marks | PRIMARY | PRIMARY KEY |
| student_parent_details | PRIMARY | PRIMARY KEY |
| student_registration | PRIMARY | PRIMARY KEY |
| subject_master | PRIMARY | PRIMARY KEY |
| super_admin | PRIMARY | PRIMARY KEY |
| super_admin | admin_id | UNIQUE |
| super_admin | email | UNIQUE |
| teacher_class_assign | PRIMARY | PRIMARY KEY |
| timetable_settings | PRIMARY | PRIMARY KEY |
| timetable_settings | setting_key | UNIQUE |
| transport_fee_master | PRIMARY | PRIMARY KEY |
| visitors | PRIMARY | PRIMARY KEY |
| visitors_log | PRIMARY | PRIMARY KEY |
| visitor_purpose_master | PRIMARY | PRIMARY KEY |
| _transport_fee | PRIMARY | PRIMARY KEY |

### Index definitions

| Table | Index | Non-unique | Sequence | Column | Type |
|---|---|---:|---:|---|---|
| admin_member | email | 0 | 1 | email | BTREE |
| admin_member | email_2 | 0 | 1 | email | BTREE |
| admin_member | PRIMARY | 0 | 1 | id | BTREE |
| assignments | assignment_id | 0 | 1 | assignment_id | BTREE |
| assignments | PRIMARY | 0 | 1 | id | BTREE |
| assignment_submissions | PRIMARY | 0 | 1 | id | BTREE |
| assignment_submissions | submission_id | 0 | 1 | submission_id | BTREE |
| class_attendance | attendance_id | 0 | 1 | attendance_id | BTREE |
| class_attendance | PRIMARY | 0 | 1 | id | BTREE |
| class_master | PRIMARY | 0 | 1 | id | BTREE |
| class_rack_no | PRIMARY | 0 | 1 | id | BTREE |
| class_recordings | PRIMARY | 0 | 1 | id | BTREE |
| class_recordings | recording_id | 0 | 1 | recording_id | BTREE |
| class_timetable | PRIMARY | 0 | 1 | id | BTREE |
| document_type_master | PRIMARY | 0 | 1 | id | BTREE |
| employee_attendance | PRIMARY | 0 | 1 | id | BTREE |
| employee_salary | PRIMARY | 0 | 1 | id | BTREE |
| event_agenda | PRIMARY | 0 | 1 | id | BTREE |
| event_master | PRIMARY | 0 | 1 | id | BTREE |
| event_payments | PRIMARY | 0 | 1 | id | BTREE |
| event_registrations | PRIMARY | 0 | 1 | id | BTREE |
| exam_master | PRIMARY | 0 | 1 | id | BTREE |
| exam_schedule | idx_school_id | 1 | 1 | school_id | BTREE |
| exam_schedule | PRIMARY | 0 | 1 | id | BTREE |
| exam_subjects | idx_school_id | 1 | 1 | school_id | BTREE |
| expenses | PRIMARY | 0 | 1 | id | BTREE |
| expense_head | PRIMARY | 0 | 1 | id | BTREE |
| fee_collection_details | PRIMARY | 0 | 1 | id | BTREE |
| fee_due | PRIMARY | 0 | 1 | id | BTREE |
| fee_ledger | PRIMARY | 0 | 1 | id | BTREE |
| fee_name | PRIMARY | 0 | 1 | id | BTREE |
| fee_payments | PRIMARY | 0 | 1 | id | BTREE |
| fee_structure | PRIMARY | 0 | 1 | id | BTREE |
| fee_type_master | PRIMARY | 0 | 1 | id | BTREE |
| gallery_master | PRIMARY | 0 | 1 | id | BTREE |
| grade_master | PRIMARY | 0 | 1 | id | BTREE |
| holiday | PRIMARY | 0 | 1 | id | BTREE |
| library_card_requests | PRIMARY | 0 | 1 | id | BTREE |
| library_categories | PRIMARY | 0 | 1 | id | BTREE |
| library_fine_payments | PRIMARY | 0 | 1 | id | BTREE |
| library_issued_books | PRIMARY | 0 | 1 | id | BTREE |
| live_classes | class_id | 0 | 1 | class_id | BTREE |
| live_classes | PRIMARY | 0 | 1 | id | BTREE |
| login | PRIMARY | 0 | 1 | id | BTREE |
| master_add_on_fee | PRIMARY | 0 | 1 | id | BTREE |
| master_author | PRIMARY | 0 | 1 | id | BTREE |
| master_blood_groups | PRIMARY | 0 | 1 | id | BTREE |
| master_boards | PRIMARY | 0 | 1 | id | BTREE |
| master_categories | PRIMARY | 0 | 1 | id | BTREE |
| master_class_room | PRIMARY | 0 | 1 | id | BTREE |
| master_courses | PRIMARY | 0 | 1 | id | BTREE |
| master_degree | PRIMARY | 0 | 1 | id | BTREE |
| master_district | PRIMARY | 0 | 1 | id | BTREE |
| master_edition | PRIMARY | 0 | 1 | id | BTREE |
| master_established_year | PRIMARY | 0 | 1 | id | BTREE |
| master_event_type | PRIMARY | 0 | 1 | id | BTREE |
| master_fee_name | PRIMARY | 0 | 1 | id | BTREE |
| master_fee_plans | PRIMARY | 0 | 1 | id | BTREE |
| master_fee_structure | PRIMARY | 0 | 1 | id | BTREE |
| master_fine | PRIMARY | 0 | 1 | id | BTREE |
| master_gardian_relatation | PRIMARY | 0 | 1 | id | BTREE |
| master_genders | PRIMARY | 0 | 1 | id | BTREE |
| master_holiday | PRIMARY | 0 | 1 | id | BTREE |
| master_holiday_type | PRIMARY | 0 | 1 | id | BTREE |
| master_hostels | PRIMARY | 0 | 1 | id | BTREE |
| master_library_books | PRIMARY | 0 | 1 | id | BTREE |
| master_location | PRIMARY | 0 | 1 | id | BTREE |
| master_mediums | PRIMARY | 0 | 1 | id | BTREE |
| master_occupation | PRIMARY | 0 | 1 | id | BTREE |
| master_period | PRIMARY | 0 | 1 | id | BTREE |
| master_player_roles | PRIMARY | 0 | 1 | id | BTREE |
| master_previous_years | PRIMARY | 0 | 1 | id | BTREE |
| master_publisher | PRIMARY | 0 | 1 | id | BTREE |
| master_qualification | PRIMARY | 0 | 1 | id | BTREE |
| master_religions | PRIMARY | 0 | 1 | id | BTREE |
| master_routes | PRIMARY | 0 | 1 | id | BTREE |
| master_school_document_type | PRIMARY | 0 | 1 | id | BTREE |
| master_school_type | PRIMARY | 0 | 1 | id | BTREE |
| master_sections | PRIMARY | 0 | 1 | id | BTREE |
| master_session | PRIMARY | 0 | 1 | id | BTREE |
| master_sports | PRIMARY | 0 | 1 | id | BTREE |
| master_staff_document_type | PRIMARY | 0 | 1 | id | BTREE |
| master_state | PRIMARY | 0 | 1 | id | BTREE |
| master_subjects | PRIMARY | 0 | 1 | id | BTREE |
| master_transport | PRIMARY | 0 | 1 | id | BTREE |
| master_transport_fee | PRIMARY | 0 | 1 | id | BTREE |
| master_transport_route | PRIMARY | 0 | 1 | id | BTREE |
| master_transport_type | PRIMARY | 0 | 1 | id | BTREE |
| master_transport_type | transport_type_id | 0 | 1 | transport_type_id | BTREE |
| membership_master | PRIMARY | 0 | 1 | id | BTREE |
| menu_items | PRIMARY | 0 | 1 | id | BTREE |
| menu_permissions | PRIMARY | 0 | 1 | id | BTREE |
| notice_board | idx_school_id | 1 | 1 | school_id | BTREE |
| notice_board | notice_id | 0 | 1 | notice_id | BTREE |
| notice_board | PRIMARY | 0 | 1 | id | BTREE |
| notice_views | PRIMARY | 0 | 1 | id | BTREE |
| passing_year | PRIMARY | 0 | 1 | id | BTREE |
| payment_methods | PRIMARY | 0 | 1 | id | BTREE |
| previous_class | PRIMARY | 0 | 1 | id | BTREE |
| quizzes | PRIMARY | 0 | 1 | id | BTREE |
| quizzes | quiz_id | 0 | 1 | quiz_id | BTREE |
| quiz_results | PRIMARY | 0 | 1 | id | BTREE |
| quiz_results | result_id | 0 | 1 | result_id | BTREE |
| report_card_comments | PRIMARY | 0 | 1 | id | BTREE |
| result_master | PRIMARY | 0 | 1 | id | BTREE |
| role_master | PRIMARY | 0 | 1 | id | BTREE |
| role_permissions | PRIMARY | 0 | 1 | id | BTREE |
| school_academic | PRIMARY | 0 | 1 | id | BTREE |
| school_admins | PRIMARY | 0 | 1 | id | BTREE |
| school_documents | PRIMARY | 0 | 1 | id | BTREE |
| school_registration | PRIMARY | 0 | 1 | id | BTREE |
| school_subscription | PRIMARY | 0 | 1 | id | BTREE |
| section_master | PRIMARY | 0 | 1 | id | BTREE |
| staff | PRIMARY | 0 | 1 | id | BTREE |
| staff | school_id | 1 | 1 | school_id | BTREE |
| staff_address | address_type | 1 | 1 | address_type | BTREE |
| staff_address | employee_id | 1 | 1 | employee_id | BTREE |
| staff_address | PRIMARY | 0 | 1 | id | BTREE |
| staff_bank_details | PRIMARY | 0 | 1 | id | BTREE |
| staff_departments_master | PRIMARY | 0 | 1 | id | BTREE |
| staff_designation_master | PRIMARY | 0 | 1 | id | BTREE |
| staff_document | PRIMARY | 0 | 1 | id | BTREE |
| staff_education | employee_id | 1 | 1 | employee_id | BTREE |
| staff_education | PRIMARY | 0 | 1 | id | BTREE |
| staff_emergency_contact | employee_id | 1 | 1 | employee_id | BTREE |
| staff_emergency_contact | PRIMARY | 0 | 1 | id | BTREE |
| staff_experience | employee_id | 1 | 1 | employee_id | BTREE |
| staff_experience | PRIMARY | 0 | 1 | id | BTREE |
| staff_family | employee_id | 1 | 1 | employee_id | BTREE |
| staff_family | PRIMARY | 0 | 1 | id | BTREE |
| staff_log | PRIMARY | 0 | 1 | id | BTREE |
| staff_payment | idx_employee | 1 | 1 | employee_id | BTREE |
| staff_payment | idx_school_id | 1 | 1 | school_id | BTREE |
| staff_payment | PRIMARY | 0 | 1 | id | BTREE |
| student_address | PRIMARY | 0 | 1 | id | BTREE |
| student_attendance | PRIMARY | 0 | 1 | id | BTREE |
| student_class | PRIMARY | 0 | 1 | id | BTREE |
| student_class_enrollment | enrollment_id | 0 | 1 | enrollment_id | BTREE |
| student_class_enrollment | PRIMARY | 0 | 1 | id | BTREE |
| student_details | PRIMARY | 0 | 1 | id | BTREE |
| student_details_log | PRIMARY | 0 | 1 | id | BTREE |
| student_documents | PRIMARY | 0 | 1 | id | BTREE |
| student_fee_monthly | PRIMARY | 0 | 1 | id | BTREE |
| student_fee_monthly | unique_month | 0 | 1 | student_id | BTREE |
| student_fee_monthly | unique_month | 0 | 2 | month | BTREE |
| student_fee_monthly | unique_month | 0 | 3 | year | BTREE |
| student_fee_wallet | PRIMARY | 0 | 1 | id | BTREE |
| student_fee_wallet | student_id | 0 | 1 | student_id | BTREE |
| student_fee_wallet | unique_student | 0 | 1 | student_id | BTREE |
| student_fee_wallet | unique_student | 0 | 2 | school_id | BTREE |
| student_marks | PRIMARY | 0 | 1 | id | BTREE |
| student_parent_details | PRIMARY | 0 | 1 | id | BTREE |
| student_registration | PRIMARY | 0 | 1 | id | BTREE |
| subject_master | PRIMARY | 0 | 1 | id | BTREE |
| super_admin | admin_id | 0 | 1 | admin_id | BTREE |
| super_admin | email | 0 | 1 | email | BTREE |
| super_admin | PRIMARY | 0 | 1 | id | BTREE |
| teacher_class_assign | PRIMARY | 0 | 1 | id | BTREE |
| timetable_settings | PRIMARY | 0 | 1 | id | BTREE |
| timetable_settings | setting_key | 0 | 1 | setting_key | BTREE |
| transport_fee_master | PRIMARY | 0 | 1 | id | BTREE |
| visitors | PRIMARY | 0 | 1 | id | BTREE |
| visitors_log | PRIMARY | 0 | 1 | id | BTREE |
| visitor_purpose_master | PRIMARY | 0 | 1 | id | BTREE |
| _transport_fee | PRIMARY | 0 | 1 | id | BTREE |

## Owner approval required

1. Confirm which role records and IDs from the local snapshot are valid for the target deployment/schools.
2. Map each API route to its actual module/permission key (including routes with multiple business actions).
3. Approve View/Create/Edit/Delete grants per role; approve Export separately or confirm the application has no export capability.
4. Decide how the duplicated menu IDs, 26 unmatched menu permission rows, and current category-key inconsistencies should be interpreted before using these tables as authoritative policy.
5. Confirm the authoritative permission endpoints/API contract before backend RBAC is implemented.
