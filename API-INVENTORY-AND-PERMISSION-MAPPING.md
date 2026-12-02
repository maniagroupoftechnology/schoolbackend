# ERP API Inventory and Permission-Mapping Review

**Generated:** 2026-10-31  
**Active backend entry:** [index.js](./index.js) (package.json main is index.js)  
**No application or database code was changed to produce this inventory.** This report is static source analysis, not a penetration test or proof of authorization.

## Project structure inspected

- Root contains backend, erp2.0, erp2.0 - Copy, and classteacherattandance project areas, plus root app and uploads trees.
- Active backend dependencies and entry point are in [package.json](./package.json) and [index.js](./index.js). Other backend-like files include [backup.text](./backup.text) and server-secure-full (1).js; these are not selected by the active package main.
- Primary ERP frontend has a package manifest and src at erp2.0/maniagoterp; its authentication state is in [AuthContext.jsx](../erp2.0/maniagoterp/src/contexts/AuthContext.jsx), and current UI permission calls are in [UsePermission.jsx](../erp2.0/maniagoterp/src/hooks/UsePermission.jsx) and [PermissionManager.jsx](../erp2.0/maniagoterp/src/components/admin/PermissionManager.jsx). A second nested erp2.0/maniagoterp/maniagoterp tree has its own package manifest and src; it was counted as a separate duplicate frontend tree and was not assumed to be the active build.
- A separate classteacherattandance/StudentAttendance application is present. This inventory does not merge its APIs into the active backend inventory.
- Recursive file scan excluding node_modules, dist, and .git found: backend 28 files; erp2.0/maniagoterp tree 492 files (including its nested duplicate); erp2.0 - Copy 194 files; standalone attendance app 26 files. These counts include public/static files, not only JavaScript.

## Inventory summary

- Literal Express app.method(stringPath, ...) declarations found in active entry: **488**.
- By method: **POST 103**, **GET 227**, **PUT 77**, **DELETE 81**.
- Routes with direct db.query calls detected in their handler source: **483**.
- Of those, handlers with no textual school_id reference: **223** (review candidates, not confirmed vulnerabilities).
- Handlers mentioning school_id: **260**; this does not establish that each query is scoped or that inserted/updated/deleted rows are tenant-bound.
- Routes are subject to the current /erp middleware when mounted below that middleware, but authentication does **not** substitute for route-level RBAC or row-level SQL isolation.

## Existing permission model evidence and API mapping

Observed backend structure: role_master is read/written with school_id, role_id, role, and status; staff records contain role_id and access_permission. Login code parses access_permission as JSON when possible. The repository does not include an authoritative SQL schema or migration for the permission fields. A read-only local database/schema discovery subsequently confirmed the live permission tables and their formats; see [PERMISSION-SCHEMA-DISCOVERY.md](./PERMISSION-SCHEMA-DISCOVERY.md) for the observed role IDs, complete schema appendix, endpoint gap review, and all-route owner-approval template. The connected local snapshot is not asserted to represent production.

The frontend expects these existing URLs/shapes:

| Frontend caller | Expected API | Action data observed |
|---|---|---|
| [UsePermission.jsx](../erp2.0/maniagoterp/src/hooks/UsePermission.jsx) | GET /erp/role-permissions/:role_id | category keys with can_view, can_create, can_edit, can_delete |
| [UsePermission.jsx](../erp2.0/maniagoterp/src/hooks/UsePermission.jsx) | GET /erp/menu-items | menu items by category/status |
| [PermissionManager.jsx](../erp2.0/maniagoterp/src/components/admin/PermissionManager.jsx) | GET /erp/role-permissions-hierarchical/:role_id | category/menu/sub-menu permission tree |
| [PermissionManager.jsx](../erp2.0/maniagoterp/src/components/admin/PermissionManager.jsx) | POST /erp/role-permissions/bulk-update | role_id, category permissions |
| [PermissionManager.jsx](../erp2.0/maniagoterp/src/components/admin/PermissionManager.jsx) | POST /erp/menu-permissions/bulk-update | role_id, menu permission map |

Search of the active backend found **no route declarations** for these permission APIs. Therefore no backend permission key-to-route mapping can currently be confirmed. The frontend's UI check is not server authorization. No role capabilities are inferred from role names; route/action policy remains intentionally **unmapped pending the owner's authoritative permission/schema mapping**.

## School isolation review methodology and findings

The inventory checks each route handler source for literal db.query and school_id references. A handler with a query and no school_id token is flagged for review; a handler with the token may still have unscoped SQL, a cross-tenant join, an unscoped mutation, or a request-controlled tenant. Indirect helper functions and dynamic SQL are not reliably attributed by this first-pass static scan. A route-by-route SQL review is necessary before labeling any row secure or vulnerable.

**Priority candidates:** begin with GET/PUT/DELETE handlers that select/update/delete by row ID, sensitive query surfaces (staff, login accounts, student documents, fees/payments/attendance), bulk import/export/report endpoints, and administrative/promotion/migration routes. Review every INSERT to ensure tenant comes from req.auth.school_id, and every UPDATE/DELETE to ensure the target row predicate includes that tenant. Review joins on business IDs to ensure the joined table's tenant is matched too.

### Confirmed high-risk SQL isolation findings from focused route reads

These are source-confirmed problems, not merely the textual scanner signal:

| Severity | API | Evidence | Finding |
|---|---|---|---|
| HIGH | `GET /erp/transport-route-migrate` | [index.js](./index.js#L901), [index.js](./index.js#L947) | A regular authenticated school account can invoke a state-changing GET that may run `ALTER TABLE` and then rewrites every row whose `school_id` is `NULL`, blank, or `'1'` to the caller-supplied school ID. The global update is not limited to that tenant and can reassign other schools' records. |
| HIGH | `GET /erp/gallery`, `GET /erp/gallery/:gallery_id`, `PUT /erp/gallery/:gallery_id`, `DELETE /erp/gallery/:gallery_id` | [index.js](./index.js#L988), [index.js](./index.js#L1004), [index.js](./index.js#L1070), [index.js](./index.js#L1107) | List/detail and mutation queries do not filter by authenticated `school_id`. A school user can read another tenant's gallery records or change/delete them by gallery ID. |
| HIGH | `POST /erp/gallery` | [index.js](./index.js#L1026) | Inserts a tenant value hard-coded as `'1'` rather than the authenticated school ID, misassigning the record. |
| HIGH | `DELETE /erp/student-documents/:doc_id` | [index.js](./index.js#L4486), [index.js](./index.js#L4490), [index.js](./index.js#L4504) | Selects a document by ID alone, unlinks its stored file path, and deletes the row by ID alone; there is no school ownership check. This permits cross-school document deletion and file removal by guessing/obtaining another document ID. |

These high-risk endpoints were not called during the review. No database rows or schema were changed.

The table below is the complete extracted inventory of literal active-entry route declarations. Tenant signal is only a textual indicator; Backend API permission mapping remains unmapped for every route.

| Method | Path | Source line | Handler db.query calls | Tenant signal | Permission mapping |
|---|---|---:|---:|---|---|
| POST | <code>/erp/logout</code> | [498](./index.js#L498) | 0 | No direct db.query detected | Not defined |
| GET | <code>/erp/transport-route-migrate</code> | [901](./index.js#L901) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/gallery</code> | [988](./index.js#L988) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/gallery/:gallery_id</code> | [1004](./index.js#L1004) | 2 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/gallery</code> | [1026](./index.js#L1026) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/gallery/:gallery_id</code> | [1070](./index.js#L1070) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/gallery/:gallery_id</code> | [1107](./index.js#L1107) | 2 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/gallery/stats</code> | [1129](./index.js#L1129) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/gallery/featured</code> | [1146](./index.js#L1146) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/gallery/recent</code> | [1159](./index.js#L1159) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/generate-ids</code> | [1180](./index.js#L1180) | 0 | No direct db.query detected | Not defined |
| GET | <code>/erp/districts/by-state/:stateId</code> | [1271](./index.js#L1271) | 1 | NO school_id mention; tenant-scope review candidate **DUPLICATE ROUTE DECLARATION** | Not defined |
| GET | <code>/erp/staff</code> | [1285](./index.js#L1285) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/staff/:id</code> | [1386](./index.js#L1386) | 8 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/staff</code> | [1695](./index.js#L1695) | 5 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/staff/:id</code> | [2010](./index.js#L2010) | 15 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/staff/:id</code> | [2549](./index.js#L2549) | 4 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/degrees</code> | [2683](./index.js#L2683) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/degrees/:id</code> | [2705](./index.js#L2705) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/degrees</code> | [2739](./index.js#L2739) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/degrees/:id</code> | [2827](./index.js#L2827) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/degrees/:id</code> | [2895](./index.js#L2895) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/degrees-summary</code> | [2951](./index.js#L2951) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/students</code> | [2993](./index.js#L2993) | 7 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/students</code> | [3208](./index.js#L3208) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/students-with-documents</code> | [3317](./index.js#L3317) | 5 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/document-types</code> | [3640](./index.js#L3640) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/document-types/:id</code> | [3658](./index.js#L3658) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/document-types</code> | [3677](./index.js#L3677) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/document-types/:id</code> | [3730](./index.js#L3730) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/document-types/:id</code> | [3771](./index.js#L3771) | 2 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/student-complete-details/:student_id</code> | [3815](./index.js#L3815) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/students/:student_id</code> | [3956](./index.js#L3956) | 8 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/districts-by-state/:state_id</code> | [4367](./index.js#L4367) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/students/:student_id</code> | [4393](./index.js#L4393) | 5 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/student-documents/:doc_id</code> | [4486](./index.js#L4486) | 2 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/promotion/students</code> | [4523](./index.js#L4523) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/promotion/promote</code> | [4682](./index.js#L4682) | 3 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/get-next-roll-number</code> | [4799](./index.js#L4799) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/check-roll-number-exists</code> | [4830](./index.js#L4830) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/validate-promotion-roll-numbers</code> | [4850](./index.js#L4850) | 0 | No direct db.query detected | Not defined |
| GET | <code>/erp/promotion-history-data</code> | [4884](./index.js#L4884) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/genders</code> | [4935](./index.js#L4935) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/genders</code> | [4943](./index.js#L4943) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/genders/:id</code> | [4958](./index.js#L4958) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/genders/:id</code> | [4969](./index.js#L4969) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/blood-groups</code> | [4979](./index.js#L4979) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/blood-groups</code> | [4987](./index.js#L4987) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/blood-groups/:id</code> | [5002](./index.js#L5002) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/blood-groups/:id</code> | [5013](./index.js#L5013) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/class-master</code> | [5023](./index.js#L5023) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/class-master</code> | [5031](./index.js#L5031) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/class-master/:id</code> | [5046](./index.js#L5046) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/class-master/:id</code> | [5057](./index.js#L5057) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/sections</code> | [5067](./index.js#L5067) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/sections</code> | [5075](./index.js#L5075) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/sections/:id</code> | [5090](./index.js#L5090) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/sections/:id</code> | [5101](./index.js#L5101) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/session</code> | [5111](./index.js#L5111) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/session</code> | [5119](./index.js#L5119) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| PUT | <code>/erp/session/:id</code> | [5134](./index.js#L5134) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/session/:id</code> | [5145](./index.js#L5145) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/fee-plans</code> | [5154](./index.js#L5154) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/fee-plans</code> | [5167](./index.js#L5167) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/fee-plans/:id</code> | [5182](./index.js#L5182) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/fee-plans/:id</code> | [5193](./index.js#L5193) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/religions</code> | [5203](./index.js#L5203) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/religions</code> | [5211](./index.js#L5211) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/religions/:id</code> | [5226](./index.js#L5226) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/religions/:id</code> | [5237](./index.js#L5237) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/master_categories</code> | [5247](./index.js#L5247) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/master_categories</code> | [5255](./index.js#L5255) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| PUT | <code>/erp/master_categories/:id</code> | [5270](./index.js#L5270) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/master_categories/:id</code> | [5281](./index.js#L5281) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/courses</code> | [5291](./index.js#L5291) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/courses</code> | [5299](./index.js#L5299) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/courses/:id</code> | [5314](./index.js#L5314) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/courses/:id</code> | [5325](./index.js#L5325) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/grades</code> | [5335](./index.js#L5335) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/grades</code> | [5343](./index.js#L5343) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| PUT | <code>/erp/grades/:id</code> | [5358](./index.js#L5358) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/grades/:id</code> | [5369](./index.js#L5369) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/passing-years</code> | [5379](./index.js#L5379) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/passing-years</code> | [5387](./index.js#L5387) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| PUT | <code>/erp/passing-years/:id</code> | [5402](./index.js#L5402) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/passing-years/:id</code> | [5413](./index.js#L5413) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/hostels</code> | [5426](./index.js#L5426) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/hostels</code> | [5448](./index.js#L5448) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/hostels/:id</code> | [5463](./index.js#L5463) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/student-hostel-fee/:student_id</code> | [5478](./index.js#L5478) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/hostels/:id</code> | [5522](./index.js#L5522) | 3 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/transport-route</code> | [5605](./index.js#L5605) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/transport-route/:id</code> | [5649](./index.js#L5649) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/transport-route</code> | [5692](./index.js#L5692) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/transport-route/:id</code> | [5785](./index.js#L5785) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/transport-route/:id</code> | [5896](./index.js#L5896) | 3 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/transport-route-summary</code> | [5973](./index.js#L5973) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/transport-route-check-duplicate</code> | [6021](./index.js#L6021) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/transport-route/bulk-delete</code> | [6087](./index.js#L6087) | 3 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/transport-types</code> | [6178](./index.js#L6178) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/transport-types</code> | [6186](./index.js#L6186) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| PUT | <code>/erp/transport-types/:id</code> | [6201](./index.js#L6201) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/transport-types/:id</code> | [6212](./index.js#L6212) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/fee-structure/class/:class_id</code> | [6228](./index.js#L6228) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/fee-structure/:id</code> | [6275](./index.js#L6275) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/fee-structure/:id</code> | [6325](./index.js#L6325) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/previous-class</code> | [6348](./index.js#L6348) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/previous-class/:id</code> | [6365](./index.js#L6365) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/previous-class</code> | [6383](./index.js#L6383) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| PUT | <code>/erp/previous-class/:id</code> | [6432](./index.js#L6432) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/previous-class/:id</code> | [6472](./index.js#L6472) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/previous-years</code> | [6528](./index.js#L6528) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/previous-years/:id</code> | [6547](./index.js#L6547) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/previous-years</code> | [6567](./index.js#L6567) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| PUT | <code>/erp/previous-years/:id</code> | [6626](./index.js#L6626) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/previous-years/:id</code> | [6684](./index.js#L6684) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/school-types</code> | [6720](./index.js#L6720) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/school-types</code> | [6738](./index.js#L6738) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/school-types/:id</code> | [6790](./index.js#L6790) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/school-types/:id</code> | [6833](./index.js#L6833) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/boards</code> | [6860](./index.js#L6860) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/boards</code> | [6878](./index.js#L6878) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/boards/:id</code> | [6919](./index.js#L6919) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/boards/:id</code> | [6962](./index.js#L6962) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/mediums</code> | [6988](./index.js#L6988) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/mediums</code> | [7006](./index.js#L7006) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/mediums/:id</code> | [7058](./index.js#L7058) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/mediums/:id</code> | [7101](./index.js#L7101) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/states</code> | [7128](./index.js#L7128) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/states/:id</code> | [7146](./index.js#L7146) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/states</code> | [7165](./index.js#L7165) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/states/:id</code> | [7206](./index.js#L7206) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/states/:id</code> | [7249](./index.js#L7249) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/districts</code> | [7276](./index.js#L7276) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/districts</code> | [7294](./index.js#L7294) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/districts/:id</code> | [7336](./index.js#L7336) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/districts/:id</code> | [7381](./index.js#L7381) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/school-profile</code> | [7409](./index.js#L7409) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/school-profile</code> | [7462](./index.js#L7462) | 4 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/roles</code> | [7675](./index.js#L7675) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/roles</code> | [7693](./index.js#L7693) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/roles/:id</code> | [7744](./index.js#L7744) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/roles/:id</code> | [7787](./index.js#L7787) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/login</code> | [7834](./index.js#L7834) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/login</code> | [7853](./index.js#L7853) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/login/:id</code> | [7907](./index.js#L7907) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/login/:id</code> | [7966](./index.js#L7966) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/staff-departments</code> | [7996](./index.js#L7996) | 1 | NO school_id mention; tenant-scope review candidate **DUPLICATE ROUTE DECLARATION** | Not defined |
| GET | <code>/erp/staff-departments/:id</code> | [8014](./index.js#L8014) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/staff-departments</code> | [8033](./index.js#L8033) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/staff-departments/:id</code> | [8111](./index.js#L8111) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/staff-departments/:id</code> | [8152](./index.js#L8152) | 2 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/staff-designations</code> | [8199](./index.js#L8199) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/staff-designations/:id</code> | [8217](./index.js#L8217) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/staff-designations</code> | [8236](./index.js#L8236) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/staff-designations/:id</code> | [8313](./index.js#L8313) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/staff-designations/:id</code> | [8354](./index.js#L8354) | 2 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/staff-document-types</code> | [8400](./index.js#L8400) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/staff-document-types/:id</code> | [8418](./index.js#L8418) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/staff-document-types</code> | [8437](./index.js#L8437) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/staff-document-types/:id</code> | [8515](./index.js#L8515) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/staff-document-types/:id</code> | [8558](./index.js#L8558) | 2 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/districts/by-state/:stateId</code> | [8605](./index.js#L8605) | 1 | NO school_id mention; tenant-scope review candidate **DUPLICATE ROUTE DECLARATION** | Not defined |
| POST | <code>/erp/login/authenticate</code> | [8623](./index.js#L8623) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/generate-staff-ids</code> | [8753](./index.js#L8753) | 0 | No direct db.query detected | Not defined |
| DELETE | <code>/erp/staff-document/:id</code> | [8796](./index.js#L8796) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/staff-attendance</code> | [8885](./index.js#L8885) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/staff-attendance/save</code> | [8922](./index.js#L8922) | 3 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/staff-attendance-report</code> | [9055](./index.js#L9055) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/staff-attendance-summary</code> | [9114](./index.js#L9114) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/staff-holidays</code> | [9308](./index.js#L9308) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/staff-holiday</code> | [9374](./index.js#L9374) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/staff-holiday/save</code> | [9425](./index.js#L9425) | 5 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/staff-holiday/:id</code> | [9619](./index.js#L9619) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/staff-salaries</code> | [9688](./index.js#L9688) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/staff-salary</code> | [9720](./index.js#L9720) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/staff-salary/save</code> | [9745](./index.js#L9745) | 3 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/staff-salary/:id</code> | [9886](./index.js#L9886) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/staff-payments</code> | [9941](./index.js#L9941) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/staff-payments</code> | [9974](./index.js#L9974) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/staff-payments/:id</code> | [10026](./index.js#L10026) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/staff-payments/:id</code> | [10099](./index.js#L10099) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/save-bulk-months-payment</code> | [10147](./index.js#L10147) | 9 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/student-advance-check/:student_id</code> | [10525](./index.js#L10525) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/staff-salary-payment-report</code> | [10580](./index.js#L10580) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/subjects</code> | [10768](./index.js#L10768) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/subjects/:id</code> | [10792](./index.js#L10792) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/subjects/by-department/:department_id</code> | [10826](./index.js#L10826) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/subjects</code> | [10847](./index.js#L10847) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/subjects/:id</code> | [10919](./index.js#L10919) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/subjects/:id</code> | [10987](./index.js#L10987) | 3 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/subjects-summary</code> | [11061](./index.js#L11061) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/teacher-class-assignments</code> | [11119](./index.js#L11119) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/teacher-class-assign/save</code> | [11186](./index.js#L11186) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/teacher-class-assign/:id</code> | [11354](./index.js#L11354) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/class-rooms</code> | [11432](./index.js#L11432) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/class-rooms/:id</code> | [11483](./index.js#L11483) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/class-rooms</code> | [11539](./index.js#L11539) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/class-rooms/:id</code> | [11626](./index.js#L11626) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/class-rooms/:id</code> | [11723](./index.js#L11723) | 3 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/class-rooms-summary</code> | [11793](./index.js#L11793) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/periods</code> | [11844](./index.js#L11844) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/periods</code> | [11862](./index.js#L11862) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/periods/:id</code> | [11914](./index.js#L11914) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/periods/:id</code> | [11957](./index.js#L11957) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/class-timetable</code> | [12010](./index.js#L12010) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/class-timetable/:id</code> | [12031](./index.js#L12031) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/class-timetable/save</code> | [12053](./index.js#L12053) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/class-timetable/:id</code> | [12200](./index.js#L12200) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/class-timetable/by-class/:class_id</code> | [12230](./index.js#L12230) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/class-timetable/by-teacher/:employee_id</code> | [12257](./index.js#L12257) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/class-timetable/by-day/:day_name</code> | [12284](./index.js#L12284) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/students-for-attendance</code> | [12319](./index.js#L12319) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/student-attendance-by-date</code> | [12351](./index.js#L12351) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/student-attendance/save</code> | [12387](./index.js#L12387) | 3 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/teacher-attendance-classes</code> | [12487](./index.js#L12487) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/attendance-summary</code> | [12574](./index.js#L12574) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/teacher-assigned-classes</code> | [12613](./index.js#L12613) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/attendance-students</code> | [12647](./index.js#L12647) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/attendance-by-date</code> | [12684](./index.js#L12684) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/save-attendance</code> | [12709](./index.js#L12709) | 3 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/all-classes</code> | [12800](./index.js#L12800) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/attendance-by-date-session</code> | [12827](./index.js#L12827) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/save-attendance-session</code> | [12868](./index.js#L12868) | 3 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/admin-attendance-students</code> | [12991](./index.js#L12991) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/attendance-report-day</code> | [13051](./index.js#L13051) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/attendance-report-month</code> | [13128](./index.js#L13128) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/attendance-report-year</code> | [13187](./index.js#L13187) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/attendance-years</code> | [13259](./index.js#L13259) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/attendance-months</code> | [13272](./index.js#L13272) | 0 | No direct db.query detected | Not defined |
| GET | <code>/erp/fee-structures</code> | [13302](./index.js#L13302) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/fee-structures/by-class/:class_id</code> | [13353](./index.js#L13353) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/fee-structures/:id</code> | [13395](./index.js#L13395) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/fee-structures</code> | [13436](./index.js#L13436) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/fee-structures/:id</code> | [13529](./index.js#L13529) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/fee-structures/:id</code> | [13599](./index.js#L13599) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/fee-structures-summary</code> | [13642](./index.js#L13642) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/payment-methods</code> | [13678](./index.js#L13678) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/student-payments/:student_id</code> | [13687](./index.js#L13687) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/student-due/:student_id</code> | [13697](./index.js#L13697) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/collect-fee</code> | [13707](./index.js#L13707) | 4 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/add-on-fees</code> | [13789](./index.js#L13789) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/add-on-fees/by-class/:class_id</code> | [13819](./index.js#L13819) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/add-on-fees/:id</code> | [13851](./index.js#L13851) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/add-on-fees</code> | [13879](./index.js#L13879) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/add-on-fees/:id</code> | [13962](./index.js#L13962) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/add-on-fees/:id</code> | [14029](./index.js#L14029) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/add-on-fees/by-month/:month</code> | [14059](./index.js#L14059) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/student-payment-by-month</code> | [14094](./index.js#L14094) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/save-monthly-payment</code> | [14114](./index.js#L14114) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/students-with-fee</code> | [14211](./index.js#L14211) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/class-fee-structure</code> | [14295](./index.js#L14295) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/student-all-months-fee/:student_id</code> | [14322](./index.js#L14322) | 4 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/student-full-payment-history/:student_id</code> | [14460](./index.js#L14460) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/student-payment-summary/:student_id</code> | [14480](./index.js#L14480) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/student-fee-summary/:student_id</code> | [14507](./index.js#L14507) | 4 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/receipt/:receipt_number</code> | [14593](./index.js#L14593) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/regular-fees</code> | [14649](./index.js#L14649) | 2 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/add-on-fees-by-month</code> | [14676](./index.js#L14676) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/save-bulk-payment</code> | [14721](./index.js#L14721) | 6 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/student-fee-breakdown/:student_id</code> | [14974](./index.js#L14974) | 6 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/save-bulk-payment-v3</code> | [15377](./index.js#L15377) | 8 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/fee-due-report</code> | [15619](./index.js#L15619) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/student-payment-history/:student_id</code> | [15802](./index.js#L15802) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/student-payment-history-month/:student_id</code> | [15927](./index.js#L15927) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/promotion-history</code> | [16006](./index.js#L16006) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/student-details-log</code> | [16043](./index.js#L16043) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/exams</code> | [16080](./index.js#L16080) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/exams/:id</code> | [16133](./index.js#L16133) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/exams</code> | [16166](./index.js#L16166) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/exams/:id</code> | [16249](./index.js#L16249) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/exams/:id</code> | [16337](./index.js#L16337) | 3 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/exam-subjects</code> | [16396](./index.js#L16396) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/exam-subjects</code> | [16462](./index.js#L16462) | 3 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/exam-subjects/:id</code> | [16559](./index.js#L16559) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/exam-schedule</code> | [16607](./index.js#L16607) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/exam-schedule</code> | [16710](./index.js#L16710) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/exam-schedule/:id</code> | [16808](./index.js#L16808) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/exam-schedule/:id</code> | [16874](./index.js#L16874) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/authors</code> | [16976](./index.js#L16976) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/authors</code> | [16998](./index.js#L16998) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/authors/:id</code> | [17050](./index.js#L17050) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/authors/:id</code> | [17093](./index.js#L17093) | 2 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/publishers</code> | [17139](./index.js#L17139) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/publishers</code> | [17161](./index.js#L17161) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/publishers/:id</code> | [17213](./index.js#L17213) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/publishers/:id</code> | [17256](./index.js#L17256) | 2 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/editions</code> | [17303](./index.js#L17303) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/editions</code> | [17325](./index.js#L17325) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/editions/:id</code> | [17377](./index.js#L17377) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/editions/:id</code> | [17420](./index.js#L17420) | 2 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/locations</code> | [17467](./index.js#L17467) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/locations</code> | [17489](./index.js#L17489) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/locations/:id</code> | [17541](./index.js#L17541) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/locations/:id</code> | [17584](./index.js#L17584) | 2 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/class-racks</code> | [17631](./index.js#L17631) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/class-racks</code> | [17653](./index.js#L17653) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/class-racks/:id</code> | [17705](./index.js#L17705) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/class-racks/:id</code> | [17748](./index.js#L17748) | 2 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/fines</code> | [17796](./index.js#L17796) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/fines</code> | [17818](./index.js#L17818) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/fines/:id</code> | [17870](./index.js#L17870) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/fines/:id</code> | [17913](./index.js#L17913) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/library-categories</code> | [17940](./index.js#L17940) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/library-categories/:id</code> | [17962](./index.js#L17962) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/library-categories</code> | [17982](./index.js#L17982) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/library-categories/:id</code> | [18057](./index.js#L18057) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/library-categories/:id</code> | [18100](./index.js#L18100) | 2 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/library-issued-books</code> | [18212](./index.js#L18212) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/library-issue-book</code> | [18309](./index.js#L18309) | 3 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/library-return-book</code> | [18403](./index.js#L18403) | 4 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/library-fine-payments</code> | [18540](./index.js#L18540) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/library-books</code> | [18642](./index.js#L18642) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/library-books</code> | [18708](./index.js#L18708) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/library-books/:id</code> | [18788](./index.js#L18788) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/library-books/:id</code> | [18858](./index.js#L18858) | 3 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/library-card-requests</code> | [18941](./index.js#L18941) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/library-card-requests</code> | [19025](./index.js#L19025) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/library-card-requests/:id/status</code> | [19093](./index.js#L19093) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/library-pay-fine</code> | [19151](./index.js#L19151) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/library-fine-payments/:id</code> | [19239](./index.js#L19239) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/library-fine-payments/:id</code> | [19297](./index.js#L19297) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/library-issued-books/:id</code> | [19339](./index.js#L19339) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/library-issued-books/:id</code> | [19400](./index.js#L19400) | 3 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/library-fine-payments/manual</code> | [19465](./index.js#L19465) | 4 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/expense-heads</code> | [19594](./index.js#L19594) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/expense-heads/:id</code> | [19622](./index.js#L19622) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/expense-heads/:id</code> | [19708](./index.js#L19708) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/expense-heads</code> | [19753](./index.js#L19753) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/expenses/:id</code> | [19828](./index.js#L19828) | 2 | Handler mentions school_id; verify SQL predicate **DUPLICATE ROUTE DECLARATION** | Not defined |
| DELETE | <code>/erp/expense-heads/:id</code> | [19885](./index.js#L19885) | 2 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/expenses</code> | [19930](./index.js#L19930) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/expenses</code> | [19963](./index.js#L19963) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/expenses/:id</code> | [20035](./index.js#L20035) | 2 | Handler mentions school_id; verify SQL predicate **DUPLICATE ROUTE DECLARATION** | Not defined |
| DELETE | <code>/erp/expenses/:id</code> | [20094](./index.js#L20094) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/financial-summary</code> | [20139](./index.js#L20139) | 3 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/financial-summary-monthly</code> | [20242](./index.js#L20242) | 3 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/attendance-summary-all</code> | [20353](./index.js#L20353) | 5 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/fee-payments</code> | [20489](./index.js#L20489) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/event-types</code> | [20504](./index.js#L20504) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/event-types/:id</code> | [20527](./index.js#L20527) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/event-types</code> | [20553](./index.js#L20553) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/event-types/:id</code> | [20615](./index.js#L20615) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/event-types/:id</code> | [20672](./index.js#L20672) | 2 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/events</code> | [20782](./index.js#L20782) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/events</code> | [20851](./index.js#L20851) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/events/:event_id</code> | [20952](./index.js#L20952) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/events/:event_id</code> | [21065](./index.js#L21065) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/events/:event_id/registrations/all</code> | [21135](./index.js#L21135) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/events/agenda</code> | [21177](./index.js#L21177) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/events/agenda/:agenda_id</code> | [21194](./index.js#L21194) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/events/:event_id/registrations</code> | [21205](./index.js#L21205) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/events/register</code> | [21291](./index.js#L21291) | 5 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/events/registrations/:event_registration_id</code> | [21548](./index.js#L21548) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/events/registrations/:event_registration_id</code> | [21604](./index.js#L21604) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/events/stats</code> | [21648](./index.js#L21648) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/events/:event_id/fee-details</code> | [21691](./index.js#L21691) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/events/:event_id/payments</code> | [21708](./index.js#L21708) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/event-payments/receipt/:receipt_number</code> | [21770](./index.js#L21770) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/events/collect-fee</code> | [21850](./index.js#L21850) | 4 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/student-event-payments/:student_id</code> | [21978](./index.js#L21978) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/events/:event_id/payment-summary</code> | [21988](./index.js#L21988) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/events/:event_id</code> | [22004](./index.js#L22004) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/visitor-purposes</code> | [22068](./index.js#L22068) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/visitor-purposes/:id</code> | [22092](./index.js#L22092) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/visitor-purposes</code> | [22134](./index.js#L22134) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/visitor-purposes/:id</code> | [22186](./index.js#L22186) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/visitor-purposes/:id</code> | [22229](./index.js#L22229) | 2 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/staff-members</code> | [22293](./index.js#L22293) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/designations</code> | [22323](./index.js#L22323) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/staff-departments</code> | [22338](./index.js#L22338) | 1 | NO school_id mention; tenant-scope review candidate **DUPLICATE ROUTE DECLARATION** | Not defined |
| GET | <code>/erp/visitors</code> | [22353](./index.js#L22353) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/visitors/checkin</code> | [22395](./index.js#L22395) | 1 | Handler mentions school_id; verify SQL predicate **DUPLICATE ROUTE DECLARATION** | Not defined |
| PUT | <code>/erp/visitors/checkout/:visitor_id</code> | [22477](./index.js#L22477) | 2 | Handler mentions school_id; verify SQL predicate **DUPLICATE ROUTE DECLARATION** | Not defined |
| PUT | <code>/erp/visitors/:visitor_id</code> | [22540](./index.js#L22540) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/visitors/:visitor_id</code> | [22602](./index.js#L22602) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/staff-by-department/:department_id</code> | [22648](./index.js#L22648) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/staff-departments</code> | [22697](./index.js#L22697) | 1 | NO school_id mention; tenant-scope review candidate **DUPLICATE ROUTE DECLARATION** | Not defined |
| POST | <code>/erp/visitors/checkin</code> | [22709](./index.js#L22709) | 1 | Handler mentions school_id; verify SQL predicate **DUPLICATE ROUTE DECLARATION** | Not defined |
| PUT | <code>/erp/visitors/checkout/:visitor_id</code> | [22746](./index.js#L22746) | 1 | NO school_id mention; tenant-scope review candidate **DUPLICATE ROUTE DECLARATION** | Not defined |
| GET | <code>/erp/holiday-types</code> | [22780](./index.js#L22780) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/holiday-types/:id</code> | [22809](./index.js#L22809) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/holiday-types</code> | [22851](./index.js#L22851) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/holiday-types/:id</code> | [22905](./index.js#L22905) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/holiday-types/:id</code> | [22952](./index.js#L22952) | 2 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/holidays</code> | [23019](./index.js#L23019) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/holidays/:id</code> | [23055](./index.js#L23055) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/holidays</code> | [23074](./index.js#L23074) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/holidays/:id</code> | [23162](./index.js#L23162) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/holidays/:id</code> | [23251](./index.js#L23251) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/holiday-check</code> | [23308](./index.js#L23308) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/holidays-by-year</code> | [23367](./index.js#L23367) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/holidays-by-type/:type_id</code> | [23397](./index.js#L23397) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/holiday-summary</code> | [23420](./index.js#L23420) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/staff-bank-details/:employee_id</code> | [23475](./index.js#L23475) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/staff-bank-details</code> | [23486](./index.js#L23486) | 3 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/staff-bank-details/:employee_id</code> | [23518](./index.js#L23518) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/notices</code> | [23896](./index.js#L23896) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/notices</code> | [23932](./index.js#L23932) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/notices/:notice_id</code> | [24040](./index.js#L24040) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/notices/:notice_id</code> | [24167](./index.js#L24167) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/notices/stats</code> | [24227](./index.js#L24227) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/live-classes</code> | [24342](./index.js#L24342) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/upcoming-classes</code> | [24438](./index.js#L24438) | 1 | Handler mentions school_id; verify SQL predicate **DUPLICATE ROUTE DECLARATION** | Not defined |
| GET | <code>/erp/class-recordings</code> | [24535](./index.js#L24535) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/quizzes</code> | [24618](./index.js#L24618) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/class-stats</code> | [24711](./index.js#L24711) | 4 | Handler mentions school_id; verify SQL predicate **DUPLICATE ROUTE DECLARATION** | Not defined |
| POST | <code>/erp/live-classes</code> | [24781](./index.js#L24781) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/live-classes/:class_id</code> | [24830](./index.js#L24830) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/live-classes/:class_id</code> | [24876](./index.js#L24876) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/class-recordings</code> | [24907](./index.js#L24907) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/class-recordings/:recording_id</code> | [25007](./index.js#L25007) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/class-recordings/:recording_id</code> | [25110](./index.js#L25110) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/class-recordings/:recording_id</code> | [25171](./index.js#L25171) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/quizzes</code> | [25223](./index.js#L25223) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/quizzes/:quiz_id</code> | [25290](./index.js#L25290) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/quizzes/:quiz_id</code> | [25338](./index.js#L25338) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/class-stats</code> | [25370](./index.js#L25370) | 1 | NO school_id mention; tenant-scope review candidate **DUPLICATE ROUTE DECLARATION** | Not defined |
| GET | <code>/erp/upcoming-classes</code> | [25386](./index.js#L25386) | 1 | NO school_id mention; tenant-scope review candidate **DUPLICATE ROUTE DECLARATION** | Not defined |
| GET | <code>/erp/fee-session-report</code> | [25417](./index.js#L25417) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/staff-monthly-attendance-report</code> | [25506](./index.js#L25506) | 1 | NO school_id mention; tenant-scope review candidate **DUPLICATE ROUTE DECLARATION** | Not defined |
| GET | <code>/erp/staff-monthly-attendance-report</code> | [25591](./index.js#L25591) | 1 | NO school_id mention; tenant-scope review candidate **DUPLICATE ROUTE DECLARATION** | Not defined |
| GET | <code>/erp/school-staff-by-roles</code> | [25676](./index.js#L25676) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/auto-update-school-profile</code> | [25745](./index.js#L25745) | 2 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/qualifications</code> | [25845](./index.js#L25845) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/qualifications/:id</code> | [25865](./index.js#L25865) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/qualifications</code> | [25892](./index.js#L25892) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/qualifications/:id</code> | [25980](./index.js#L25980) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/qualifications/:id</code> | [26044](./index.js#L26044) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/qualifications-summary</code> | [26099](./index.js#L26099) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/occupations</code> | [26132](./index.js#L26132) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/occupations/:id</code> | [26152](./index.js#L26152) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/occupations</code> | [26178](./index.js#L26178) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/occupations/:id</code> | [26264](./index.js#L26264) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/occupations/:id</code> | [26336](./index.js#L26336) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/occupations-summary</code> | [26391](./index.js#L26391) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/guardian-relations</code> | [26423](./index.js#L26423) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/guardian-relations/:id</code> | [26443](./index.js#L26443) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/guardian-relations</code> | [26469](./index.js#L26469) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/guardian-relations/:id</code> | [26555](./index.js#L26555) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/guardian-relations/:id</code> | [26614](./index.js#L26614) | 3 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/guardian-relations-summary</code> | [26698](./index.js#L26698) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/fee-names</code> | [26732](./index.js#L26732) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/fee-names/:id</code> | [26747](./index.js#L26747) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/fee-names</code> | [26799](./index.js#L26799) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/fee-names/:id</code> | [26859](./index.js#L26859) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/fee-names/:id</code> | [26915](./index.js#L26915) | 2 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/fee-names-summary</code> | [26963](./index.js#L26963) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/super-admin/login</code> | [27053](./index.js#L27053) | 2 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/schools/register</code> | [27191](./index.js#L27191) | 4 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/school-documents/:school_id</code> | [27483](./index.js#L27483) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/school-documents/:id</code> | [27507](./index.js#L27507) | 2 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/schools</code> | [27560](./index.js#L27560) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/schools/:school_id</code> | [27622](./index.js#L27622) | 1 | Handler mentions school_id; verify SQL predicate **DUPLICATE ROUTE DECLARATION** | Not defined |
| DELETE | <code>/erp/schools/:school_id</code> | [27704](./index.js#L27704) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/schools/login</code> | [27738](./index.js#L27738) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/schools/:school_id</code> | [27900](./index.js#L27900) | 1 | Handler mentions school_id; verify SQL predicate **DUPLICATE ROUTE DECLARATION** | Not defined |
| PUT | <code>/erp/schools/:school_id</code> | [27992](./index.js#L27992) | 2 | Handler mentions school_id; verify SQL predicate **DUPLICATE ROUTE DECLARATION** | Not defined |
| GET | <code>/erp/schools/check-email</code> | [28192](./index.js#L28192) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/schools/stats</code> | [28224](./index.js#L28224) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| PUT | <code>/erp/schools/:school_id</code> | [28255](./index.js#L28255) | 2 | Handler mentions school_id; verify SQL predicate **DUPLICATE ROUTE DECLARATION** | Not defined |
| GET | <code>/erp/master-school-document-types</code> | [28563](./index.js#L28563) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| GET | <code>/erp/master-school-document-types/:id</code> | [28583](./index.js#L28583) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| POST | <code>/erp/master-school-document-types</code> | [28610](./index.js#L28610) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/master-school-document-types/:id</code> | [28673](./index.js#L28673) | 1 | NO school_id mention; tenant-scope review candidate | Not defined |
| DELETE | <code>/erp/master-school-document-types/:id</code> | [28731](./index.js#L28731) | 2 | NO school_id mention; tenant-scope review candidate | Not defined |
| PUT | <code>/erp/schools/:school_id/permissions</code> | [28784](./index.js#L28784) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/schools/:school_id/permissions</code> | [28882](./index.js#L28882) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/staff/:id/permissions</code> | [28948](./index.js#L28948) | 2 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/student-fee-breakdown-v2/:student_id</code> | [29069](./index.js#L29069) | 5 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/admit-card-students</code> | [29408](./index.js#L29408) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/admit-card-subjects</code> | [29482](./index.js#L29482) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/admit-card-exam-details/:exam_id</code> | [29536](./index.js#L29536) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/admit-card-student/:student_id</code> | [29588](./index.js#L29588) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/admit-card-school-profile</code> | [29649](./index.js#L29649) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/admit-card-data/:student_id</code> | [29707](./index.js#L29707) | 4 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/admit-card/bulk</code> | [29846](./index.js#L29846) | 3 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/exam-students</code> | [29956](./index.js#L29956) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/exam-results</code> | [30045](./index.js#L30045) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/save-result</code> | [30149](./index.js#L30149) | 5 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/student-marksheet</code> | [30302](./index.js#L30302) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/save-bulk-payment-v2</code> | [30402](./index.js#L30402) | 8 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/transport-fees</code> | [30754](./index.js#L30754) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/transport-fees/:id</code> | [30798](./index.js#L30798) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| POST | <code>/erp/transport-fees</code> | [30848](./index.js#L30848) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| PUT | <code>/erp/transport-fees/:id</code> | [30943](./index.js#L30943) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |
| DELETE | <code>/erp/transport-fees/:id</code> | [31039](./index.js#L31039) | 3 | Handler mentions school_id; verify SQL predicate | Not defined |
| GET | <code>/erp/transport-fees-summary</code> | [31121](./index.js#L31121) | 1 | Handler mentions school_id; verify SQL predicate | Not defined |

## Scope and next decision

This inventory intentionally does not implement RBAC or change queries. To produce a safe enforcement patch, provide the authoritative role/permission schema (DDL or migration) and the existing permission-to-module/action/API mapping, including super-admin and school-admin scope. Once supplied, the next pass can compare the mapping to this route inventory and review route SQL in small, testable batches. No destructive changes or database migrations were run.
