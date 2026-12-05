import {test} from 'vitest';
import {runMixedCandidate} from './fixtures/v2-mixed-candidate-runtime-review.ts';
test('indexed candidate capability preserves V2/V3 fresh execution and canonical replay',()=>runMixedCandidate(false,false,false,false,false,false,false,false,false,null,false,false,true,'resign',false,false,false,true,true,true,true,false,false,false,false,false,true),120000);
