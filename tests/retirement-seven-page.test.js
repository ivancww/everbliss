import test from 'node:test';
import assert from 'node:assert/strict';
import {migrateRetirementJourney, reserveSummary} from '../src/app/journey-model.js';
import {createInitialState} from '../src/storage/state.js';

test('old income page migrates without replacing living expenses, and preserves reserve units',()=>{
 const old={page:'income',journeyStep:'income',desiredMonthlySpending:20000,existingStableIncome:5000,liquidReserveMode:'years',liquidReserveYears:2,totalRetirementAssets:1000000,desiredLifetimeMonthlyHkd:7000};
 const next=migrateRetirementJourney(old);
 assert.equal(next.page,'liquidity');assert.equal(next.journeyStep,'liquidity');
 assert.equal(next.desiredMonthlySpending,20000);assert.equal(next.existingStableIncome,5000);
 assert.equal(next.liquidReserve,480000);assert.equal(next.journeyDesiredPensionHkd,7000);
 assert.equal(reserveSummary({mode:'amount',totalAssets:next.totalRetirementAssets,reserveAmount:next.liquidReserve}).available,520000);
});
test('unknown legacy reserve requires review and does not discard original inputs',()=>{
 const old={liquidReserveMode:'years',liquidReserveYears:null,liquidReserveUnknown:true,desiredMonthlySpending:0};
 const next=migrateRetirementJourney(old);assert.equal(next.liquidReserveNeedsReview,true);assert.equal(next.liquidReserveUnknown,true);assert.equal(next.liquidReserveYears,null);
 const missing=migrateRetirementJourney({...old,liquidReserveUnknown:false,desiredMonthlySpending:20000});assert.equal(missing.liquidReserveNeedsReview,true);
});
test('new customer pension and premium do not use demonstration amounts',()=>{
 const state=createInitialState();assert.equal(state.premiumHkd,0);assert.equal(state.journeyDesiredPensionHkd,0);assert.equal(state.desiredMonthlySpending,0);
});
