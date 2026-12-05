/** Disposable D1 persistence model, NOT a migration or production trust root.
 * The only authorized writer in this fixture is the full review producer.
 * SQLite cannot authenticate SHA-256 or protect against a privileged DB
 * operator; a real durable trust boundary requires independent approval. */
import type {Database,Statement} from '../../src/database.ts';
import {abortUnless} from '../../src/atomic-guard.ts';
import {canonicalHash} from '../../src/catalogue-snapshot.ts';
import type {ReviewCheckpointPublisher,ReviewCheckpointPublication} from '../../src/ordered-checkpoint-review.ts';
import {verifyOrderedPlayerIndexProof,type PlayerIndexProof} from '../../src/ordered-checkpoint-player-index.ts';
import type {Checkpoint} from '../../src/ordered-checkpoint-protocol.ts';
const invalid=():never=>{throw Error('ordered_checkpoint_durable_review_invalid')};
const schema=[
 `CREATE TABLE review_cp_artifact(generation TEXT NOT NULL, sequence INTEGER NOT NULL CHECK(sequence>0), digest TEXT NOT NULL CHECK(length(digest)=64), previous_digest TEXT NOT NULL CHECK(length(previous_digest)=64), anchor_digest TEXT NOT NULL CHECK(length(anchor_digest)=64), checkpoint_json TEXT NOT NULL CHECK(json_valid(checkpoint_json)), proof_count INTEGER NOT NULL CHECK(proof_count BETWEEN 1 AND 64), PRIMARY KEY(generation,sequence), UNIQUE(generation,digest))`,
 `CREATE TABLE review_cp_proof(generation TEXT NOT NULL, sequence INTEGER NOT NULL, player_id INTEGER NOT NULL CHECK(player_id>0), position INTEGER NOT NULL CHECK(position>=0), proof_json TEXT NOT NULL CHECK(json_valid(proof_json)), PRIMARY KEY(generation,sequence,player_id), UNIQUE(generation,sequence,position), FOREIGN KEY(generation,sequence) REFERENCES review_cp_artifact(generation,sequence))`,
 `CREATE TABLE review_cp_completion(generation TEXT NOT NULL, sequence INTEGER NOT NULL, digest TEXT NOT NULL, anchor_digest TEXT NOT NULL, PRIMARY KEY(generation,sequence), FOREIGN KEY(generation,sequence) REFERENCES review_cp_artifact(generation,sequence))`,
 `CREATE TABLE review_cp_head(generation TEXT PRIMARY KEY, sequence INTEGER NOT NULL, digest TEXT NOT NULL, anchor_digest TEXT NOT NULL, FOREIGN KEY(generation,sequence) REFERENCES review_cp_completion(generation,sequence))`,
 `CREATE TRIGGER review_cp_proof_after_completion BEFORE INSERT ON review_cp_proof WHEN EXISTS(SELECT 1 FROM review_cp_completion c WHERE c.generation=NEW.generation AND c.sequence=NEW.sequence) BEGIN SELECT RAISE(ABORT,'checkpoint completed'); END`,
 `CREATE TRIGGER review_cp_complete BEFORE INSERT ON review_cp_completion BEGIN
 SELECT RAISE(ABORT,'checkpoint incomplete') WHERE NOT EXISTS(SELECT 1 FROM review_cp_artifact a WHERE a.generation=NEW.generation AND a.sequence=NEW.sequence AND a.digest=NEW.digest AND a.anchor_digest=NEW.anchor_digest AND a.proof_count=(SELECT COUNT(*) FROM review_cp_proof p WHERE p.generation=a.generation AND p.sequence=a.sequence) AND NOT EXISTS(SELECT 1 FROM review_cp_proof p WHERE p.generation=a.generation AND p.sequence=a.sequence AND p.position>=a.proof_count)); END`,
 `CREATE TRIGGER review_cp_head_insert BEFORE INSERT ON review_cp_head BEGIN
 SELECT RAISE(ABORT,'checkpoint genesis invalid') WHERE NEW.sequence<>1 OR NOT EXISTS(SELECT 1 FROM review_cp_completion c JOIN review_cp_artifact a USING(generation,sequence) JOIN player_contract_clock_epochs e ON e.generation=a.generation JOIN world_state w ON w.id=1 AND w.generation=e.generation WHERE c.generation=NEW.generation AND c.sequence=NEW.sequence AND c.digest=NEW.digest AND c.anchor_digest=NEW.anchor_digest AND a.previous_digest=e.baseline_digest); END`,
 `CREATE TRIGGER review_cp_head_update BEFORE UPDATE ON review_cp_head BEGIN
 SELECT RAISE(ABORT,'checkpoint CAS invalid') WHERE NEW.generation<>OLD.generation OR NEW.sequence<>OLD.sequence+1 OR NOT EXISTS(SELECT 1 FROM review_cp_completion c JOIN review_cp_artifact a USING(generation,sequence) JOIN world_state w ON w.id=1 AND w.generation=a.generation WHERE c.generation=NEW.generation AND c.sequence=NEW.sequence AND c.digest=NEW.digest AND c.anchor_digest=NEW.anchor_digest AND a.previous_digest=OLD.digest); END`,
 ...['artifact','proof','completion'].flatMap(table=>['UPDATE','DELETE'].map(op=>`CREATE TRIGGER review_cp_${table}_no_${op.toLowerCase()} BEFORE ${op} ON review_cp_${table} BEGIN SELECT RAISE(ABORT,'checkpoint immutable'); END`)),
 `CREATE TRIGGER review_cp_head_no_delete BEFORE DELETE ON review_cp_head BEGIN SELECT RAISE(ABORT,'checkpoint head immutable'); END`
];
type Head={sequence:number;digest:string;anchor_digest:string;checkpoint_json:string;proof_count:number};
const headSql=`SELECT h.sequence,h.digest,h.anchor_digest,a.checkpoint_json,a.proof_count FROM review_cp_head h JOIN review_cp_artifact a USING(generation,sequence) JOIN review_cp_completion c USING(generation,sequence) JOIN world_state w ON w.id=1 AND w.generation=h.generation WHERE h.generation=? AND h.digest=a.digest AND h.digest=c.digest AND h.anchor_digest=a.anchor_digest AND h.anchor_digest=c.anchor_digest AND a.proof_count=(SELECT COUNT(*) FROM review_cp_proof p WHERE p.generation=a.generation AND p.sequence=a.sequence)`;
export async function installDurableCheckpointReview(db:Database){
 await db.batch(schema.map(sql=>db.prepare(sql)));
 let fail=false;
 const publish:ReviewCheckpointPublisher=async(d,p)=>{
  const {artifact,previous,anchorDigest,proofs}=p,c=artifact.checkpoint,g=c.epoch.generation,n=c.sequence;
  if(await canonicalHash(c)!==artifact.digest||n!==(previous?.checkpoint.sequence??0)+1||c.previousDigest!==(previous?.digest??c.epoch.baselineDigest)||proofs.length<1||proofs.length>64)return invalid();
  const ids=new Set<number>(),positions=new Set<number>();
  for(const proof of proofs){
   const id=proof.evidence.playerId;
   await verifyOrderedPlayerIndexProof(c,artifact.digest,anchorDigest,id,proof);
   if(ids.has(id)||positions.has(proof.position)||proof.anchor.count!==proofs.length)return invalid();ids.add(id);positions.add(proof.position);
  }
  const statements:Statement[]=[previous?abortUnless(d,'SELECT 1 FROM review_cp_head WHERE generation=? AND sequence=? AND digest=?',[g,n-1,previous.digest]):abortUnless(d,'SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM review_cp_head WHERE generation=?)',[g])];
  statements.push(d.prepare('INSERT INTO review_cp_artifact VALUES(?,?,?,?,?,?,?)').bind(g,n,artifact.digest,c.previousDigest,anchorDigest,JSON.stringify(c),proofs.length));
  for(const proof of proofs)statements.push(d.prepare('INSERT INTO review_cp_proof VALUES(?,?,?,?,?)').bind(g,n,proof.evidence.playerId,proof.position,JSON.stringify(proof)));
  statements.push(d.prepare('INSERT INTO review_cp_completion VALUES(?,?,?,?)').bind(g,n,artifact.digest,anchorDigest));
  statements.push(previous?d.prepare('UPDATE review_cp_head SET sequence=?,digest=?,anchor_digest=? WHERE generation=? AND sequence=? AND digest=?').bind(n,artifact.digest,anchorDigest,g,n-1,previous.digest):d.prepare('INSERT INTO review_cp_head VALUES(?,?,?,?)').bind(g,n,artifact.digest,anchorDigest));
  statements.push(abortUnless(d,'SELECT 1 FROM ('+headSql+') WHERE sequence=? AND digest=? AND anchor_digest=?',[g,n,artifact.digest,anchorDigest]));
  if(fail)statements.push(abortUnless(d,'SELECT 1 WHERE 0',[]));
  return statements;
 };
 return {publish,injectFailure:(v:boolean)=>{fail=v}};
}
/** New reader instance, no session/cache or proof-supplied expected digest.
 * Read only the completed checkpoint referenced by the trusted fixture DB
 * head. Historical checkpoint membership is not current sporting state. */
export async function readDurableCheckpointPlayer(db:Database,g:string,id:number){
 const h=await db.prepare(headSql).bind(g).first<Head>();if(!h)return invalid();
 const c=JSON.parse(h.checkpoint_json) as Checkpoint;
 if(c.epoch.generation!==g||c.sequence!==h.sequence||await canonicalHash(c)!==h.digest)return invalid();
 const row=await db.prepare('SELECT proof_json FROM review_cp_proof WHERE generation=? AND sequence=? AND player_id=?').bind(g,h.sequence,id).first<{proof_json:string}>();if(!row)return invalid();
 const proof=JSON.parse(row.proof_json) as PlayerIndexProof;
 if(proof.anchor.count!==h.proof_count)return invalid();
 const evidence=await verifyOrderedPlayerIndexProof(c,h.digest,h.anchor_digest,id,proof);
 await db.batch([abortUnless(db,'SELECT 1 FROM ('+headSql+') WHERE sequence=? AND digest=? AND anchor_digest=? AND checkpoint_json=? AND proof_count=?',[g,h.sequence,h.digest,h.anchor_digest,h.checkpoint_json,h.proof_count]),abortUnless(db,'SELECT 1 FROM review_cp_proof WHERE generation=? AND sequence=? AND player_id=? AND proof_json=?',[g,h.sequence,id,row.proof_json])]);
 return {checkpoint:c,digest:h.digest,anchorDigest:h.anchor_digest,evidence};
}
