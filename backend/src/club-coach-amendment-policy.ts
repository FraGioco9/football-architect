/** #855 owner correction: the compensation of an existing Coach term is immutable. */
import {ApiError} from './errors.ts';
export function assertCoachSalaryImmutable(intent:unknown):void{
 if(intent==='amendment')throw new ApiError(422,'coach_salary_immutable');
}
