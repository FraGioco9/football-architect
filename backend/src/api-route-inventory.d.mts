export const ADMIN_ROUTE_METHODS:Readonly<Record<string,string>>;
export const ACCOUNT_ROUTE_METHODS:Readonly<Record<string,string>>;
export function staticRouteMethod(routes:Readonly<Record<string,string>>,path:string):string|undefined;
export const API_ROUTE_INVENTORY:ReadonlyArray<Readonly<{path:string;example:string;method:string;access:'public'|'account'|'admin';query:string}>>;
export const DEV_ROUTE_EXCEPTIONS:ReadonlyArray<Readonly<{path:string;method:string;policy:string}>>;

export function requiresGenericAdminQueryGuard(path:string):boolean;
export function isPublicAccountCommand(path:string):boolean;

export function trainingRoute(path:string):RegExpExecArray|null;
export function isTrainingTransportPath(path:string):boolean;
