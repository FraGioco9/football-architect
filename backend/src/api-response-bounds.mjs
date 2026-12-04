/** Existing DEV transport caps; separate from Worker authorization and HTTP route matching. */
export const protectedResponseLimit=(path,publicRead=false)=>publicRead?524288:
 (path==='/api/admin/players'||path==='/api/admin/players/preview'||path==='/api/admin/players/draft')?2097152:
 path==='/api/admin/club-licenses'?262144:65536;
