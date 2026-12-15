const stringArray = (v, n) => Array.isArray(v) && v.length === n && v.every(x => typeof x === 'string' && x.trim().length > 0 && x.length <= 500);
const sceneArray = (v, n) => Array.isArray(v) && v.length === n && v.every(x => Number.isInteger(x) && x >= 0 && x <= 11);
const expectedRetirement = ['concern','sources','reflection','importance','concept','liquidity','timing','plan','result','summary'];
const expectedOala = ['oalaPitch','oalaInputs','oalaResult','oalaBenefits'];
const sameMembers = (a,b) => Array.isArray(a) && a.length === b.length && new Set(a).size === b.length && b.every(x => a.includes(x));
export function validateCloudJourney(payload) {
  const v=payload?.presentation?.values;
  if(payload?.success!==true || payload.presentation?.schema!=='everbliss-journey-presentation-v1' || !v) return null;
  if(!['concerns','incomeSources','questions','benefits'].every(k=>stringArray(v[k],4))) return null;
  if(!['sourcesLead','reflectionLead','importanceTitle','importanceLead','oalaTitle','oalaLead','benefitsLead','concernTitle','sourcesTitle','reflectionTitle','oalaInputsTitle','oalaResultTitle','oalaBenefitsTitle','oalaSupport'].every(k=>typeof v[k]==='string'&&v[k].trim()&&v[k].length<=500)) return null;
  if(!sameMembers(v.retirementRouting,expectedRetirement) || !sameMembers(v.oalaRouting,expectedOala)) return null;
  const order=v.retirementRouting;const pos=x=>order.indexOf(x);
  if(pos('concern')>pos('reflection')||pos('sources')>pos('reflection')||['reflection','importance','concept','liquidity','timing','plan','result','summary'].some((x,i,a)=>i>0&&pos(a[i-1])>pos(x))||v.oalaRouting.some((x,i)=>x!==expectedOala[i]))return null;
  if(!stringArray(v.importanceChoices,3)||!Number.isInteger(v.heroScene)||v.heroScene<0||v.heroScene>11)return null;
  if(v.imageAsset!=='./assets/retirement-scenarios.webp' || !['concernScenes','incomeScenes','benefitScenes'].every(k=>sceneArray(v[k],4)))return null;
  return structuredClone(v);
}
export async function fetchCloudJourney(endpoint, fetchImpl=globalThis.fetch) {
  if(!endpoint)return null;
  try {const u=new URL(endpoint);u.searchParams.set('action','getJourneyPresentation');const r=await fetchImpl(u,{cache:'no-store'});return r.ok?validateCloudJourney(await r.json()):null;}catch{return null;}
}
