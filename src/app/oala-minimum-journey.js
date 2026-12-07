import { idealPremiumRange, assessment, parseAssessmentAmount } from './oala-assessment.js';
import { validatePlanPremiumHkd } from './plan-input.js';
import { calculateOutcome } from '../calculations/full-outcomes.js';
import { guaranteedAnnuityMonthlySchedule, simulateAssetRunway } from './asset-runway.js';

// This separate, conditional illustration does not write to the retirement journey state.
// A SWD-assessable asset figure is used as the available cash illustration only when
// the customer confirms the same amount is actually liquid and available for spending.
export function minimumOalaScenario({age,household,assets,income,monthlySpending,bankAnnualInterestPct=0,gender='F',mode='immediate',fx}) {
  const issueAge=Number(age);
  const a=parseAssessmentAmount(assets), i=parseAssessmentAmount(income), spending=parseAssessmentAmount(monthlySpending);
  const interest=Number(bankAnnualInterestPct);
  const validAge=Number.isInteger(issueAge)&&issueAge>=65&&issueAge<=75;
  const validInputs=validAge&&a!==null&&i!==null&&spending!==null&&spending>0
    &&Number.isFinite(interest)&&interest>=0&&interest<=50&&['F','M'].includes(gender)&&['immediate','deferred'].includes(mode);
  if(!validInputs)return {available:false,reason:'INPUT_INCOMPLETE'};
  const maxMonths=(100-issueAge)*12;
  const bank=simulateAssetRunway({assets:a,monthlySpending:spending,otherMonthlyIncome:i,annualInterestPercent:interest,maxMonths});
  const base={household,assets:a,income:i,issueAge,gender,mode,policyYear:mode==='deferred'?6:1,fx};
  const range=idealPremiumRange(base);
  if(!range.available)return {available:true,reason:range.reason,minimalAvailable:false,bank,minimum:null,after:null,annuity:null,maxMonths,issueAge,expenses:spending};
  const premium=range.suggested;
  const validPremium=validatePlanPremiumHkd(premium,fx);
  if(!validPremium.valid||premium>a)return {available:true,reason:'PREMIUM_INVALID',minimalAvailable:false,bank,minimum:null,after:null,annuity:null,maxMonths,issueAge,expenses:spending};
  const assessed=assessment({...base,premium});
  const outcome=calculateOutcome({issueAge,gender,mode,premiumUsd:validPremium.premiumUsd});
  const monthly=guaranteedAnnuityMonthlySchedule(outcome,fx);
  if(!assessed.outcome||!monthly)return {available:true,reason:'SCENARIO_UNAVAILABLE',minimalAvailable:false,bank,minimum:null,after:null,annuity:null,maxMonths,issueAge,expenses:spending};
  const annuity=simulateAssetRunway({assets:a-premium,monthlySpending:spending,otherMonthlyIncome:i,annualInterestPercent:interest,policyMonthlyIncome:monthly,maxMonths});
  return {available:true,reason:null,minimalAvailable:true,bank,annuity,minimum:premium,assessment:assessed,after:a-premium,maxMonths,issueAge,expenses:spending};
}
