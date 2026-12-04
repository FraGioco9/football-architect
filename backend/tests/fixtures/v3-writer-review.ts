/** Disposable V3-only SQL review. NOT migration or activation SQL.
 * No mixed-version admission, baseline certification, commercial authority,
 * finance, lifecycle or legacy-mode continuity. Install ONLY after seeding
 * the isolated fixture. Existing term event identity/immutability guards,
 * reciprocal FKs, and all unrelated HOLDs remain in force.
 */
const q=(key:string)=>"json_extract(NEW.result_json,'$.request."+key+"')";
const p=(key:string)=>"json_extract(NEW.result_json,'$."+key+"')";
const term=(key:string)=>q('terms.'+key);
const read=(key:string)=>"json_extract(o.result_json,'$."+key+"')";
export const v3WriterReview=[
 // The 0040 unresolved-term uniqueness cannot represent append-only edges.
 // These replacements are deliberately V3-only, never a production cutover.
 'DROP INDEX player_signed_contracts_current',
 ...['player_signed_contracts_insert_guard','player_signed_contracts_clock_hold_insert','player_contract_clock_operations_hold_insert','pc_contract_term_events_hold_insert','pc_clock_fact_obligations_storage_hold_insert','pc_clock_fact_completions_storage_hold_insert'].map(n=>'DROP TRIGGER '+n),
 `CREATE TRIGGER review_v3_receipt_admission BEFORE INSERT ON player_contract_clock_operations BEGIN
 SELECT RAISE(ABORT,'review V3 receipt admission') WHERE
 NEW.kind NOT IN ('renewal','renewal_cancel') OR ${p('schema')} IS NOT 'contract-renewal-facts-v3'
 OR ${q('kind')} IS NOT NEW.kind OR ${q('generation')} IS NOT NEW.generation OR ${q('operationKey')} IS NOT NEW.operation_key
 OR ${p('operationOrder')} IS NOT NEW.operation_order OR ${p('observedTick')} IS NOT NEW.observed_tick
 OR ${p('worldRevision')} IS NOT NEW.world_revision OR ${p('recordedAtMs')} IS NOT NEW.recorded_at_ms
 OR EXISTS(SELECT 1 FROM player_contract_clock_operations o WHERE o.generation=NEW.generation AND (o.operation_key=NEW.operation_key OR o.operation_order=NEW.operation_order OR json_extract(o.result_json,'$.schema') IS NOT 'contract-renewal-facts-v3'))
 OR NEW.operation_order IS NOT (SELECT COALESCE(MAX(operation_order),0)+1 FROM player_contract_clock_operations WHERE generation=NEW.generation)
 OR NEW.operation_order>128
 OR NOT EXISTS(SELECT 1 FROM world_state w JOIN player_contract_clock_epochs e ON e.generation=w.generation
 WHERE w.id=1 AND w.generation=NEW.generation AND w.revision=NEW.world_revision AND w.phase='active' AND w.day BETWEEN 1 AND 55
 AND NEW.observed_tick=(w.season_number-1)*56+w.day-1 AND NEW.observed_tick>=e.first_tick
 AND NOT EXISTS(SELECT 1 FROM progression_daily_events d WHERE d.generation=w.generation AND (d.phase<>'Completed' OR (d.season=w.season_number AND d.day=w.day+1))))
 OR NOT EXISTS(SELECT 1 FROM player_signed_contracts c JOIN generated_players g ON g.id=c.player_id AND g.world_generation=c.world_generation
 JOIN player_agent_mandates m ON m.player_id=c.player_id AND m.world_generation=c.world_generation JOIN player_accounts a ON a.id=m.account_id
 WHERE c.id=${q('oldContractId')} AND c.player_id=${q('playerId')} AND c.world_generation=NEW.generation AND c.club_key=${q('clubKey')}
 AND c.start_tick<=NEW.observed_tick AND NEW.observed_tick<c.scheduled_end_tick AND c.closed_tick IS NULL AND c.clock_end_kind IS NULL
 AND NOT EXISTS(SELECT 1 FROM player_contract_clock_renewal_overrides x WHERE x.contract_id=c.id)
 AND NOT EXISTS(SELECT 1 FROM pc_contract_term_events z WHERE z.generation=c.world_generation AND z.successor_contract_id=c.id AND z.kind='renewal_cancel')
 AND json_extract(g.payload_json,'$.career_status')='active' AND m.start_tick<=NEW.observed_tick AND m.end_tick IS NULL AND m.clock_end_kind IS NULL
 AND a.status='active' AND a.email_verified_at IS NOT NULL AND (NEW.kind='renewal_cancel' OR m.id=${term('signedMandateId')}))
 OR (NEW.kind='renewal' AND (EXISTS(SELECT 1 FROM player_signed_contracts c WHERE c.id=${p('successorContractId')})
 OR EXISTS(SELECT 1 FROM player_signed_contracts c WHERE c.world_generation=NEW.generation AND c.player_id=${q('playerId')}
 AND c.closed_tick IS NULL AND c.start_tick>NEW.observed_tick AND NOT EXISTS(SELECT 1 FROM pc_contract_term_events e WHERE e.generation=c.world_generation AND e.successor_contract_id=c.id AND e.kind='renewal_cancel'))))
 OR (NEW.kind='renewal_cancel' AND ( ${q('successorContractId')} IS NOT ${p('successorContractId')} OR NOT EXISTS(
 SELECT 1 FROM player_contract_clock_operations o JOIN pc_contract_term_events e USING(generation,operation_order)
 WHERE o.generation=NEW.generation AND o.operation_order=${q('renewalOrder')} AND o.kind='renewal' AND o.observed_tick=NEW.observed_tick
 AND json_extract(o.result_json,'$.schema')='contract-renewal-facts-v3' AND e.kind='renewal' AND e.contract_id=${q('oldContractId')} AND e.successor_contract_id=${p('successorContractId')})));
 END`,
 `CREATE TRIGGER review_v3_signature_insert BEFORE INSERT ON player_signed_contracts BEGIN
 SELECT RAISE(ABORT,'review V3 signature binding') WHERE EXISTS(SELECT 1 FROM player_signed_contracts c WHERE c.id=NEW.id OR c.signing_key=NEW.signing_key)
 OR NEW.closed_tick IS NOT NULL OR NEW.close_reason IS NOT NULL OR NEW.clock_end_kind IS NOT NULL OR NEW.clock_start_order<>0
 OR NOT EXISTS(SELECT 1 FROM player_contract_clock_operations o WHERE o.generation=NEW.world_generation AND o.operation_order=NEW.clock_signed_order AND o.kind='renewal'
 AND ${read('successorContractId')}=NEW.id AND ${read('request.playerId')}=NEW.player_id AND ${read('request.clubKey')}=NEW.club_key
 AND NEW.signed_at_ms=o.recorded_at_ms AND NEW.start_tick=o.observed_tick+1 AND NEW.signing_key='pc-clock:'||o.generation||':'||o.operation_order||':term'
 AND NEW.duration_seasons=${read('request.terms.durationSeasons')} AND NEW.annual_salary_cc=${read('request.terms.annualSalaryCc')}
 AND NEW.minimum_cc=${read('request.terms.minimumCc')} AND NEW.reference_cc=${read('request.terms.referenceCc')} AND NEW.maximum_cc=${read('request.terms.maximumCc')}
 AND NEW.policy_version=${read('request.terms.policyVersion')} AND NEW.signed_mandate_id=${read('request.terms.signedMandateId')} AND NEW.ai_demand_cc IS NULL);
 END`,
 "CREATE TRIGGER review_v3_signature_update BEFORE UPDATE ON player_signed_contracts BEGIN SELECT RAISE(ABORT,'review V3 immutable signature'); END",
 `CREATE TRIGGER review_v3_event_binding BEFORE INSERT ON pc_contract_term_events BEGIN
 SELECT RAISE(ABORT,'review V3 event binding') WHERE NOT EXISTS(SELECT 1 FROM player_contract_clock_operations o
 WHERE o.generation=NEW.generation AND o.operation_order=NEW.operation_order AND o.kind=NEW.kind
 AND ${read('request.oldContractId')}=NEW.contract_id AND ${read('successorContractId')}=NEW.successor_contract_id
 AND NEW.retracts_renewal_order IS ${read('request.renewalOrder')});
 END`,
 ...['pc_clock_fact_obligations','pc_clock_fact_completions'].map(table=>`CREATE TRIGGER review_v3_${table}_insert BEFORE INSERT ON ${table} BEGIN
 SELECT RAISE(ABORT,'review V3 pair binding') WHERE EXISTS(SELECT 1 FROM ${table} x WHERE x.generation=NEW.generation AND x.operation_order=NEW.operation_order)
 OR (SELECT COUNT(*) FROM pc_contract_term_events e WHERE e.generation=NEW.generation AND e.operation_order=NEW.operation_order)<>1;
 END`),
 `CREATE TRIGGER review_v3_writer AFTER INSERT ON player_contract_clock_operations BEGIN
 INSERT INTO player_signed_contracts(id,player_id,world_generation,club_key,signed_at_ms,start_tick,duration_seasons,scheduled_end_tick,annual_salary_cc,minimum_cc,reference_cc,maximum_cc,policy_version,signed_mandate_id,ai_demand_cc,signing_key,clock_signed_order,clock_start_order)
 SELECT ${p('successorContractId')},${q('playerId')},NEW.generation,${q('clubKey')},NEW.recorded_at_ms,NEW.observed_tick+1,${term('durationSeasons')},((NEW.observed_tick+1)/56+${term('durationSeasons')})*56,${term('annualSalaryCc')},${term('minimumCc')},${term('referenceCc')},${term('maximumCc')},${term('policyVersion')},${term('signedMandateId')},NULL,'pc-clock:'||NEW.generation||':'||NEW.operation_order||':term',NEW.operation_order,0 WHERE NEW.kind='renewal';
 INSERT INTO pc_contract_term_events(generation,operation_order,contract_id,kind,effective_tick,effective_order,successor_contract_id,retracts_renewal_order)
 VALUES(NEW.generation,NEW.operation_order,${q('oldContractId')},NEW.kind,CASE WHEN NEW.kind='renewal' THEN NEW.observed_tick+1 ELSE NEW.observed_tick END,CASE WHEN NEW.kind='renewal' THEN 0 ELSE NEW.operation_order END,${p('successorContractId')},${q('renewalOrder')});
 INSERT INTO pc_clock_fact_obligations VALUES(NEW.generation,NEW.operation_order);
 INSERT INTO pc_clock_fact_completions VALUES(NEW.generation,NEW.operation_order);
 END`
];
