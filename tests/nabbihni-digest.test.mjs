import assert from 'node:assert/strict';
import {localClock,dailyDigest} from '../supabase/functions/hazm-notify/digest.mjs';
const r=(plannedDate,execution='',evaluation='')=>({plannedDate,execution,evaluation});
assert.deepEqual(localClock(new Date('2026-12-31T20:00:00Z')),{day:'2027-01-01',hour:0});
assert.deepEqual(dailyDigest([r('2027-01-01'),r('2027-01-02'),r('2026-12-31','تم التنفيذ'),r('2026-12-30'),r('2027-01-01','تم التنفيذ','تم التقييم'),r(''),r('2027-02-30')],'2027-01-01'),{today:1,tomorrow:1,overdue:1,total:3});
assert.equal(dailyDigest([r('2026-12-28'),r('2027-01-01','تم التنفيذ','تم التقييم')],'2027-01-01').total,0);
console.log('Daily digest tests passed');