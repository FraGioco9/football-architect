/** Exact private Club Roles route identities, shared by Worker and DEV bridge.
 * Authorization, CSRF, command idempotency and authority remain Worker-owned. */
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const invitationUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function coachNonEconomicRoute(path){
 if(path==='/api/account/club-roles/activity')return {kind:'activity',contractId:null,method:'POST'};
 const match=/^\/api\/account\/club-roles\/contracts\/([^/]+)\/disable-renewal$/.exec(path);
 if(match&&uuid.test(match[1]))return {kind:'disable-renewal',contractId:match[1],method:'POST'};
 return null;
}
export function coachInvitationRoute(path){
 if(path==='/api/account/club-roles/invitations')return {method:'POST',action:'invite',id:null};
 const m=/^\/api\/account\/club-roles\/invitations\/([^/]+)(?:\/(accept|decline|cancel))?$/.exec(path);
 if(!m||!invitationUuid.test(m[1]))return null;
 return m[2]?{method:'POST',action:m[2],id:m[1]}:{method:'GET',action:'detail',id:m[1]};
}
export function coachFinancialExitRoute(path){
 const m=/^\/api\/account\/club-roles\/contracts\/([^/]+)\/(resign|dismiss)$/.exec(path);
 return m&&uuid.test(m[1])?{method:'POST',contractId:m[1],action:m[2]}:null;
}
export function accountClubRoleMethod(path){
 return path==='/api/account/club-roles'?'GET':
  coachNonEconomicRoute(path)?.method??coachInvitationRoute(path)?.method??coachFinancialExitRoute(path)?.method??null;
}
