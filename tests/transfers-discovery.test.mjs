import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TRANSFERS_DISCOVERY_PHASE,
  transfersDiscoveryRequest,
  transfersPlayerLinks,
  projectTransfersDiscovery
} from '../assets/transfers-discovery.mjs';

const player = (changes = {}) => ({
  id: 188, display_name: 'Marco Rossi', primary_position: 'CM',
  nationality: 'ITA', age: 23, clubKey: 'IT-3', clubName: 'Subalpina Torino',
  ...changes
});
const response = (players, changes = {}) => ({
  count: players.length, page: 1, pageSize: 50, totalPages: 1, players, ...changes
});

test('transfers discovery reuses the existing read-only public players query', () => {
  assert.equal(transfersDiscoveryRequest(), '/api/players?offset=0');
  assert.equal(
    transfersDiscoveryRequest({offset: 50, name: 'Marco Rossi', position: 'CM'}),
    '/api/players?offset=50&name=Marco+Rossi&position=CM'
  );
  assert.equal(transfersDiscoveryRequest({name: 'D’Angelo'}), '/api/players?offset=0&name=D%E2%80%99Angelo');
  for (const offset of [-50, 1, 499950, NaN, Infinity, '50'])
    assert.throws(() => transfersDiscoveryRequest({offset}), TypeError);
  for (const name of [' Mario', 'A'.repeat(81), 'x&clubKey=IT-1', 'a\nb', 'e\u0301'])
    assert.throws(() => transfersDiscoveryRequest({name}), TypeError);
  for (const position of ['CF', 'cm', 'CM,ST', 'CM&sort=age'])
    assert.throws(() => transfersDiscoveryRequest({position}), TypeError);
});

test('only canonical player and roster links are projected', () => {
  assert.deepEqual(transfersPlayerLinks(188, 'IT-3'), {
    player: '/players/188', club: '/clubs/it/3/roster'
  });
  assert.deepEqual(transfersPlayerLinks(3, null), {player: '/players/3', club: null});
  assert.throws(() => transfersPlayerLinks(0), TypeError);
  assert.throws(() => transfersPlayerLinks(3, 'IT-99'), TypeError);
  assert.throws(() => transfersPlayerLinks(3, 'IT-3/../../admin'), TypeError);
});

test('transfers projection includes only derived public valuation and does not claim a listing', () => {
  const page = projectTransfersDiscovery(response([
    player({salary: 5000, transferFee: 100000, agentMandateOwner: 'private'}),
    player({id: 189, display_name: 'Anna Bianchi', clubKey: null, clubName: null})
  ]));
  assert.equal(page.phase, TRANSFERS_DISCOVERY_PHASE);
  assert.equal(page.players[0].affiliation, 'affiliated');
  assert.equal(page.players[1].affiliation, 'free-agent');
  assert.equal(page.players[0].transferAvailability, 'not-published');
  assert.equal(page.players[1].transferAvailability, 'not-published');
  for (const entry of page.players) {
    assert.ok(!Object.hasOwn(entry, 'salary'));
    assert.ok(!Object.hasOwn(entry, 'transferFee'));
    assert.ok(!Object.hasOwn(entry, 'agentMandateOwner'));
    assert.ok(!Object.hasOwn(entry, 'listingPrice'));
    assert.equal(Object.isFrozen(entry), true);
  }
  assert.equal(Object.isFrozen(page.players), true);
  assert.equal(Object.isFrozen(page), true);
});

test('invalid and stale public reads fail closed instead of inventing results', () => {
  const good = response([player()]);
  for (const invalid of [
    {...good, page: 2}, {...good, pageSize: 25}, {...good, totalPages: 2},
    {...good, count: -1}, {...good, players: null},
    response([player(), player()]),
    response([player({clubKey: undefined})]),
    response([player({clubKey: 'XX-1'})]),
    response([player({clubKey: null, clubName: 'Old Club'})]),
    response([player({display_name: ''})]),
    response([player({primary_position: 'striker'})])
  ]) assert.throws(() => projectTransfersDiscovery(invalid), TypeError);
  assert.throws(() => projectTransfersDiscovery(good, {offset: 50}), TypeError);
  assert.deepEqual(projectTransfersDiscovery(response([])).players, []);
});

test('model contains no writable market lifecycle or payment API', async () => {
  const api = await import('../assets/transfers-discovery.mjs');
  assert.deepEqual(Object.keys(api).sort(), [
    'TRANSFERS_DISCOVERY_PHASE','TRANSFERS_PLAYER_PAGE_SIZE','projectTransfersDiscovery',
    'transfersDiscoveryRequest','transfersPlayerLinks'
  ]);
});

test('Transfers forwards global market-value ordering and inclusive filters to the public API',()=>{
 assert.equal(transfersDiscoveryRequest({offset:50,name:'Marco Rossi',position:'CM',valueMin:'0',valueMax:'12000',sort:'market_value_arc',order:'desc'}),'/api/players?offset=50&name=Marco+Rossi&position=CM&valueMin=0&valueMax=12000&sort=market_value_arc&order=desc');
 for(const bad of [{valueMin:'-1'},{valueMax:'1.5'},{valueMin:'200',valueMax:'100'},{valueMax:'9007199254740992'},{sort:'age',order:'desc'},{sort:'market_value_arc',order:'up'},{order:'asc'}])assert.throws(()=>transfersDiscoveryRequest(bad),TypeError);
 const page=projectTransfersDiscovery(response([player({market_value_arc:0}),player({id:189,market_value_arc:4700}),player({id:190,market_value_arc:null}),player({id:191,market_value_arc:-2})]));
 assert.deepEqual(page.players.map(p=>p.market_value_arc),[0,4700,null,null]);
});


test('#830 Transfers uses explicit public ARC transport, with no silent legacy interpretation',()=>{
 assert.equal(transfersDiscoveryRequest({denomination:'arc2',valueMin:'100000',valueMax:'4700000',sort:'market_value_arc',order:'asc'}),'/api/players?offset=0&denomination=arc2&valueMin=100000&valueMax=4700000&sort=market_value_arc&order=asc');
 const legacy=response([player({market_value_arc:4700})]);
 const modern=response([player({market_value_arc:4700000})],{arcDenomination:'arc-denomination-v2'});
 assert.throws(()=>projectTransfersDiscovery(legacy,{denomination:'arc2'}),/invalid_transfers_denomination/);
 assert.throws(()=>projectTransfersDiscovery(modern),/invalid_transfers_denomination/);
 assert.throws(()=>transfersDiscoveryRequest({denomination:'arc1'}),/invalid_transfers_denomination/);
 const result=projectTransfersDiscovery(modern,{denomination:'arc2'});
 assert.equal(result.arcDenomination,'arc-denomination-v2');
 assert.equal(result.players[0].market_value_arc,4700000);
 assert.equal(result.players[0].transferAvailability,'not-published');
});


test('#891 CC transfers adapter is explicit and preserves already-scaled amounts',()=>{
 assert.equal(transfersDiscoveryRequest({denomination:'cc2',valueMin:'1001',sort:'market_value_cc',order:'asc'}),'/api/players?offset=0&denomination=cc2&valueMin=1001&sort=market_value_cc&order=asc');
 const payload=response([player({market_value_cc:4700000})],{ccDenomination:'cc-denomination-v2'});
 const result=projectTransfersDiscovery(payload,{denomination:'cc2'});
 assert.equal(result.ccDenomination,'cc-denomination-v2');
 assert.equal(result.players[0].market_value_cc,4700000);
 assert.equal(Object.hasOwn(result.players[0],'market_value_arc'),false);
 assert.throws(()=>projectTransfersDiscovery(payload,{denomination:'arc2'}));
 assert.throws(()=>projectTransfersDiscovery({...payload,arcDenomination:'arc-denomination-v2'},{denomination:'cc2'}));
 assert.throws(()=>transfersDiscoveryRequest({denomination:'cc2',sort:'market_value_arc',order:'asc'}));
});
