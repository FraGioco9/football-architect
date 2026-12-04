/** Report only byte counts from successful local test responses, never payloads,
 * credentials, query values or personal data. Growing history is diagnostic:
 * an over-cap observation remains an explicit integration finding. */
import {protectedResponseLimit} from '../../src/api-response-bounds.mjs';
export async function measureApiResponse(response:Response,path:string,publicRead:boolean,fixture:string,assertFits=false){
 if(response.status!==200)return response;
 const bytes=(await response.clone().arrayBuffer()).byteLength;
 const cap=protectedResponseLimit(path,publicRead);
 const route=path.split('?')[0]!.replace(/\/(players|matches)\/[1-9][0-9]*(?=\/|$)/g,'/$1/:id').replace(/\/clubs\/[A-Z]+-[0-9]+(?=\/|$)/g,'/clubs/:clubId');
 console.log('API_RESPONSE_BOUND_LOCAL '+JSON.stringify({route,fixture,bytes,cap,fits:bytes<=cap,assertFits}));
 if(assertFits&&bytes>cap)throw Error(route+' exceeds DEV response cap: '+bytes+' > '+cap);
 return response;
}
