import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
test("Every supplied competition source has only master and source SVGs",()=>{
 const registry=JSON.parse(readFileSync(new URL("../data/competition-identities.json",import.meta.url),"utf8"));
 for(const {id,masterAvailable} of registry.competitions)if(masterAvailable){
  assert.deepEqual(readdirSync(new URL("../docs/divisions/sources/"+id+"/",import.meta.url)).sort(),["master.svg","source.svg"],id);
 }
});
