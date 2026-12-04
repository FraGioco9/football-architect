export function coachNonEconomicRoute(path:string):{kind:'activity';contractId:null;method:'POST'}|{kind:'disable-renewal';contractId:string;method:'POST'}|null;
export function coachInvitationRoute(path:string):{method:'POST';action:'invite';id:null}|{method:'POST';action:'accept'|'decline'|'cancel';id:string}|{method:'GET';action:'detail';id:string}|null;
export function coachFinancialExitRoute(path:string):{method:'POST';contractId:string;action:'resign'|'dismiss'}|null;
export function accountClubRoleMethod(path:string):'GET'|'POST'|null;
