import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
test("Every supplied competition source has only master and source SVGs",()=>{
 const registry=JSON.parse(readFileSync(new URL("../data/competition-identities.json",import.meta.url),"utf8"));
 for(const {id,masterAvailable} of registry.competitions)if(masterAvailable){
  assert.deepEqual(readdirSync(new URL("../docs/divisions/sources/"+id+"/",import.meta.url)).sort(),["master.svg","source.svg"],id);
 }
});

test("All 18 canonical masters and 72 variants regenerate byte-for-byte",()=>{
 const tool=fileURLToPath(new URL("../tools/generate-competition-identity-variants.mjs",import.meta.url));
 assert.match(execFileSync(process.execPath,[tool,"--check"],{encoding:"utf8"}),/18 pinned sources \/ 18 canonical masters \/ 72 canonical runtime variants verified/);
});
