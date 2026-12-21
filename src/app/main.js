import {createOalaPoster} from "./oala-poster.js";
import { assessment, idealPremiumRange, idealArrangementKey, formatAssessmentInput, parseAssessmentAmount, allowanceIllustration, deleteAcrossSeparator } from "./oala-assessment.js";
import { calculateOutcome, setOfficialCalculationDataset } from "../calculations/full-outcomes.js";
import { summaryCashflows, cashflowRows } from "./retirement-summary.js";
import { createRetirementPoster, shareRetirementPoster } from "./retirement-poster.js";
import { premiumForGuaranteedMonthlyIncome } from "./retirement-income-target.js";
import { oalaData } from "../data/government/oala.js";
import { fetchHKAnnuityRates, isHKComparisonEligible, compareHKAnnuity } from "../data/government/hk-annuity-rates.js";
import { appDefaults, appCapabilities, fxConfig } from "../data/metadata/app-config.js";
import { createInitialState, loadAppState, loadLastKnownGoodOfficial, loadLastKnownGoodProductConfig, loadUserOverrides, saveAppState, saveLastKnownGoodOfficial, saveLastKnownGoodProductConfig, saveUserOverrides, clearUserOverrides } from "../storage/state.js";
import { adminExchangeFromConfiguredEndpoint, establishAdminSession, receiveAdminProof } from "../admin/admin-auth.js";
import { renderAdminSurface } from "../admin/admin-view.js";
import { addAdminDraftChange, createAdminDraft, publishAdminDraft } from "../admin/admin-workflow.js";
import { resolveLocalOfficialDataset, resolveOfficialDataset } from "../data/official/official-dataset.js";
import { formatOutcomeAmount, restorePlanInputs, validatePlanPremiumHkd } from "./plan-input.js";
import { premiumFeatureEligibility } from "./premium-feature-eligibility.js";
import { simulateAssetRunway, guaranteedAnnuityMonthlySchedule } from "./asset-runway.js";
import { oalaArrangement, projectOalaYear as projectOalaYearWithInterest } from "./oala-projection.js";
import { MAX_SUMMARY_YEARS, summaryYears, toggleSummaryYear, annuityAtYear, summaryPhases, incomeWithAllowance } from "./oala-summary-selection.js";
import { resolveLocalProductConfig, resolveProductConfig } from "../data/official/product-config.js";
import { oalaScenarioValues, reserveSummary, retirementGap, migrateRetirementJourney, cumulativeScheduledIncome } from "./journey-model.js";
import { fetchCloudJourney, validateCloudJourney } from "../data/presentation/cloud-journey.js";
import { startLocalFirst } from "./local-first-startup.js";
import { checkDeployedRelease, claimForcedReload } from "../pwa/release-check.js";
import { resolveEntrySurface, returnAvaUrl, resetNavigationForAvaEntry } from "./entry-surfaces.js";
import { PRESENTATION_FIELDS, normalizeUserPresentationConfig, resolveUserPresentation, resetPresentationSection } from "../data/presentation/user-config.js";

const root = document.querySelector("#app");
const dialog = document.querySelector("#notice-dialog");
const html = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
const n = value => Number(value || 0);
function icon(name){const paths={back:'<path d="M19 12H5M12 19l-7-7 7-7"/>',next:'<path d="M5 12h14m-7-7 7 7-7 7"/>',launch:'<path d="M5 19 19 5M9 5h10v10"/>',spark:'<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/>',home:'<path d="m3 10 9-7 9 7M5 9v11h14V9m-9 11v-6h4v6"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',check:'<path d="m5 12 4 4L19 6"/>'};return `<svg class="ava-icon" viewBox="0 0 24 24" aria-hidden="true">${paths[name]||paths.next}</svg>`;}
const money = value => Number.isFinite(Number(value)) ? new Intl.NumberFormat("zh-HK", { maximumFractionDigits: 0 }).format(Math.round(Number(value))) : "—";
const usd = value => `US$${money(value)}`;
const hkd = value => `HK$${money(value)}`;
const concerns = ["生活開支愈來愈高", "每月沒有收入", "成為子女的負擔", "退休資產愈用愈少"];
const stepOrder = ["concern", "sources", "reflection", "importance", "concept", "liquidity", "timing", "plan", "result", "summary"];
const stepTitles = { concern:"退休後，你最擔心甚麼？", income:"退休後，你希望每月有幾多生活費？", liquidity:"如何安排你的退休資產？", concept:"有冇想過，累積嘅資產可以轉化成每月收入？", timing:"你希望幾時開始領取長糧？", plan:"建立你的退休長糧", result:"每月退休現金流", summary:"一個屬於你嘅退休現金流方向" };
let state = createInitialState();
let cloudJourney = null;
let overrides = {};
let entryMode = resolveEntrySurface(location.search);
let userEdit = entryMode === "user";
let previewMode = false;
let userEditing = entryMode === "user";
let pendingUserValues = {};
let authorizedAdminSession = null;
let activeAdminDomain = "product";
let adminDataset = null;
let adminFilters = { age: "", gender: "", mode: "", attainedAge: "", policyYear: "" };
let adminDraft = createAdminDraft(null);
let selectedAdminRecordId = "";
let adminDraftError = "";
let officialEndpoint = "";
let runtimeHkdPerUsd = fxConfig.rate;
let scenarioReady = false;
let preparedSummaryPoster = null;
let oalaSettingsOpen = false;
let idealDraft = null;
let comparisonOpen = false;
let hkAnnuityRates = null;
const scheduleAfterPaint=callback=>typeof requestAnimationFrame==="function"?requestAnimationFrame(()=>setTimeout(callback,0)):setTimeout(callback,0);

let saveQueue = Promise.resolve();
function persist() { const snapshot = structuredClone(state); const operation = saveQueue.catch(()=>{}).then(()=>saveAppState(snapshot)); saveQueue = operation; return operation; }
function setPage(page) { state.page = page; state.journeyStep = stepOrder.includes(page) ? page : state.journeyStep; persist(); render(); window.scrollTo({ top: 0, behavior: "smooth" }); }
function startJourney() { scenarioReady = false; state.scenarioReady = false; state.selectedOutcomeView = "income"; state.selectedPolicyYear = 1; state.selectedPolicyYearTouched = false; state.journeyStep = stepOrder[0]; setPage(stepOrder[0]); }
function stepProgress() { return `${stepOrder.indexOf(state.journeyStep) + 1} / ${stepOrder.length}`; }
function stepTop(){const i=stepOrder.indexOf(state.journeyStep);return `<div class="journey-top"><button class="back-button" data-action="back">${icon("back")} 返回</button><span class="progress-text">${i+1} / ${stepOrder.length}</span></div><div class="progress-track" aria-label="規劃進度"><span style="width:${(i+1)/stepOrder.length*100}%"></span></div>`;}
function cardStart(eyebrow,title,lead){return `<section class="step-card"><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p class="lead">${lead}</p>`;}
function nextButton(label="下一步"){return `<div class="button-row"><span></span><button class="button" data-action="next">${label} ${icon("next")}</button></div>`;}
function numberField(id,label,value,hint="",moneyField=true){const shown=Number(value||0)===0?"":html(new Intl.NumberFormat("en-US").format(Number(value||0)));return `<div class="field"><label for="${id}">${label}</label><input id="${id}" data-field="${id}" class="${moneyField?"money":""}" type="${moneyField?"text":"number"}" inputmode="${moneyField?"decimal":"numeric"}" value="${moneyField?shown:html(value||"")}" ${moneyField?"":"min=0"}><span class="field-hint">${hint}</span></div>`;}
function choice(label,value,field,selected){return `<button class="choice ${selected===value?"selected":""}" data-choice="${html(field)}" data-value="${html(value)}" aria-pressed="${selected===value}"><span class="choice-mark">${selected===value?icon("check"):""}</span><span>${label}</span></button>`;}
function journeyShell(inner){return `${stepTop()}${inner}</section>`;}
function present(){const v=cloudJourney;return resolveUserPresentation(userEdit?{schema:"everbliss-user-config-v1",schemaVersion:3,values:pendingUserValues}:overrides,v?{"j01.concernChoices":v.concerns,"scenario.sourcesLead":v.sourcesLead,"scenario.reflectionLead":v.reflectionLead,"scenario.importanceLead":v.importanceLead,"oala.benefitsLead":v.benefitsLead}:{});}
function presentationText(path,value){const safe=html(value);return userEdit&&userEditing&&!previewMode?`<span class="editable" contenteditable="true" role="textbox" aria-label="編輯呈現文字" data-presentation-edit="${html(path)}">${safe}</span>`:safe;}
function renderHome(){const p=present();return `<section class="hero"><div class="eyebrow">EverBliss · 退休現金流規劃</div><h1>${presentationText("home.heroTitle",p["home.heroTitle"])}</h1><p>${presentationText("home.heroSupport",p["home.heroSupport"])}</p><span class="longevity">${icon("clock")}　活得更長，現金會不會愈用愈少？</span></section><div class="section-head"><div><h2>由你想了解的開始</h2><p>用幾個簡單步驟，先看清楚自己的退休現金流。</p></div></div><div class="home-grid"><a class="action-card primary home-card-retirement" href="#journey" data-action="start"><span class="glyph">${icon("launch")}</span><span><strong>退休後現金流規劃</strong><small>看看每月需要補充多少收入，以及開始時間和流動資金怎樣配合。</small></span><span class="go">${icon("next")}</span></a><a class="action-card home-card-oala" href="#oala" data-action="page" data-page="oalaPitch"><span class="glyph">${icon("home")}</span><span><strong>長者生活津貼</strong><small>先了解社署要求，再估算最低年金安排和資產可維持年期。</small></span><span class="go">${icon("next")}</span></a><a class="action-card home-card-features" href="#features" data-action="page" data-page="features"><span class="glyph">${icon("spark")}</span><span><strong>計劃特點</strong><small>按你關心的內容，分開了解健康、照顧、家庭和服務安排。</small></span><span class="go">${icon("next")}</span></a></div><p class="home-note">${presentationText("home.note",p["home.note"])}</p>`;}
function getOalaIssueAge(){const age=Number(state.oala?.age);return Number.isInteger(age)&&age>=65&&age<=75?age:NaN;}
function renderJourneyOalaPreface(){const o=state.oala||{};return `<div class="panel integrated-oala-panel"><h2>會否考慮申請政府長者生活津貼？</h2><div class="choice-grid" role="group" aria-label="會否考慮申請政府長者生活津貼"><button type="button" class="choice ${o.includedInJourney===true?'selected':''}" data-oala-intent="yes" aria-pressed="${o.includedInJourney===true}">會，想了解長者生活津貼</button><button type="button" class="choice ${o.includedInJourney===false?'selected':''}" data-oala-intent="no" aria-pressed="${o.includedInJourney===false}">唔會，只做退休現金流規劃</button></div>${o.includedInJourney===true?`<div class="panel oala-limits"><h2>社署財務限額</h2><div class="oala-limit-grid">${[['單身',oalaData.single],['夫婦',oalaData.couple]].map(([title,limits])=>`<div><h3>${title}</h3><p>每月入息限額 <strong>${hkd(limits.incomeLimit)}</strong></p><p>資產限額 <strong>${hkd(limits.assetLimit)}</strong></p></div>`).join('')}<div><h3>每位合資格人士每月津貼</h3><strong>${hkd(oalaData.monthlyBenefit)}</strong></div></div><small>限額由 ${oalaData.effectiveDate} 起生效。</small></div>${oalaNotes()}<div class="panel"><h2>目前財務狀況</h2><p>請按社署資產及入息定義填寫；退休資產總額未必等於可評估資產。</p><div class="field-grid"><div class="field"><label for="oala-age">長者生活津貼分析年齡</label><input id="oala-age" data-oala="age" type="number" min="65" max="75" step="1" value="${html(o.age??65)}"><span class="field-hint">長者生活津貼年齡獨立於退休現金流年齡；此年金情境支援65至75歲。</span></div><div class="field full"><label for="oala-household">身份</label><select id="oala-household" data-oala="household"><option value="single" ${o.household!=='couple'?'selected':''}>單身人士</option><option value="couple" ${o.household==='couple'?'selected':''}>夫婦</option></select></div>${oalaField('currentAssets','目前可評估資產（HKD）',o.currentAssets)}${oalaField('currentMonthlyIncome','目前可評估每月入息（HKD）',o.currentMonthlyIncome)}</div><p>請排除豁免的家人或親友金錢援助；未用而累積的現金或儲蓄須計入資產。</p><small>以下會與退休現金流使用同一份年金保費。只進行初步財務比較，並不保證符合所有申請條件或獲批。</small></div>`:''}</div>`;}
const incomeSources = ["租金收入", "銀行定期", "收息股票／基金", "儲蓄／強積金"];
function applyCloudJourney(next){
  const oldConcerns=present()["j01.concernChoices"];
  const oldSources=cloudJourney?.incomeSources||incomeSources;
  cloudJourney=next;
  stepOrder.splice(0,stepOrder.length,...next.retirementRouting);
  const newConcerns=present()["j01.concernChoices"];
  const remap=(items,oldLabels,newLabels)=>Array.isArray(items)?items.map(value=>{if(newLabels.includes(value))return value;const i=oldLabels.indexOf(value);return i>=0&&newLabels[i]?newLabels[i]:value;}):[];
  state.concerns=remap(state.concerns,oldConcerns,newConcerns);
  state.incomeSources=remap(state.incomeSources,oldSources,next.incomeSources);
  state.concern=state.concerns[0]||null;
}

function multiChoice(label, value, field, selected, imageIndex){const checked=selected.includes(value);return `<button type="button" class="choice scenario-choice ${checked?'selected':''}" data-multi-choice="${field}" data-value="${html(value)}" aria-pressed="${checked}"><span class="scenario-image scene-${imageIndex}" aria-hidden="true"></span><span class="choice-label"><span class="choice-mark">${checked?icon("check"):""}</span><span>${label}</span></span></button>`;}
function renderConcern(){const p=present();const choices=p["j01.concernChoices"];return journeyShell(cardStart("退休現金流規劃",html(cloudJourney?.concernTitle||stepTitles.concern),presentationText("j01.lead",p["j01.lead"]))+`<div class="choice-grid scenario-choices">${choices.map((c,i)=>multiChoice(userEdit&&userEditing&&!previewMode?`<span contenteditable="true" class="editable" data-user-list-item="j01.concernChoices" data-list-index="${i}">${html(c)}</span>`:html(c),c,"concerns",state.concerns||[],cloudJourney?.concernScenes[i]??i)).join("")}</div>${renderConcernOrderEditor(choices)}${nextButton("繼續")}`);}
function renderSources(){return journeyShell(cardStart("退休收入", html(cloudJourney?.sourcesTitle||"退休後，你打算如何維持每月收入？"), presentationText("scenario.sourcesLead",present()["scenario.sourcesLead"]))+`<div class="choice-grid scenario-choices">${(cloudJourney?.incomeSources||incomeSources).map((c,i)=>multiChoice(html(c),c,"incomeSources",state.incomeSources||[],cloudJourney?.incomeScenes[i]??i+4)).join("")}</div>${nextButton("繼續")}`);}
function renderReflection(){const questions={"租金收入":"如果物業暫時空置或需要維修，租金收入會有甚麼變化？","銀行定期":"定期到期後，續期息率改變會怎樣影響收入？","收息股票／基金":"如果市場波動或派息改變，會如何影響每月安排？","儲蓄／強積金":"如果逐步提取儲蓄或強積金，資產可以支持生活多久？"};if(cloudJourney)cloudJourney.incomeSources.forEach((source,i)=>questions[source]=cloudJourney.questions[i]);const selected=(state.incomeSources||[]).filter(x=>questions[x]);const concern=(state.concerns||[]);return journeyShell(cardStart("一起想一想",html(cloudJourney?.reflectionTitle||"現有安排能否支持你的退休生活？"),presentationText("scenario.reflectionLead",present()["scenario.reflectionLead"]))+
  `<div class="reflection-prompts">${selected.map(x=>`<p class="reflection-question"><strong>${html(x)}</strong>　${html(questions[x])}</p>`).join("")||'<p class="reflection-question">你希望退休後的收入及資產，如何配合日常生活？</p>'}
  <p class="reflection-concern">${concern.length?`你關心嘅：${html(concern.join("、"))}。 `:""}如果現有安排未能持續支持生活，退休後嘅差額可以點樣補足？</p></div>${nextButton("繼續")}`);}

function renderImportance(){return journeyShell(cardStart("想像退休生活",html(cloudJourney?.importanceTitle||"每月穩定現金流，對你有多重要？"),presentationText("scenario.importanceLead",present()["scenario.importanceLead"]))+
  `<div class="importance-layout"><div class="scenario-hero scene-${cloudJourney?.heroScene??8}" role="img" aria-label="退休人士享受戶外生活"></div>
  <div class="choice-grid">${(cloudJourney?.importanceChoices||["非常重要","有一定幫助","想再了解"]).map(c=>choice(html(c),c,"incomeImportance",state.incomeImportance)).join("")}</div></div>${nextButton("繼續")}`);}

function renderConcernOrderEditor(choices){if(!userEdit||!userEditing||previewMode)return "";return '<div class="inline-config-controls" aria-label="關注選項次序">'+choices.map((_,i)=>'<span>選項'+(i+1)+' <button class="tiny-button" data-list-move="up" data-list-index="'+i+'" '+(i===0?'disabled':'')+'>上移</button><button class="tiny-button" data-list-move="down" data-list-index="'+i+'" '+(i===choices.length-1?'disabled':'')+'>下移</button></span>').join('')+'</div>';}

function ageContext(){return n(state.issueAge)<60?"先想像將來人工停咗，累積嗰筆退休金幾時開始代替人工。":"如果手上已經有一筆退休金，可以先想每月攞幾多，同時保留幾多流動資金。";}
function renderIncome(){const p=present();return journeyShell(cardStart("每月需要",stepTitles.income,`${ageContext()} ${presentationText("j02.explanation",p["j02.explanation"])}`)+`<div class="field-grid"><div class="field"><label for="issueAge">目前年齡</label><input id="issueAge" data-field="issueAge" type="number" min="50" max="75" value="${html(state.issueAge)}"><span class="field-hint">方便配合退休前或已退休的說明。</span></div>${numberField("desiredMonthlySpending","希望每月生活費",state.desiredMonthlySpending,presentationText("j02.spendingHelper",p["j02.spendingHelper"]))}${numberField("existingStableIncome","已有穩定每月收入",state.existingStableIncome,presentationText("j02.existingIncomeHelper",p["j02.existingIncomeHelper"]))}</div><div class="callout form-note">${presentationText("j02.gapLabel",p["j02.gapLabel"])}<strong id="retirement-gap-value">${hkd(retirementGap(state.desiredMonthlySpending,state.existingStableIncome))}</strong></div>${nextButton()}`);}
function currentReserveSummary(){return reserveSummary({mode:state.liquidReserveMode,totalAssets:state.totalRetirementAssets,desiredMonthlySpending:state.desiredMonthlySpending,reserveAmount:state.liquidReserve,reserveMonths:state.liquidReserveMonths,reserveYears:state.liquidReserveYears,unknown:state.liquidReserveUnknown});}
function renderLiquidity(){const reserve=currentReserveSummary();return journeyShell(cardStart("退休資產安排",stepTitles.liquidity,"")+`<div class="field-grid">${numberField("totalRetirementAssets","目前退休資產總額（HKD）",state.totalRetirementAssets)}</div><div class="retirement-asset-cards"><div class="panel"><h2>保留流動現金</h2><ul><li>醫療費用</li><li>旅遊費用</li><li>娛樂消費</li><li>突發開支</li></ul>${numberField("liquidReserve","希望保留金額（HKD）",state.liquidReserve)}${state.liquidReserveNeedsReview?"<p>請重新輸入希望保留的金額。</p>":""}</div><div class="panel"><h2>建立每月長糧</h2><ul><li>每月持續收入</li><li>應付日常生活</li><li>終身收入安排</li><li>減輕長壽壓力</li></ul><p>如果可以建立一份終身長糧，你理想每個月想收到幾多錢？</p>${numberField("journeyDesiredPensionHkd","理想每月收入（HKD）",state.journeyDesiredPensionHkd)}</div></div><div class="callout form-note">可考慮作退休收入安排的資產：<strong id="liquidity-available-value">${!state.liquidReserveNeedsReview&&n(state.totalRetirementAssets)>=0&&n(state.liquidReserve)>=0&&reserve.known&&reserve.reserve<=n(state.totalRetirementAssets)?hkd(reserve.available):"請檢查金額"}</strong></div>${nextButton()}`);}

function renderPremiumFeatureHints(premiumHkd=state.premiumHkd){
 const x=premiumFeatureEligibility(premiumHkd,getDisplayFxRate());
 if(!x.valid)return '<small>未有可驗證的保費及官方匯率設定，暫不顯示服務資格提示。</small>';
 const source='<a href="https://www.aia.com.hk/content/dam/hk-wise/pdf/products/individuals/zh-hk/everbliss-annuity-insurance-plan/EverBlissAnnuityInsurancePlan_tc.pdf.coredownload.inline.pdf" target="_blank" rel="noopener noreferrer">AIA 官方產品簡介</a>';
 const basic='<p><strong>計劃特點：</strong>每月入息、入息調配選項、預支入息利益、額外入息利益及自主樂齡健康服務；各特點按其個別適用條件生效。</p>';
 const service=x.highTier
  ?'<p><strong>已達高階服務保費門檻：</strong>整付保費達 US$250,000 或以上。合資格保單的合資格受保人可獲自主樂齡健康服務高階升級，包括健康評估及指導額外20節，連基本5節合共25節。</p>'
  :'<p><strong>一般服務級別：</strong>整付保費未達 US$250,000 高階門檻；合資格保單的合資格受保人可按一般級別使用健康評估及指導基本5節服務。</p>';
 return basic+service+'<small>保費達標只確認保費門檻，不等於服務已批核；須符合保單、受保人、地域及當時服務資格，部分退保後級別可改變。服務屬非合約增值服務，供應及資格以 AIA 官方條款為準。來源：'+source+'。</small>';
}
function renderIntegratedOalaRange(){if(!state.oala?.includedInJourney)return '';if(!Number.isFinite(getOalaIssueAge()))return '<small>請先於前設填寫65至75歲的長者生活津貼分析年齡。</small>';const o=state.oala;const r=idealPremiumRange({household:o.household,assets:o.currentAssets,income:o.currentMonthlyIncome,issueAge:getOalaIssueAge(),gender:state.gender,mode:state.accumulation,policyYear:state.accumulation==='deferred'?6:1,fx:getDisplayFxRate()});return r.available?`<p>理想年金保費參考：${hkd(r.min)} – ${hkd(r.max)}</p><button class="button secondary" type="button" data-action="use-integrated-ideal">採用最低可行保費 ${hkd(r.suggested)}</button><small>此範圍只根據社署財務限額及本計劃可試算保費計算；不代表津貼申請獲批。</small>`:'<small>填妥可評估資產及入息後，系統會顯示可行保費範圍（如有）。</small>';}
function renderIntegratedOalaInputs(){const o=state.oala||{};if(o.includedInJourney!==true)return '';return `<div class="panel integrated-oala-panel"><h2>長者生活津貼 · 建議年金安排</h2><p>已沿用前設填寫的社署可評估資產、每月入息及身份；毋須重複填寫，亦毋須再次輸入年金保費。</p><div class="field"><label for="integrated-oala-mode">安排方式</label><select id="integrated-oala-mode" data-integrated-oala-mode><option value="manual" ${o.arrangementMode!=='ideal'?'selected':''}>手動輸入保費</option><option value="ideal" ${o.arrangementMode==='ideal'?'selected':''}>理想年金安排</option></select></div>${o.arrangementMode==='ideal'?`<div id="integrated-oala-range">${renderIntegratedOalaRange()}</div>`:'<small>以以上輸入的年金保費，計算長者生活津貼投保前後財務比較。</small>'}<small>財務試算僅供參考，最終資格由社署按所有申請條件及當時規定審批。</small></div>`;}
function retirementTargetEstimate(){return premiumForGuaranteedMonthlyIncome({monthlyIncomeHkd:state.desiredLifetimeMonthlyHkd,issueAge:state.issueAge,gender:state.gender,mode:state.accumulation,hkdPerUsd:getDisplayFxRate()});}
function renderRetirementPremiumBadge(amount){const check=premiumFeatureEligibility(amount,getDisplayFxRate());return check.valid&&check.highTier?'<span class="premium-service-badge">✓ 已達標　可享用健康增值服務</span>':'';}
function renderRetirementPlanPreview(){
 const mode=state.planCalculationMode==='income'?'income':'premium';
 if(mode==='income'){
  const r=retirementTargetEstimate();
  if(!r.available){const msg=r.reason==='ABOVE_MAXIMUM'?'目標收入高於目前可試算保費上限。':r.reason==='FX_UNAVAILABLE'?'匯率資料未能使用。':r.reason==='RATE_UNAVAILABLE'?'此年齡或開始方式尚未有可計算的保證收入資料。':'輸入目標每月長糧後，就會計算所需保費。';return '<p>'+msg+'</p>';}
  return '<p>需要投入保費：約 <strong>'+hkd(r.premiumHkd)+'</strong> '+renderRetirementPremiumBadge(r.premiumHkd)+'</p>'+ (r.premiumHkd>currentReserveSummary().available?'<p>比可用退休資產多 '+hkd(r.premiumHkd-currentReserveSummary().available)+'</p>':'') +'<p>對應保證每月長糧：約 <strong>'+hkd(r.guaranteedMonthlyHkd)+'</strong></p>'+ (r.minimumApplied?'<p>目標低於產品最低保費可提供的保證收入，已採用最低保費。</p>':'')+'<small>按官方保證年收入率反推，不包括非保證額外收入；實際金額以正式建議書為準。</small>';
 }
 const calc=getCalc();
 return calc.available?'<p>投入保費：<strong>'+hkd(state.premiumHkd)+'</strong> '+renderRetirementPremiumBadge(state.premiumHkd)+'</p><p>預計保證每月長糧：<strong>'+formatOutcomeAmount(calc.guaranteedMonthly,getDisplayFxRate()).amount+'</strong></p><small>保證入息按計劃開始方式支付；延期安排首五年不派發年金。</small>':'<p>輸入符合產品範圍的保費後顯示保證每月收入。</p>';
}
function renderPlan(){
 const p=present(), reverse=state.planCalculationMode==='income';
 return journeyShell(cardStart("每月長糧點樣安排",stepTitles.plan,"希望每月有幾多長糧，可以按保費計算；亦可以輸入目標長糧，反推所需保費。")+ `<div class="field-grid"><div class="field"><label for="issueAge">投保年齡</label><input id="issueAge" data-field="issueAge" type="number" min="50" max="75" value="${html(state.issueAge)}"><span class="field-hint">年齡支援50至75歲。</span></div><div class="field"><label for="gender">性別</label><select id="gender" data-field="gender"><option value="F" ${state.gender==="F"?"selected":""}>女</option><option value="M" ${state.gender==="M"?"selected":""}>男</option></select></div></div><div class="field full"><label>你想用邊種方法計算每月長糧？</label><div class="choice-grid two-way-methods"><button class="choice ${!reverse?'selected':''}" type="button" data-plan-calculation="premium" aria-pressed="${!reverse}">按投入保費計算</button><button class="choice ${reverse?'selected':''}" type="button" data-plan-calculation="income" aria-pressed="${reverse}">按期望每月長糧計算保費</button></div></div><div class="field-grid">${reverse?numberField("desiredLifetimeMonthlyHkd","期望每月終身長糧（HKD）",state.desiredLifetimeMonthlyHkd,"以保證每月年金為目標，不包含非保證收入。"):numberField("premiumHkd",presentationText("j06.premiumLabel",p["j06.premiumLabel"]),state.premiumHkd,"輸入港元保費，了解保證每月長糧。")}</div><div id="retirement-plan-preview" class="form-note" aria-live="polite">${renderRetirementPlanPreview()}</div><div class="form-note">開始方式：${state.accumulation==="immediate"?"即期":"5年延期"}。</div>${nextButton("查看情境")}`);
}
function getDisplayFxRate(){return Number.isFinite(Number(runtimeHkdPerUsd))&&Number(runtimeHkdPerUsd)>0?Number(runtimeHkdPerUsd):null;}
function getPremiumValidation(){return validatePlanPremiumHkd(state.premiumHkd,getDisplayFxRate());}
function getCalc(){const validation=getPremiumValidation();if(!validation.valid)return {available:false,reason:validation.reason==="FX_UNAVAILABLE"?"FX_UNAVAILABLE":"PREMIUM_OUT_OF_RANGE"};const result=calculateOutcome({issueAge:n(state.issueAge),gender:state.gender,mode:state.accumulation,premiumUsd:validation.premiumUsd});if(!result.available)return result;return {...result,premiumUsd:validation.premiumUsd,sourceType:result.incomeSourceType,ageSourceType:result.incomeSourceType,ageSourceAges:result.incomeSourceAges,guaranteedMonthly:result.guaranteedMonthly,nonGuaranteedMonthly:result.nonGuaranteedMonthly,displayedMonthlyTotalYear8Plus:result.displayedMonthlyTotalYear8Plus,disclosures:["額外收入並非保證，實際金額可能較高、較低，甚至為零。"]};}
function getCurrentOutcome(){const calc=getCalc();if(!calc.available)return null;return calculateOutcome({issueAge:n(state.issueAge),gender:state.gender,mode:state.accumulation,premiumUsd:calc.premiumUsd});}
function formatRunway(result, horizonMonths){if(!result?.available)return '資料未完整或利率超出0–50%範圍';if(result.noShortfall)return '每月收入已足夠支付生活費，暫毋須動用資產';if(!result.exhausted)return `至100歲仍未耗盡（投影${Math.round(horizonMonths/12)}年）`;const months=result.months;return `約${Math.floor(months/12)}年${Math.round(months%12)}個月`;}
function runwayAfterDepletionMessage(result,monthlyGap,startAge){
 if(!result?.available)return '請檢查輸入資料，先確認現有資產可維持年期。';
 if(result.noShortfall)return '目前已有穩定收入足以支付假設的每月生活費，暫毋須動用這筆資產；仍要考慮日後支出、收入及利率變化。';
 if(!result.exhausted)return '按目前假設，計算至100歲仍未耗盡資產；這不代表資產或收入永久充足。';
 const attained=Math.floor(Number(startAge)+result.months/12);
 return `按目前假設，約${attained}歲時資產可能用盡；之後如果沒有其他收入，每月仍需補足約${hkd(monthlyGap)}生活費。可以先考慮預留流動資金及建立持續現金流，而非假設生活費會自動消失。`;
}
function renderAssetRunwayComparison(includeAnnuity=true){
 const issueAge=Number(state.issueAge),assets=Number(state.totalRetirementAssets),expenses=Number(state.desiredMonthlySpending),stable=Number(state.existingStableIncome),annualRate=Number(state.bankAnnualInterestPct??0);
 const maxMonths=12*(100-issueAge);
 if(!Number.isInteger(issueAge)||issueAge<50||issueAge>75||!Number.isFinite(assets)||assets<0||!Number.isFinite(expenses)||expenses<=0||!Number.isFinite(stable)||stable<0)return '<div class="panel"><h3>資產可維持多久？</h3><p>輸入有效的現有資產、每月生活費及其他穩定收入後顯示試算。</p></div>';
 const bank=simulateAssetRunway({assets,monthlySpending:expenses,otherMonthlyIncome:stable,annualInterestPercent:annualRate,maxMonths});
 const policy=getCurrentOutcome(),fx=getDisplayFxRate(),guaranteed=guaranteedAnnuityMonthlySchedule(policy,fx);
 const premium=Number(state.premiumHkd);
 const validAnnuity=includeAnnuity&&guaranteed&&Number.isFinite(premium)&&premium>=0&&premium<=assets;
 const annuity=validAnnuity?simulateAssetRunway({assets:assets-premium,monthlySpending:expenses,otherMonthlyIncome:stable,annualInterestPercent:annualRate,policyMonthlyIncome:guaranteed,maxMonths}):null;
 const fmt=months=>formatRunway(months,maxMonths);
 const monthlyGap=Math.max(0,expenses-stable);
 const depletionMessage=runwayAfterDepletionMessage(bank,monthlyGap,issueAge);

 return `<section class="panel asset-runway-comparison"><h3>現有資產可維持多久？</h3><p><strong>如果有一日用完，之後靠咩生活？</strong></p><p>按每月支出 ${hkd(expenses)}、已有穩定收入 ${hkd(stable)}、銀行年利率 ${html(annualRate)}% 假設計算。</p><div class="oala-comparison"><div class="panel"><h3>只靠現有資產＋銀行利息</h3><strong>${fmt(bank)}</strong><p>起始銀行資產 ${hkd(assets)}</p></div>${includeAnnuity?`<div class="panel"><h3>安排 EverBliss 年金後</h3><strong>${annuity?fmt(annuity):'未有有效年金情境'}</strong><p>${annuity?`可用銀行資產 ${hkd(assets-premium)}；每年按保證年金收入抵銷部分生活支出。`:'年金保費不可超過現有資產，亦需有效的保單情境及匯率。'}</p></div>`:''}</div><div class="callout form-note" aria-live="polite"><strong>如果呢筆資產用完，咁點算？</strong><p>${depletionMessage}</p>${includeAnnuity&&annuity?.available?`<p><strong>年金安排後：</strong>${annuity.exhausted?`銀行資產仍可能於約${Math.floor(issueAge+annuity.months/12)}歲用完；但保證年金收入在保單有效及支付期內仍可按條款繼續發放。若年金及其他收入少於生活費，餘下差額仍須另外安排。`:annuity.noShortfall?'保證年金與已有收入在這個假設下足夠支付生活費，銀行資產暫不需要用作補貼。':'比較期內銀行資產未耗盡，但仍須留意通脹及利率變化。'}</p>`:''}</div><small>此為名義現金流對比：銀行年利率維持固定、按月複利，月底提取不足支出的金額；未計通脹、稅費或利率變化。年金只使用保證每月入息，不計非保證收入、退保或身故價值；最長只模擬至100歲。結果並非銀行利率或資產年期保證。</small></section>`;
}
function resultPhase(policyYear){if(state.accumulation==="deferred"&&policyYear<=5)return "暫未開始每月收入";if(state.accumulation==="deferred"&&policyYear<=7)return "每月收入";if(state.accumulation==="immediate"&&policyYear<=7)return "每月收入";if(policyYear>=8)return "每月收入 + 額外每月收入";return "每月收入";}
function renderJourneyOalaComparison(){if(!state.oala?.includedInJourney)return '';if(!Number.isFinite(getOalaIssueAge()))return '<section class="panel"><h2>長者生活津貼 · 財務比較</h2><p>請於前設填寫65至75歲的長者生活津貼分析年齡。</p></section>';const o=state.oala;const requestedYear=state.selectedPolicyYearTouched?state.selectedPolicyYear:(state.accumulation==='deferred'?6:1);const year=Math.min(requestedYear,100-getOalaIssueAge());const adjustedYear=year!==requestedYear;const r=assessment({household:o.household,assets:o.currentAssets,income:o.currentMonthlyIncome,premium:state.premiumHkd,issueAge:getOalaIssueAge(),gender:state.gender,mode:state.accumulation,policyYear:year,fx:getDisplayFxRate()});return `<section class="panel journey-oala-results"><h2>長者生活津貼 · 財務比較</h2><p>長者生活津貼年金情境：${getOalaIssueAge()}歲開始 · 第${year}保單年度；退休現金流獨立按${html(state.issueAge)}歲計算。</p>${adjustedYear?`<p class="form-note">退休規劃選擇第${requestedYear}年，已超出長者生活津貼年齡的可支援年期；此處顯示最後可用的第${year}年，兩者並非同一年齡或相同保單情境。</p>`:""}<p class="oala-assumption-note"><small>* 本模擬預設 EverBliss 符合社署相關年金資產處理規定，僅供參考；長者生活津貼的最終申請資格及批核結果以社署決定為準。</small></p>${!r.outcome?'<p>請返回保費安排頁，完成可評估資產、入息及有效保費資料。</p>':''}<div class="oala-comparison">${oalaCard('沒有安排',r.before)}<span class="oala-arrow" aria-hidden="true">→</span>${oalaCard('投保年金後',r.after,allowanceIllustration(r))}</div></section>`;}
function resultCardStart(lead){
  return `<section class="step-card"><div class="eyebrow">每年退休安排</div>
    <div class="result-title-row"><h1>${stepTitles.result}</h1>
    <div class="result-mode" role="group" aria-label="年金開始時間">
      <button type="button" class="segment ${state.accumulation==="immediate"?"active":""}" data-result-mode="immediate" aria-pressed="${state.accumulation==="immediate"}">即期</button>
      <button type="button" class="segment ${state.accumulation==="deferred"?"active":""}" data-result-mode="deferred" aria-pressed="${state.accumulation==="deferred"}">5年後</button>
    </div></div><p class="lead">${lead}</p>`;
}
function selectResultMode(mode){
  if(!["immediate","deferred"].includes(mode))return false;
  state.accumulation=mode;
  state.selectedPolicyYear=mode==="deferred"?6:1;
  state.selectedPolicyYearTouched=false;
  return true;
}
function renderResult(){
  const outcome=getCurrentOutcome();
  if(!outcome)return journeyShell(cardStart("情境結果",stepTitles.result,"目前未能完成這個情境。")+renderUnavailable(getCalc().reason));
  const years=outcome.schedule;const selectedYear=Math.min(Math.max(1,n(state.selectedPolicyYear)||1),years.length);const row=years[selectedYear-1];const view=state.selectedOutcomeView||"income";const fx=getDisplayFxRate();
  const income=view==="income";const raw=income?row.annualDisplayedIncome:view==="surrender"?row.surrenderValue:row.deathBenefit;const amount=raw===null?"暫未提供":formatOutcomeAmount(raw,fx).amount;const monthly=formatOutcomeAmount(row.annualDisplayedIncome/12,fx).amount;const annual=formatOutcomeAmount(row.annualDisplayedIncome,fx).amount;
  const p=present();const primary=income?`${monthly} ${presentationText("j07.monthlyLabel",p["j07.monthlyLabel"])}`:amount;const secondary=income?`${presentationText("j07.annualLabel",p["j07.annualLabel"])} ${annual}`:"";
  const phase=income?resultPhase(row.policyYear):view==="surrender"?"退保價值":"身故賠償";
  return journeyShell(resultCardStart(presentationText("j07.explanation",p["j07.explanation"]))+
    `<div class="segmented" role="tablist" aria-label="結果類別">${[["income",p["j07.incomeTab"]],["surrender",p["j07.surrenderTab"]],["death",p["j07.deathTab"]]].map(([v,t])=>`<button class="segment ${view===v?"active":""}" role="tab" aria-selected="${view===v}" data-outcome="${v}">${html(t)}</button>`).join("")}</div>`+
    `<div class="outcome-slider-wrap"><div class="outcome-age"><strong data-result-age>${row.attainedAge}歲</strong><span data-result-policy-year>第${row.policyYear}保單年度</span></div><div class="age-tiles" role="group" aria-label="選擇年齡及保單年度">${years.map(item=>`<button type="button" class="age-tile ${item.policyYear===selectedYear?"selected":""}" data-year="${item.policyYear}" aria-pressed="${item.policyYear===selectedYear}"><strong>${item.attainedAge}歲</strong><span>第${item.policyYear}年</span></button>`).join("")}</div></div>`+
    `<div class="result-hero outcome-card"><div class="income-primary"><div class="label" data-result-phase>${phase}</div><div class="result-amount" data-result-primary>${primary}</div><div class="result-caption" data-result-secondary>${secondary}</div></div>${income?`<div class="income-cumulative"><span>至${row.attainedAge}歲累計已領取</span><strong>${formatOutcomeAmount(cumulativeScheduledIncome(years,selectedYear),fx).amount}</strong></div>`:""}</div>`+
    renderAnnuityComparison(outcome,row,selectedYear,fx)+`<div class="button-row"><button class="button secondary" data-action="back">返回修改</button><button class="button" data-action="summary">一鍵客戶總結 →</button></div>`);
}

function renderAnnuityComparison(outcome,row,year,fx){
  if(!isHKComparisonEligible(state.issueAge))return "";
  const format=value=>value==null?"暫無官方數據":formatOutcomeAmount(value,fx).amount;
  const hk=compareHKAnnuity(hkAnnuityRates,{issueAge:state.issueAge,gender:state.gender,premiumHkd:state.premiumHkd,policyYear:year});
  const missing=hk.status==='INELIGIBLE'?"不適用":"暫無官方數據";
  const income=hk.monthly??null, cumulative=hk.cumulative??null;
  const death=hk.death==null?missing:hkd(hk.death);
  const rows=[["每月收入",income==null?missing:hkd(income),format(row.annualDisplayedIncome/12)],["累積收入",cumulative==null?missing:hkd(cumulative),format(cumulativeScheduledIncome(outcome.schedule,year))],["身故賠償",death,format(row.deathBenefit)]];
  return `<details class="annuity-comparison" data-comparison ${comparisonOpen?"open":""}><summary>年金對比</summary><div class="comparison-table"><table><thead><tr><th>比較項目</th><th>香港年金</th><th>AIA 優悅年金</th></tr></thead><tbody>${rows.map(([label,hk,aia])=>`<tr><th scope="row">${label}</th><td>${hk}</td><td>${aia}</td></tr>`).join("")}</tbody></table></div><p>香港年金身故金額為簡化估算，實際賠償以官方保單條款為準。</p><a href="https://www.hkmca.hk/" target="_blank" rel="noopener noreferrer">香港年金官方網站 ↗</a></details>`;
}

function renderConcept(){const p=present();return journeyShell(cardStart("退休收入點樣安排",stepTitles.concept,presentationText("j04.explanation",p["j04.explanation"]))+`<div class="concept-grid"><div class="concept-box"><strong>${presentationText("j04.beforeLabel",p["j04.beforeLabel"])}</strong><span>多年儲蓄 → 累積資產</span></div><div class="concept-arrow" aria-hidden="true">→</div><div class="concept-box accent"><strong>${presentationText("j04.afterLabel",p["j04.afterLabel"])}</strong><span>部分資產 → 每月現金流／長糧</span></div></div>${nextButton()}`);}
function renderTiming(){const p=present();return journeyShell(cardStart("開始時間",stepTitles.timing,presentationText("j05.explanation",p["j05.explanation"]))+`<div class="choice-grid">${choice(presentationText("j05.immediateLabel",p["j05.immediateLabel"]),"immediate","accumulation",state.accumulation)}${choice(presentationText("j05.deferredLabel",p["j05.deferredLabel"]),"deferred","accumulation",state.accumulation)}</div><div class="form-note">${presentationText("j05.helper",p["j05.helper"])}</div><div class="button-row"><span></span><button class="button" data-action="next">繼續 →</button></div>`);}
function customerSummaryData(){
  const p=present(), reserve=currentReserveSummary(), calc=getCalc();
  const flows=summaryCashflows(calc,getDisplayFxRate());
  const rows=[
    [p["j08.concernLabel"],(state.concerns||[]).join("、")||state.concern||"尚未選擇"],
    [p["j08.gapLabel"],n(state.desiredMonthlySpending)>0?hkd(retirementGap(state.desiredMonthlySpending,state.existingStableIncome)):"未提供生活費"],
    [p["j08.assetsLabel"],hkd(n(state.totalRetirementAssets))],
    [p["j08.reserveLabel"],reserve.known?hkd(reserve.reserve):"待定"],
    [p["j08.availableLabel"],reserve.known?hkd(reserve.available):"待定"],
    ["投入年金保費",calc.available?hkd(state.premiumHkd):"尚未完成試算"],
    [p["j08.timingLabel"],state.accumulation==="immediate"?"現在開始":"5年後開始"],
    ...cashflowRows(flows)
  ];
  return {rows,flows,title:"退休現金流總結"};
}
function renderSummary(){
  const data=customerSummaryData();
  return `<div class="journey-top"><button class="back-button" data-action="back">${icon("back")} 返回</button><span class="progress-text">${stepOrder.length} / ${stepOrder.length}</span></div>
    <section class="step-card"><div class="eyebrow">退休現金流 · 客戶總結</div><h1>${data.title}</h1>
    <p class="lead">${presentationText("j08.lead",present()["j08.lead"])}</p>
    <div class="panel"><ul class="summary-list customer-summary">${data.rows.map(([label,value])=>`<li><span>${html(label)}</span><strong>${html(value)}</strong></li>`).join("")}</ul></div>
    <p class="summary-note" data-poster-status role="status"></p>
    <div class="button-row"><span></span><div class="summary-actions"><button class="button secondary" data-action="poster-download" disabled>下載 PNG</button><button class="button" data-action="poster-share" disabled>分享 PNG</button><button class="button secondary" data-action="home">完成</button></div></div></section>`;
}

// Prepare before the click so native sharing retains the user's activation on iOS.
async function prepareSummaryPoster(){
  preparedSummaryPoster=null;
  if(!["summary","oalaSummary"].includes(state.page))return;
  const share=root.querySelector('[data-action="poster-share"]');
  const download=root.querySelector('[data-action="poster-download"]');
  const status=root.querySelector("[data-poster-status]");
  const data=state.page==="oalaSummary"?oalaCustomerData():customerSummaryData();
  if(!share||!download||(!data?.flows&&!data?.highlights))return;
  try{
    const blob=await (state.page==="oalaSummary"?createOalaPoster(data):createRetirementPoster(data));
    if(!root.contains(share))return;
    preparedSummaryPoster=blob;
    share.disabled=false;download.disabled=false;
  }catch(error){
    if(root.contains(share)&&status)status.textContent="未能生成 PNG，請重新開啟總結再試。";
  }
}

function editToolbar(){if(!userEdit)return "";if(previewMode)return `<div class="editor-bar"><span class="editor-badge">User Edit · 預覽</span><div class="edit-tools"><button class="tiny-button" data-action="edit-again">返回編輯</button><button class="button" data-action="save-overrides">儲存本機設定</button></div></div>`;if(userEditing)return `<div class="editor-bar"><span class="editor-badge">User Edit · 編輯中</span><div class="edit-tools"><button class="tiny-button" data-action="preview">預覽</button><button class="tiny-button" data-action="reset-current-section">重設本頁</button><button class="tiny-button" data-action="reset-overrides">重設全部</button><button class="button" data-action="save-overrides">儲存本機設定</button></div></div>`;return `<div class="editor-bar user-saved-bar"><span class="editor-badge">User Edit · 已返回 Frontstage</span><button class="tiny-button" data-action="begin-edit">編輯呈現</button></div>`;}
function renderFeatureCards(p=present()){const items=["F01","F02","F03","F04"].filter(code=>(userEdit&&userEditing&&!previewMode)||p[`features.${code}.visible`]).sort((a,b)=>Number(p[`features.${a}.order`])-Number(p[`features.${b}.order`])).map(code=>{const target={F01:"health",F02:"care",F03:"advance",F04:"services"}[code];return `<div class="feature-edit-wrap"><a class="feature-card" href="#feature-${target}" data-action="page" data-page="${target}"><span class="number">${code}</span><h2>${presentationText(`features.${code}.title`,p[`features.${code}.title`])}</h2><p>${presentationText(`features.${code}.description`,p[`features.${code}.description`])}</p></a>${userEdit&&userEditing&&!previewMode?`<div class="inline-config-controls"><label><input type="checkbox" data-user-value="features.${code}.visible" ${p[`features.${code}.visible`]?"checked":""}>顯示</label><label>次序 <input type="number" min="1" max="4" data-user-value="features.${code}.order" value="${p[`features.${code}.order`]}"></label></div>`:""}</div>`;}).join("");return items;}
function renderFeatures(){const p=present();return `<div class="journey-top"><button class="back-button" data-action="home">${icon("back")} 返回首頁</button></div><section class="content-page"><div class="eyebrow">獨立了解 · 不打斷現金流規劃</div><h1>${presentationText("features.title",p["features.title"])}</h1><p class="lead">${presentationText("features.description",p["features.description"])}</p><div class="feature-grid">${renderFeatureCards(p)}</div></section>`;}
function featureHeader(code,title,desc){return `<div class="journey-top"><button class="back-button" data-action="page" data-page="features">${icon("back")} 返回計劃特點</button><span class="progress-text">${code}</span></div><section class="content-page"><div class="eyebrow">${code} · 計劃特點</div><h1>${title}</h1><p class="lead">${desc}</p>`;}
function featureReferenceImage(filename,alt){const src="./assets/aia/owner-reference/"+filename;return `<figure class="feature-reference-image"><button type="button" class="feature-reference-trigger" data-feature-image="${src}" data-feature-alt="${html(alt)}" aria-label="放大圖片：${html(alt)}"><img src="${src}" alt="${html(alt)}" loading="lazy" onerror="this.closest('figure').hidden=true"></button></figure>`;}
function renderHealth(){const calc=getCalc();return featureHeader("F01","健康額外收入","如符合指定健康情況，可按條款獲得額外收入。此頁以保證每月收入計算，沒有用保證加非保證總額作基數。")+`<div class="panel"><figure class="aia-figure"><img src="./assets/aia/monthly-income.webp" alt="友邦產品小冊子：保證、非保證及額外入息的組成" loading="lazy"><figcaption>來源：友邦《優悅年金保險計劃》產品小冊子；資料只供參考。</figcaption></figure><h2>指定健康情況</h2>${featureReferenceImage("health-extra-income.jpeg","健康額外收入與指定健康情況")}<p>保證每月入息按保單條款支付；非保證每月入息（如有）並非保證，金額可波動甚至為零。額外入息按支付時的保證每月入息計算。</p><p>阿茲海默症／不可逆轉器質性退化腦病，或柏金遜症；須於保單第5個週年日或之後確診，並符合條款及理賠要求。</p>${calc.available?`<div class="result-hero"><div class="label">情境下額外每月收入</div><div class="result-amount">${formatOutcomeAmount(calc.healthExtraMonthly,getDisplayFxRate()).amount}</div><div class="result-caption">按保證每月收入的50%計算；受保人在生時最長支付120個月，須符合資格、確診、審批及保單條款。</div></div>`:`<div class="alert">${renderUnavailable(calc.reason)}</div>`}<p>實際資格、起付時間及持續支付以條款與核准結果為準。</p></div></section>`;}
function renderCare(){return featureHeader("F02","指定收款人","如果日後自己唔方便處理每月收入，可以預先了解收款安排。")+`<div class="panel"><h2>指定收款人｜Income Transfer Option</h2><p>由第5個保單週年日起，若保單沒有未償還欠款，可申請在指定期間將每月收入直接支付予指定款項收款人，例如配偶或子女，並須符合適用年齡及資格規定。申請須經友邦批准，並受適用法律、當時規則、收款人資格及盡職審查要求約束。可按指定程序書面撤銷指示或更改收款人。</p>${featureReferenceImage("designated-recipient-option.jpeg","入息調配選項說明")}${featureReferenceImage("designated-recipient-eligibility.jpeg","指定收款人資格及可接受關係")}</div></section>`;}
function renderAdvance(){return featureHeader("F03","預支收入","預支原定保證收入，並非額外收入。")+`<div class="panel"><h2>預支收入｜Advance Income Benefit</h2><figure class="aia-figure"><img src="./assets/aia/advance-timeline.webp" alt="友邦小冊子的預支入息及原有支付時間示例" loading="lazy"><figcaption>來源：友邦《優悅年金保險計劃》產品小冊子；例子只供說明，並非個人試算。</figcaption></figure><p>預支是提早領取原有保證每月入息，會影響原有支付時間表，並非額外獎賞；須符合合資格事件及審批條件。</p><p>於收入期內發生符合資格的指定事件時，可按規則申請預支保證每月收入。官方產品頁列明，首5個保單週年前可申請最多12個月；第5個週年日起最多24個月；整個保單期最多預支24個月。</p><h3>合資格事件例子</h3><ul class="content-list"><li>子女或孫子女結婚</li><li>子女或孫子女入讀大學</li><li>孫子女出生</li><li>符合最低支出要求的家居裝修、維修或保養</li></ul><p>申請條件及行政規則以最新產品小冊子和保單條款為準。</p></div></section>`;}
function renderDeath(){const calc=getCalc();if(!calc.available)return featureHeader("","身故／家庭安排","一路收退休收入，如果之後離世，仲有幾多可以留俾家人？")+`<div class="panel alert">${renderUnavailable(calc.reason)}</div></section>`;const row=calc.schedule[9];return featureHeader("","身故／家庭安排","一路收退休收入，如果之後離世，仲有幾多可以留俾家人？")+`<div class="panel"><p>第10保單年度：${row?.attainedAge??"—"}歲</p>${row?.deathBenefit!==null?`<div class="result-hero"><div class="label">第10年身故賠償總額</div><div class="result-amount">${usd(row.deathBenefit)}</div></div><p>來源：${row.deathSourceType}${row.deathSourceAges?.length>1?`（${row.deathSourceAges.join("、")}歲官方錨點插值）`:""}。</p>`:`<div class="alert">資料包沒有足夠的同年齡、性別及開始方式官方曲線支持第10年身故賠償；不會由收入或退保價值推算。</div>`}<div class="disclosure">顯示單一總額；非保證部分如適用，實際金額可能較高、較低，甚至為零。</div></div></section>`;}
function renderServices(){return featureHeader("F04","樂齡健康服務","保單利益與非保單合約利益分開看；RetireSmart Health Service 屬非保單合約利益，供應及資格可能改變。")+`<div class="panel"><span class="data-status">非合約式增值服務 · 非保證</span><h2 style="margin-top:16px">RetireSmart Health Service</h2><p>三大健康重點：認知能力、視力及活動能力。</p>${featureReferenceImage("healthy-ageing-four-highlights.jpeg","自主樂齡健康服務資訊")}<p>服務分為預防及健康管理、健康評估及指導、持續健康支援。預防及健康管理只適用於合資格受保人；其餘兩部分可按條款由受保人及指定家庭成員使用。</p><p>健康評估及指導基本限額為5次；最多兩名符合資格的父母及／或配偶可共用該限額。符合保費準則的高階客戶可獲額外20次（合共25次）及升級服務。相關保單須有效、服務須仍然提供；詳情以官方條款為準。</p><p>官方資料描述服務包括專業指引、個人化健康篩查及持續健康支援，關注認知、視力及活動能力健康。服務適用於符合資格的受保人及／或獲提名家人，服務地區及安排受限制。</p><div class="disclosure">此服務不屬於保單合約條款及利益，並不保證提供。服務由指定獨立第三方服務供應商提供；超出免費額度或另購服務可能需直接向服務供應商付款。服務供應、資格、使用、安排及條款受相關小冊子限制；AIA可修訂、暫停或終止服務或更改條款，詳情以AIA當時資料為準。</div></div></section>`;}
function oalaNotes(){const topics=[['每月入息審查','工作收入、退休金及符合規定的固定年金收入須計入。子女、家人或親友定期或間中提供的家用及零用錢不計入入息；未用而累積為現金或銀行儲蓄則計入資產。'],['年金保費及年金收入','符合社署規定的年金計劃保費獲豁免計算資產；固定年金計入入息，按季、半年或年發放須按月平均。退保或退出獲發還金額計入資產。'],['資產審查','現金、銀行存款、股票及基金一般計入資產。社署規定下，自住物業及保險現金價值可獲豁免；自住物業限一項香港主要居所及自用車位。'],['夫婦及申請資格','夫婦包括已婚及符合社署同住、分享經濟來源和申報資料條件的同居人士；雙方入息及資產須共同評估。津貼按每位合資格人士計算，須符合年齡、居港及其他條件，不代表每對夫婦均可領取兩份。']];return `<div class="oala-notes"><div class="oala-notes-heading"><h2>📖 社署官方資料</h2><a href="https://www.swd.gov.hk/oala/" target="_blank" rel="noopener noreferrer">社署官方網站 ↗</a></div><div class="oala-topics">${topics.map(([title,body])=>`<details><summary>${title}</summary><p>${body}</p></details>`).join('')}</div></div>`;}
function oalaField(key,label,value){const shown=value===null||value===undefined?'':formatAssessmentInput(String(value)).value;return `<div class="field"><label for="oala-${key}">${label}</label><input id="oala-${key}" data-oala="${key}" type="text" inputmode="decimal" value="${html(shown)}" autocomplete="off"></div>`;}
function oalaCurrent(){const o=state.oala;if(!Number.isFinite(getOalaIssueAge()))return {before:null,after:null,outcome:null,reason:'OALA_AGE_INVALID'};const range=o.arrangementMode==='ideal'?idealPremiumRange(idealInput()):null;const accepted=parseAssessmentAmount(o.acceptedIdealPremium);if(range&&(!range.available||o.acceptedIdealInputs!==idealArrangementKey(idealInput())||accepted===null||accepted<range.min||accepted>range.max)){const base=assessment({household:o.household,assets:o.currentAssets,income:o.currentMonthlyIncome,premium:null,issueAge:getOalaIssueAge(),gender:state.gender,mode:state.accumulation,policyYear:1,fx:getDisplayFxRate()});return {...base,after:null,outcome:null,reason:'IDEAL_NOT_ACCEPTED'};}const result=assessment({household:o.household,assets:o.currentAssets,income:o.currentMonthlyIncome,premium:o.arrangementMode==='ideal' ? o.acceptedIdealPremium : o.proposedPremium,issueAge:getOalaIssueAge(),gender:state.gender,mode:state.accumulation,policyYear:state.selectedPolicyYearTouched?state.selectedPolicyYear:(state.accumulation==='deferred'?6:1),fx:getDisplayFxRate()});return result;}
function oalaCard(title,r,extra=null){if(!r)return `<div class="panel"><h3>${title}</h3><p>請完成有效資料</p></div>`;const diff=(v)=>v>=0?`剩餘 ${hkd(v)}`:`超出 ${hkd(-v)}`;return `<div class="panel"><h3>${title}</h3><p>可評估資產：<strong>${hkd(r.assets)}</strong><br><small>上限 ${hkd(r.assetLimit)} · ${diff(r.assetDifference)}</small></p><p>每月可評估入息：<strong>${hkd(r.income)}</strong><br><small>上限 ${hkd(r.incomeLimit)} · ${diff(r.incomeDifference)}</small></p><div class="oala-status">${r.within?'符合財務限額':'超出財務限額'}</div>${extra?`<div class="oala-monthly"><h3>每月總收入（年金＋津貼）</h3><p>年金每月入息 <strong>${hkd(extra.annuity)}</strong></p><p>長者生活津貼（假設一位合資格人士） <strong>${hkd(extra.allowance)}</strong></p><p>合計 <strong>${hkd(extra.total)}</strong></p></div>`:''}${r.assetDifference<0?`<p><small>資產超出上限 ${hkd(-r.assetDifference)}</small></p>`:''}${r.incomeDifference<0?`<p><small>每月入息超出上限 ${hkd(-r.incomeDifference)}</small></p>`:''}</div>`;}
function renderOalaSelected(){const r=oalaCurrent();return r.outcome?`<div class="oala-selected">${r.outcome.row.attainedAge}歲 · 第${r.outcome.row.policyYear}保單年度 · 預計每月年金 ${hkd(r.outcome.monthly)}</div>`:'<div class="oala-selected">完成有效情境後顯示每月年金。</div>';}
function renderOalaResults(){const r=oalaCurrent();return `<h2>財務限額比較</h2><p class="oala-assumption-note"><small style="color:var(--text-muted, #64748b);font-size:0.82rem;line-height:1.5">* 本模擬預設 EverBliss 符合社署相關年金資產處理規定，僅供參考；長者生活津貼的最終申請資格及批核結果以社署決定為準。</small></p>${!r.outcome?`<p>${r.reason==='PREMIUM_EXCEEDS_ASSETS'?'保費不可超過目前可評估資產。':r.reason==='SCENARIO_UNAVAILABLE'?'年齡、性別、入息開始時間或該保單年度資料不適用或未提供。':r.reason==='OALA_AGE_INVALID'?'請輸入65至75歲的長者生活津貼分析年齡。':r.reason==='IDEAL_NOT_ACCEPTED'?'請先採用有效的建議保費。':'請輸入有效資產、收入及產品保費。'}</p>`:''}<div class="oala-comparison">${oalaCard('沒有安排',r.before)}<span class="oala-arrow" aria-hidden="true">→</span>${oalaCard('投保年金後',r.after,allowanceIllustration(r))}</div>`;}
function renderOalaYears(){const current=oalaCurrent();if(!current.outcome)return '';return `<div class="age-tiles" role="group" aria-label="選擇年齡及保單年度">${current.outcome.schedule.map(row=>`<button type="button" class="age-tile ${row.policyYear===current.outcome.row.policyYear?'selected':''}" data-year="${row.policyYear}" aria-pressed="${row.policyYear===current.outcome.row.policyYear}"><strong>${row.attainedAge}歲</strong><span>第${row.policyYear}年</span></button>`).join('')}</div>`;}
function idealInput(){const o=state.oala;return {household:o.household,assets:o.currentAssets,income:o.currentMonthlyIncome,issueAge:getOalaIssueAge(),gender:state.gender,mode:state.accumulation,policyYear:state.selectedPolicyYearTouched?state.selectedPolicyYear:(state.accumulation==='deferred'?6:1),fx:getDisplayFxRate()};}
function renderIdeal(){const r=idealPremiumRange(idealInput());const reasons={INCOMPLETE:'請輸入現有資產及收入。',INCOME:'現有收入或年金收入超出上限。',FUNDS:'可評估資產不足以滿足最低保費要求。',PRODUCT_LIMIT:'未能符合產品保費限制。',SCENARIO:'年齡、性別、入息開始時間或該保單年度資料不適用或未提供。'};return `<div id="ideal-range">${r.available?`<p>最低至最高可行保費: ${hkd(r.min)} – ${hkd(r.max)}</p>${oalaField('idealDraft','建議保費（HKD）',idealDraft??r.suggested)}<button type="button" class="button" data-action="accept-ideal">採用安排</button>`:`<p>${reasons[r.reason]||'暫無可行範圍。'}</p>`}</div>`;}

function oalaPathShell(progress,title,body){return `<div class="journey-top"><button class="back-button" data-action="oala-back">${icon("back")} 返回</button><span class="progress-text">長者生活津貼 · ${progress}</span></div><section class="content-page oala-path oala-path-${progress.startsWith("1")?"intro":progress.startsWith("2")?"inputs":"benefits"}"><div class="eyebrow">獨立規劃 · 長者生活津貼</div><h1>${title}</h1>${body}</section>`;}
function renderOalaPitch(){return oalaPathShell("1 / 4",html(cloudJourney?.oalaTitle||"善用現有資產，創造雙重退休收入"),`
  <div class="oala-pitch-images"><img src="./assets/oala/allowance.jpeg" alt="長者生活津貼"><img src="./assets/oala/retirement-income.jpeg" alt="生活無憂，自製長糧"></div>
  <div class="panel oala-pitch-panel"><p class="lead">${html(cloudJourney?.oalaLead||"如果不額外增加退休資產，透過重新安排現有資產，有機會同時享有政府生活津貼及額外每月年金收入，你會想了解嗎？")}</p>
  <p>先了解長生津資格，再按現有資產及收入比較可行安排。</p></div>
  <div class="button-row"><span></span><button class="button" data-action="oala-inputs">了解長生津資格 ${icon("next")}</button></div>`);}

function renderOalaIntro(){return oalaPathShell("2 / 4","長者生活津貼 · 申請要求",`<p class="lead">先睇清楚基本年齡、資產及入息要求，再按你提供嘅資料估算最少需要安排幾多合資格年金保費。</p>${oalaNotes()}<div class="panel oala-limits"><h2>社署財務限額</h2><div class="oala-limit-grid">${[['單身',oalaData.single],['夫婦',oalaData.couple]].map(([title,limits])=>`<div><h3>${title}</h3><p>每月入息限額 <strong>${hkd(limits.incomeLimit)}</strong></p><p>資產限額 <strong>${hkd(limits.assetLimit)}</strong></p></div>`).join('')}<div><h3>每位合資格人士每月津貼</h3><strong>${hkd(oalaData.monthlyBenefit)}</strong></div></div><small>限額由 ${oalaData.effectiveDate} 起生效。須符合年滿65歲、居港、財務及其他資格要求，最終以社署審批為準。</small></div><div class="panel"><h2>了解之後會做咩？</h2><p>輸入年歲、現有可評估資產、每月收入同生活費 → 顯示最少可行年金安排 → 對比現有資產與加入年金後可維持幾耐。</p></div><div class="button-row"><span></span><button class="button" data-action="oala-inputs">了解，開始輸入資料 ${icon("next")}</button></div>`);}
function oalaMinimumInput(){const o=state.oala;return {age:o.age,household:o.household,assets:o.currentAssets,income:o.currentMonthlyIncome,monthlySpending:o.monthlySpending,bankAnnualInterestPct:o.bankAnnualInterestPct??0,gender:o.gender??'F',mode:o.accumulation??'immediate',fx:getDisplayFxRate(),manualPremium:o.manualPremium??null};}
function renderOalaInputs(){
 const o=state.oala;
 return oalaPathShell("2 / 4","了解長生津資格",`
 <div class="panel oala-limits"><h2>社署財務限額</h2><div class="oala-limit-grid">${[['單身',oalaData.single],['夫婦',oalaData.couple]].map(([title,limits])=>`<div><h3>${title}</h3><p>每月入息限額 <strong>${hkd(limits.incomeLimit)}</strong></p><p>資產限額 <strong>${hkd(limits.assetLimit)}</strong></p></div>`).join('')}<div><h3>每位合資格人士每月津貼</h3><strong>${hkd(oalaData.monthlyBenefit)}</strong></div></div><small>限額由 ${oalaData.effectiveDate} 起生效。須符合年滿65歲、居港、財務及其他資格，最終以社署審批為準。</small></div>
 <div class="panel"><h2>先了解現有資產</h2><div class="field-grid oala-asset-grid">
 <div class="field"><label for="oala-age">目前年齡</label><input id="oala-age" data-oala="age" type="number" min="65" max="75" step="1" value="${html(o.age??65)}"></div>
 <div class="field"><label for="oala-household">家庭身份</label><select id="oala-household" data-oala="household"><option value="single" ${o.household!=='couple'?'selected':''}>單身人士</option><option value="couple" ${o.household==='couple'?'selected':''}>夫婦</option></select></div>
 ${oalaField('currentAssets','現有可評估資產（HKD）',o.currentAssets)}
 ${oalaField('currentMonthlyIncome','現有每月收入（HKD）',o.currentMonthlyIncome)}
 <div class="field"><label for="oala-gender">年金示例性別</label><select id="oala-gender" data-oala="gender"><option value="F" ${o.gender!=='M'?'selected':''}>女</option><option value="M" ${o.gender==='M'?'selected':''}>男</option></select></div>
 ${oalaField('monthlySpending','每月生活費（HKD，選填）',o.monthlySpending)}
 </div><p class="field-hint">試算以保證年金及假設獲批的長生津抵銷生活費；額外收入不計入資產提取計算。</p></div>
 <div class="button-row"><span></span><button class="button" data-action="oala-results">優化資產達成雙贏 ${icon("next")}</button></div>`);
}
function renderOalaSettings(){
 const o=state.oala;
 return `<details class="panel oala-settings" ${oalaSettingsOpen?"open":""}><summary>調整年金及資產年期試算</summary>
 <div class="field-grid"><div class="field"><label for="oala-gender">年金示例性別</label><select id="oala-gender" data-oala="gender"><option value="F" ${o.gender!=='M'?'selected':''}>女</option><option value="M" ${o.gender==='M'?'selected':''}>男</option></select></div>
 <div class="field"><label for="oala-accumulation">年金收入開始方式</label><select id="oala-accumulation" data-oala="accumulation"><option value="immediate" ${o.accumulation!=='deferred'?'selected':''}>即期</option><option value="deferred" ${o.accumulation==='deferred'?'selected':''}>5年後開始</option></select></div>
 ${oalaField('monthlySpending','每月生活開支（選填）',o.monthlySpending)}
 <div class="field"><label for="oala-interest">銀行年利率假設（%）</label><input id="oala-interest" data-oala="bankAnnualInterestPct" type="number" min="0" max="50" step="0.1" value="${html(o.bankAnnualInterestPct??0)}"></div></div>
 <button type="button" class="button" data-action="oala-update-settings">更新試算</button></details>`;
}

let cachedOalaKey=null,cachedOalaArrangement=null;
function currentOalaArrangement(){
 const o=state.oala,fx=getDisplayFxRate();
 const key=JSON.stringify([o.age,o.household,o.currentAssets,o.currentMonthlyIncome,o.gender,o.accumulation,o.manualPremium,fx]);
 if(key!==cachedOalaKey){cachedOalaArrangement=oalaArrangement(o,fx);cachedOalaKey=key;}
 return cachedOalaArrangement;
}
function oalaModeControls(){
 const mode=state.oala.accumulation??'immediate';
 return `<div class="result-mode" role="group" aria-label="年金開始時間">${[['immediate','即期'],['deferred','5年後']].map(([v,label])=>`<button type="button" class="segment ${mode===v?'active':''}" data-oala-mode="${v}" aria-pressed="${mode===v}">${label}</button>`).join('')}</div>`;
}
function projectOalaYear(o, arrangement, year){
 return projectOalaYearWithInterest({...o,bankAnnualInterestPct:0},arrangement,year);
}
function oalaProjectionContent(){
 const o=state.oala, arrangement=currentOalaArrangement();
 if(!arrangement.available)return '<p class="alert">請檢查資產、收入及年金保費，暫未有可行安排。</p>';
 const p=projectOalaYear(o,arrangement,o.selectedPolicyYear??1);
 if(!p)return '';
 const amount=v=>v===null?'請輸入每月生活費':hkd(v);
 const runway=(age,result)=>age===null?'請輸入每月生活費':result?.exhausted?'約 '+age+' 歲':'至 100 歲仍未耗盡';
 return `<div class="oala-projection-cards">
 <article class="panel oala-before">
 <div class="oala-card-main"><h3>現有資產</h3><div class="projection-label">到 ${p.age} 歲預計剩餘資產</div>
 <strong class="projection-amount">${amount(p.before)}</strong>
 <p>起始資產 ${hkd(p.initialAssets)}</p>
 ${p.beforeAllowance?`<p>長生津 ${hkd(p.beforeAllowance)}／月</p>`:''}</div>
 <div class="oala-runway-age"><span>資產預計可維持</span><strong>${runway(p.beforeRunwayAge,p.beforeRunway)}</strong></div>
 <div class="oala-card-footer oala-footer-spacer" aria-hidden="true"></div></article>
 <article class="panel oala-after"><div class="oala-card-main"><h3>加入年金後</h3><div class="projection-label">${p.age} 歲每月收入</div>
 <strong class="projection-amount">${hkd(p.guaranteedMonthly+p.extraMonthly+p.allowance)}／月</strong>
 <p>保證收入 ${hkd(p.guaranteedMonthly)} ＋ 額外收入 ${hkd(p.extraMonthly)}</p>
 <p class="oala-allowance">＋ 長生津每月津貼 ${hkd(p.allowance)}</p>
 <p><strong>${hkd(p.guaranteedAnnual+p.extraAnnual+p.allowance*12)}／年</strong></p>
 <p>保證收入 ${hkd(p.guaranteedAnnual)} ＋ 額外收入 ${hkd(p.extraAnnual)}</p>
 <p class="oala-allowance">＋ 長生津每年津貼 ${hkd(p.allowance*12)}</p></div>
 <div class="oala-runway-age oala-annuity-duration"><span>年金運行至</span><strong>終身</strong></div>
 <div class="oala-card-footer"><p class="projection-total">累積領取年金 ${hkd(p.cumulativeGuaranteed+p.cumulativeExtra)}</p>
 <p>資產扣除年金保費後 <strong>${hkd(p.remainingAfterPremium)}</strong></p>
 <details class="oala-balance-note"><summary>剩餘資產備註</summary>
 <p>起始流動備用現金＝現有資產 ${hkd(p.initialAssets)} − 年金保費 ${hkd(arrangement.premium)} ＝ ${hkd(p.remainingAfterPremium)}。</p>
 <p>現有可評估資產扣除投入年金保費後的餘額。</p></details></div></article></div>`;
}
function oalaSelectedYears(a=currentOalaArrangement()){
 const schedule=a.assessed?.outcome?.schedule??[];
 return summaryYears(state.oala.summaryYears,schedule.length,a.input?.mode);
}
function oalaTimepointContent(){
 const a=currentOalaArrangement(), schedule=a.assessed?.outcome?.schedule??[];
 if(!schedule.length)return '';
 const years=oalaSelectedYears(a), year=Number(state.oala.selectedPolicyYear)||1;
 const selected=years.includes(year);
 return `<div class="oala-timepoints"><h3>客戶比較時間點</h3>
 <p>選擇最多 ${MAX_SUMMARY_YEARS} 個歲數，查看累積領取年金。</p>
 <button type="button" class="button secondary" data-action="oala-toggle-year" ${(!selected&&years.length>=MAX_SUMMARY_YEARS)||(selected&&years.length===1)?'disabled':''}>${selected?'移除此歲數':'加入此歲數'}</button>
 <div class="oala-timepoint-list">${years.map(y=>{
   const v=annuityAtYear(schedule,y,Number(a.input.fx));
   return `<article class="oala-timepoint"><button type="button" class="text-button" data-oala-jump="${y}">${v.age}歲 · 第${y}年</button>
   <strong>${hkd(v.cumulativeGuaranteed+v.cumulativeExtra)}</strong><small>累積領取年金</small></article>`;
 }).join('')}</div></div>`;
}
function renderOalaMinimumResult(){
 const o=state.oala, a=currentOalaArrangement(), schedule=a.assessed?.outcome?.schedule??[];
 const year=Math.max(1,Math.min(Number(o.selectedPolicyYear)||1,schedule.length||1));
 const row=schedule[year-1];
 const reasons={INCOME:'現有收入或年金試算入息超過限額。',FUNDS:'現有資產不足以安排所需保費。',PRODUCT_LIMIT:'所需保費超出產品範圍。',SCENARIO:'官方資料未能支援此情境。',INCOMPLETE:'請檢查輸入資料。'};
 return `<div class="journey-top"><button class="back-button" data-action="oala-back">${icon('back')} 返回</button><span class="progress-text">長者生活津貼 · 3 / 4</span></div>
 <section class="content-page oala-result-page"><div class="eyebrow">獨立規劃 · 長者生活津貼</div>
 <div class="result-title-row"><h1>同一筆資產，如何制造長者生活津貼＋每月收入！？</h1>${oalaModeControls()}</div>
 <div class="oala-input-comparison"><div class="panel oala-spending-panel"><h2>每月生活費</h2><div class="field oala-spending"><label for="oala-monthly-spending">每月生活費（HKD）</label><input id="oala-monthly-spending" data-oala-spending class="money" inputmode="decimal" value="${o.monthlySpending==null?'':html(new Intl.NumberFormat('en-US').format(Number(o.monthlySpending)))}" placeholder="請輸入每月生活費"></div></div>
 <section class="panel oala-minimum-panel"><h2>最少需要安排</h2>
 ${a.range.available?`<div class="result-hero"><div class="label">符合本財務情境的最低可行年金保費</div><div class="result-amount">${hkd(a.range.min)}</div></div>
 <div class="field"><label for="oala-custom-premium">自訂年金保費（HKD）</label><input id="oala-custom-premium" data-oala-custom-premium class="money" inputmode="decimal" value="${o.manualPremium==null?'':html(new Intl.NumberFormat('en-US').format(Number(o.manualPremium)))}" placeholder="${html(new Intl.NumberFormat('en-US').format(a.range.min))}"></div>
 ${a.assessed?.before?.within?'<p class="field-hint">現有資產及入息已符合財務限額，申請津貼本身毋須購買年金。</p>':''}
 <p class="field-hint" id="oala-premium-status" role="status"></p>`:`<p class="alert">${reasons[a.range.reason]||'暫未找到可行安排。'}</p>`}
 </section></div>
 ${row?`<section class="panel oala-longevity"><h2>現有資產與參與年金後，分別可以維持多久？</h2>
 <div class="outcome-slider-wrap"><div class="outcome-age"><strong data-oala-age-label>${row.attainedAge}歲</strong><span data-oala-year-label>第${year}保單年度</span></div>
 <input class="oala-age-range" type="range" min="1" max="${schedule.length}" step="1" value="${year}" data-oala-range aria-label="滑動選擇歲數">
 <div class="age-tiles oala-income-years" role="group" aria-label="選擇年齡">
 ${schedule.map(v=>`<button type="button" class="age-tile ${v.policyYear===year?'selected':''}" data-oala-year="${v.policyYear}" aria-pressed="${v.policyYear===year}"><strong>${v.attainedAge}歲</strong><span>第${v.policyYear}年</span></button>`).join('')}</div></div>
 
 <div id="oala-projection">${oalaProjectionContent()}</div>
 <div class="oala-operation"><h3>運行方法</h3><p>年金按保單條款支付至終身。保留資產用於補足生活費與保證收入、長生津之間的差額。</p></div>
 </section>`:''}
 <div class="button-row"><span></span><button class="button" data-action="oala-benefits" ${a.available?'':'disabled'}>繼續</button></div></section>`;
}
function updateOalaProjectionView(){
 const o=state.oala, a=currentOalaArrangement(), year=Number(o.selectedPolicyYear)||1;
 const projection=root.querySelector('#oala-projection');
 if(projection)projection.innerHTML=oalaProjectionContent();
 const points=root.querySelector('#oala-timepoints');if(points)points.innerHTML=oalaTimepointContent();
 const row=a.assessed?.outcome?.schedule?.[year-1];
 const age=root.querySelector('[data-oala-age-label]'), label=root.querySelector('[data-oala-year-label]');
 if(row&&age&&label){age.textContent=row.attainedAge+'歲';label.textContent='第'+year+'保單年度';}
 const range=root.querySelector('[data-oala-range]');if(range)range.value=year;
 root.querySelectorAll('[data-oala-year]').forEach(el=>{const selected=Number(el.dataset.oalaYear)===year;el.classList.toggle('selected',selected);el.setAttribute('aria-pressed',String(selected));});
 const selected=root.querySelector('[data-oala-year].selected'), scroller=selected?.parentElement;
 if(selected&&scroller)scroller.scrollLeft=selected.offsetLeft-scroller.offsetLeft-scroller.clientWidth/2+selected.offsetWidth/2;
}
function oalaCustomerData(){
 const o=state.oala,a=currentOalaArrangement(),p=projectOalaYear(o,a,o.selectedPolicyYear??1);
 if(!p)return null;
 const schedule=a.assessed.outcome.schedule, fx=Number(a.input.fx);
 const phases=summaryPhases(schedule,fx,a.input.mode).map(phase=>{
   const values=phase.points.map(point=>{
     const allowance=projectOalaYear(o,a,point.year)?.allowance??0;
     return incomeWithAllowance(point,allowance);
   });
   return {...phase,points:values};
 });
 const runway=(age,result)=>age===null?'未提供生活費':result?.exhausted?'約 '+age+' 歲':'至 100 歲仍未耗盡';
 const rows=[['現有可評估資產',hkd(o.currentAssets)],['現有每月收入',hkd(o.currentMonthlyIncome)],
  ['投入年金保費',hkd(a.premium)],['保留資產',hkd(p.remainingAfterPremium)],
  ['開始時間',a.input.mode==='deferred'?'5年後':'即期'],
  ['每月生活費',p.spending>0?hkd(p.spending):'未提供']];
 const comparison=[['現有資產',runway(p.beforeRunwayAge,p.beforeRunway)],
   ['現有資產＋年金','終身','年金收入按保單條款支付；'+(p.afterRunwayAge===null?'未提供生活費':'保留資產可維持至'+runway(p.afterRunwayAge,p.afterRunway))]];
 const points=oalaSelectedYears(a).map(year=>{
   const v=projectOalaYear(o,a,year);
   return {year,age:v.age,guaranteed:v.cumulativeGuaranteed,extra:v.cumulativeExtra,
     total:v.cumulativeGuaranteed+v.cumulativeExtra};
 });
 const highlights=[
   ...phases.flatMap(phase=>phase.points.map(point=>({
     label:phase.label+' · 第'+point.year+'保單年',
     amount:hkd(point.total),suffix:'／月',
     lines:['年金 '+hkd(point.guaranteedMonthly+point.extraMonthly)+' ＋ 長生津 '+hkd(point.allowance),
       '保證收入 '+hkd(point.guaranteedMonthly)+' ＋ 額外收入 '+hkd(point.extraMonthly),
       hkd(point.annualTotal)+'／年（年金 '+hkd(point.guaranteedAnnual+point.extraAnnual)+' ＋ 長生津 '+hkd(point.annualAllowance)+'）']
   }))),
   ...comparison.map(([label,value])=>({label:label+'可支持',amount:value,suffix:'',lines:[]}))
 ];
 return {title:'長者生活津貼及每月收入總結',rows,highlights,phases,comparison,points,benefits:selectedOalaBenefits().map(v=>v.label),benefitImages:selectedOalaBenefits().map(v=>({label:v.label,image:v.image}))};
}
function renderOalaSummaryTimepoints(){
 const a=currentOalaArrangement(), schedule=a.assessed?.outcome?.schedule??[];
 const years=oalaSelectedYears(a), year=Number(state.oala.selectedPolicyYear)||1;
 const selected=years.includes(year);
 return `<section class="panel oala-summary-timepoints"><h2>累積年金領取效果</h2>
 <p>選擇最多 4 個時間點。</p>
 <div class="oala-timepoint-controls"><label for="oala-summary-year">選擇時間點</label>
 <select id="oala-summary-year" data-oala-summary-year>${schedule.map(v=>`<option value="${v.policyYear}" ${v.policyYear===year?'selected':''}>${v.attainedAge}歲 · 第${v.policyYear}保單年</option>`).join('')}</select>
 <button type="button" class="button secondary" data-action="oala-toggle-year" ${(!selected&&years.length>=MAX_SUMMARY_YEARS)||(selected&&years.length===1)?'disabled':''}>${selected?'移除此時間點':'加入此時間點'}</button></div>
 <div class="oala-timepoint-list">${years.map(y=>{
   const v=annuityAtYear(schedule,y,Number(a.input.fx));
   return `<article class="oala-timepoint"><span>${v.age}歲 · 第${y}保單年</span>
   <strong>${hkd(v.cumulativeGuaranteed+v.cumulativeExtra)}</strong></article>`;
 }).join('')}</div></section>`;
}
root.addEventListener("change",async event=>{
 if(!event.target.matches('[data-oala-summary-year]'))return;
 state.oala.selectedPolicyYear=Number(event.target.value);
 render();await persist();
});
function renderOalaSummary(){
 const data=oalaCustomerData();
 if(!data)return oalaPathShell('4 / 4','客戶展示','<p>請返回完成有效試算。</p><button class="button" data-action="oala-results-page">返回試算</button>');
 return `<div class="journey-top"><button class="back-button" data-action="oala-back">${icon('back')} 返回</button><span class="progress-text">長者生活津貼 · 客戶展示</span></div>
 <section class="step-card"><div class="eyebrow">個人規劃 · 客戶總結</div><h1>${data.title}</h1>
 ${data.benefitImages.length?`<section class="panel oala-summary-benefits"><h2>希望擁有的退休生活</h2><div class="oala-summary-images">${data.benefitImages.map(v=>`<figure><img src="./assets/oala/${v.image}.jpeg" alt=""><figcaption>${html(v.label)}</figcaption></figure>`).join('')}</div></section>`:''}
 <div class="oala-summary-periods">${data.phases.map(phase=>`<article class="panel oala-period"><h2>${html(phase.label)}</h2><p>${html(phase.detail)}</p>
 ${phase.points.map(v=>`<div class="oala-period-point">
 ${phase.points.length>1?`<h3>第${v.year}保單年起</h3>`:''}
 <div class="oala-income-equation">
 <div class="oala-income-box"><span>每月年金收入</span><strong>${hkd(v.guaranteedMonthly+v.extraMonthly)}</strong>
 <small>保證 ${hkd(v.guaranteedMonthly)} ＋ 額外 ${hkd(v.extraMonthly)}</small></div>
 <b aria-hidden="true">＋</b>
 <div class="oala-income-box"><span>長者生活津貼</span><strong>${hkd(v.allowance)}</strong><small>每月津貼</small></div></div>
 <div class="oala-period-total"><span>每月總額</span><strong>${hkd(v.total)}／月</strong></div>
 <div class="oala-period-total"><span>每年總額</span><strong>${hkd(v.annualTotal)}／年</strong></div>
 <p>年金 ${hkd(v.guaranteedAnnual+v.extraAnnual)} ＋ 長生津 ${hkd(v.annualAllowance)}／年</p></div>`).join('')}
 </article>`).join('')}</div>
 <section class="panel oala-summary-comparison"><h2>資產及年金可支持情況</h2><p class="field-hint">資產試算不計銀行利息及額外收入，長生津須視乎資格及審批。</p><div class="oala-projection-cards">
 ${data.comparison.map(([label,value,detail],i)=>`<article class="panel ${i?"oala-after":"oala-before"}"><h3>${html(label)}</h3><strong class="projection-amount">${html(value)}</strong>${detail?`<small>${html(detail)}</small>`:""}</article>`).join('')}</div></section>
 ${renderOalaSummaryTimepoints()}
 <div class="panel"><ul class="summary-list customer-summary">${data.rows.map(([k,v])=>`<li><span>${html(k)}</span><strong>${html(v)}</strong></li>`).join('')}</ul></div>
 <p class="summary-note" data-poster-status role="status"></p>
 <div class="button-row"><div class="summary-actions"><button class="button secondary" data-action="poster-download" disabled>下載 PNG</button><button class="button" data-action="poster-share" disabled>分享 PNG</button><button class="button secondary" data-action="home">完成</button></div></div></section>`;
}
function oalaBenefitOptions(){
 const defaults=["保持生活質素","降低資產減少的擔憂","減輕子女負擔","退休生活更有預算"];
 const labels=cloudJourney?.benefits||defaults;
 const scenes=cloudJourney?.benefitScenes||[8,9,10,11];
 const images={8:'benefits-lifestyle',9:'benefits-reserve',10:'benefits-family',11:'benefits-budget'};
 const order=[10,8,11,9];
 return labels.map((label,i)=>({label,scene:scenes[i],image:images[scenes[i]]||'benefits-lifestyle'}))
 .sort((a,b)=>(order.indexOf(a.scene)<0?99:order.indexOf(a.scene))-(order.indexOf(b.scene)<0?99:order.indexOf(b.scene)));
}
function selectedOalaBenefits(){
 const selected=Array.isArray(state.oala.selectedBenefits)?state.oala.selectedBenefits:[];
 return oalaBenefitOptions().filter(v=>selected.includes(v.scene));
}
function renderOalaBenefits(){
 const selected=selectedOalaBenefits().map(v=>v.scene);
 return oalaPathShell("4 / 4",html(cloudJourney?.oalaBenefitsTitle||"讓退休生活多一份安心"),`<p class="lead">你希望退休生活有邊啲改變？可選多項，亦可直接繼續。</p><div class="scenario-benefits" role="group" aria-label="理想生活狀態">${oalaBenefitOptions().map(({label,scene,image})=>`<button type="button" class="scenario-benefit oala-benefit-choice" data-oala-benefit="${scene}" aria-pressed="${selected.includes(scene)}"><img class="oala-benefit-image" src="./assets/oala/${image}.jpeg" alt="" width="1067" height="800"><span>${html(label)} <b aria-hidden="true">${selected.includes(scene)?'✓':'＋'}</b></span></button>`).join("")}</div><div class="button-row"><span></span><button class="button" data-action="oala-summary">一鍵客戶總結 →</button></div>`);
}
function renderOala(){const o=state.oala;const p=present();return `<div class="journey-top"><button class="back-button" data-action="home">${icon('back')} 返回首頁</button></div><section class="content-page"><div class="eyebrow">${presentationText("oala.sectionLabel",p["oala.sectionLabel"])}</div><h1>長者生活津貼</h1><p class="lead">${presentationText("oala.explanation",p["oala.explanation"])}</p>${oalaNotes()}<div class="panel oala-limits"><h2>社署財務限額</h2><div class="oala-limit-grid">${[['單身',oalaData.single],['夫婦',oalaData.couple]].map(([title,limits])=>`<div><h3>${title}</h3><p>每月入息限額 <strong>${hkd(limits.incomeLimit)}</strong></p><p>資產限額 <strong>${hkd(limits.assetLimit)}</strong></p></div>`).join('')}<div><h3>每位合資格人士每月津貼</h3><strong>${hkd(oalaData.monthlyBenefit)}</strong></div></div><small>限額由 ${oalaData.effectiveDate} 起生效。</small></div><div class="panel oala-workspace"><div class="oala-input-columns"><div><h2>目前財務狀況</h2><div class="field-grid"><div class="field"><label for="oala-age">長者生活津貼分析年齡</label><input id="oala-age" data-oala="age" type="number" min="65" max="75" step="1" value="${html(o.age??65)}"><span class="field-hint">長者生活津貼年齡獨立於退休現金流年齡；此年金情境支援65至75歲。</span></div><div class="field full"><label for="oala-household">身份</label><select id="oala-household" data-oala="household"><option value="single" ${o.household==='single'?'selected':''}>單身人士</option><option value="couple" ${o.household==='couple'?'selected':''}>夫婦</option></select></div>${oalaField('currentAssets','目前可評估資產（HKD）',o.currentAssets)}${oalaField('currentMonthlyIncome','目前可評估每月入息（HKD）',o.currentMonthlyIncome)}</div><p>請排除豁免的家人或親友金錢援助；未用而累積的現金或儲蓄須計入資產。</p></div><div><h2>建議年金安排</h2><div class="field"><label for="oala-mode">安排方式</label><select id="oala-mode" data-mode><option value="manual" ${o.arrangementMode!=='ideal'?'selected':''}>手動輸入</option><option value="ideal" ${o.arrangementMode==='ideal'?'selected':''}>理想年金安排</option></select></div><div class="field-grid">${o.arrangementMode==='ideal'?renderIdeal():oalaField('proposedPremium','建議年金保費（HKD）',o.proposedPremium)}</div><p>按已選年齡、開始時間及保單年度，使用 EverBliss 現有計算。可先在退休現金流頁調整情境。</p><div id="oala-years">${renderOalaYears()}</div><div id="oala-selected">${renderOalaSelected()}</div></div></div><div id="oala-results">${renderOalaResults()}</div></div></section>`;}
function renderHiddenComparison(){if(!appDefaults.showHongKongAnnuityComparison)return `<div class="journey-top"><button class="back-button" data-action="home">${icon("back")} 返回首頁</button></div><section class="content-page"><div class="alert">此比較頁目前未開放。</div></section>`;return `<section class="content-page"><h1>香港年金與優悅年金</h1><p class="lead">官方數據未完成核實，具體比較欄位顯示為未提供。</p></section>`;}
// Keep the back control inside the card, at the start of its footer.
function placeCardBackButton(container){
  const top=container.querySelector(".journey-top");
  const back=top?.querySelector(".back-button");
  const card=container.querySelector("section.step-card, section.content-page");
  if(!back||!card)return;
  let footer=card.querySelector(":scope > .button-row");
  if(!footer){footer=document.createElement("div");footer.className="button-row";card.append(footer);}
  const existing=footer.querySelector('[data-action="back"]');
  if(existing){back.remove();}
  else{const placeholder=footer.firstElementChild;if(placeholder?.tagName==="SPAN"&&!placeholder.textContent.trim())placeholder.remove();footer.prepend(back);}
  top.classList.add("journey-progress-only");
}
function render(){document.body.classList.toggle("edit-mode",userEdit&&userEditing&&!previewMode);root.dataset.page=state.page;const pages={home:renderHome,concern:renderConcern,sources:renderSources,reflection:renderReflection,importance:renderImportance,income:renderIncome,liquidity:renderLiquidity,concept:renderConcept,timing:renderTiming,plan:renderPlan,result:renderResult,summary:renderSummary,features:renderFeatures,health:renderHealth,care:renderCare,advance:renderAdvance,death:renderDeath,services:renderServices,oala:renderOalaPitch,oalaPitch:renderOalaPitch,oalaIntro:renderOalaIntro,oalaInputs:renderOalaInputs,oalaResult:renderOalaMinimumResult,oalaSummary:renderOalaSummary,oalaBenefits:renderOalaBenefits,hkComparison:renderHiddenComparison,admin:()=>renderAdminSurface({activeDomain:activeAdminDomain,dataset:adminDataset,status:adminDataset?"OFFICIAL_READ_ONLY":"OFFICIAL_CONNECTOR_NOT_DEPLOYED",filters:adminFilters,draft:adminDraft,selectedRecordId:selectedAdminRecordId,canPublish:Boolean(endpointForAdmin()&&authorizedAdminSession?.authorized),draftError:adminDraftError,appVersion:window.EVERBLISS_RELEASE?.version})};root.innerHTML=(pages[state.page]?.()||renderHome())+editToolbar();placeCardBackButton(root);prepareSummaryPoster();if(state.page==="result"||state.page==="oalaResult"){const selected=root.querySelector(".age-tile.selected");const scroller=selected?.parentElement;if(selected&&scroller)scroller.scrollLeft=selected.offsetLeft-scroller.offsetLeft-scroller.clientWidth/2+selected.offsetWidth/2;}document.querySelector("#app-version").textContent=window.EVERBLISS_RELEASE?.version||document.querySelector("#app-version").textContent;document.querySelector("#return-ava").href=returnUrl();const returnLabel=document.querySelector("#return-ava span");if(returnLabel)returnLabel.textContent=entryMode==="admin"?"返回 AVA Admin":entryMode==="user"?"返回 AVA User":"返回 AVA";}
function endpointForAdmin(){return officialEndpoint;}
function returnUrl(){return returnAvaUrl(entryMode);}
function parseMoneyInput(value){return n(String(value||"").replace(/[^\d.-]/g,""));}
function updateRetirementGap(){const target=root.querySelector("#retirement-gap-value");if(target)target.textContent=hkd(retirementGap(state.desiredMonthlySpending,state.existingStableIncome));}
function updatePremiumFeatureHints(){const holder=root.querySelector("#retirement-plan-preview");if(holder)holder.innerHTML=renderRetirementPlanPreview();}
function updateIntegratedOalaRange(){const holder=root.querySelector('#integrated-oala-range');if(holder)holder.innerHTML=renderIntegratedOalaRange();}
function updateLiquidityRunway(){const el=root.querySelector("#liquidity-runway");if(el)el.innerHTML=renderAssetRunwayComparison(false);}
function updateLiquiditySummary(){const summary=currentReserveSummary();const available=root.querySelector("#liquidity-available-value");if(available)available.textContent=!state.liquidReserveNeedsReview&&n(state.totalRetirementAssets)>=0&&n(state.liquidReserve)>=0&&summary.known&&summary.reserve<=n(state.totalRetirementAssets)?hkd(summary.available):"請檢查金額";}
function formatInput(input){if(String(input.value).includes("-")){input.setCustomValidity("金額不能少於零");return;}input.setCustomValidity("");const raw=String(input.value||"").replace(/[^\d.]/g,"");const before=input.value.length-input.selectionStart;const [intPart,...rest]=raw.split(".");const formatted=rest.length?`${new Intl.NumberFormat("en-US").format(Number(intPart||0))}.${rest.join("")}`:new Intl.NumberFormat("en-US").format(Number(intPart||0));input.value=formatted;const pos=Math.max(0,formatted.length-before);input.setSelectionRange?.(pos,pos);}
function advance(){const i=stepOrder.indexOf(state.journeyStep);if(i<stepOrder.length-1){state.journeyStep=stepOrder[i+1];state.page=state.journeyStep;if(state.page==="result")selectResultMode(state.accumulation);}else state.page="home";persist();render();}
function previous(){if(state.page==="summary"){setPage("result");return;}if(state.page==="result"&&state.planCalculationMode==="income"&&state.premiumBeforeIncome!=null)state.premiumHkd=state.premiumBeforeIncome;const i=stepOrder.indexOf(state.journeyStep);if(i>0){state.journeyStep=stepOrder[i-1];state.page=state.journeyStep;persist();render();}else setPage("home");}
function readJourneyInputs(){root.querySelectorAll("[data-field]").forEach(el=>{const key=el.dataset.field;if(el.disabled)return;if(key==="liquidReserveYears"){state[key]=el.value===""?null:Number(el.value);return;}if(key==="gender"||key==="accumulation"){state[key]=el.value;return;}if(key==="issueAge"){state[key]=n(el.value);return;}state[key]=parseMoneyInput(el.value);});}
function readOalaInputs(){root.querySelectorAll('[data-oala]').forEach(el=>{if(el.dataset.oala==='idealDraft'){idealDraft=parseAssessmentAmount(el.value);return;}state.oala[el.dataset.oala]=el.tagName==='SELECT'?el.value:parseAssessmentAmount(el.value);});}
function updateIdealRange(){const node=root.querySelector('#ideal-range');if(!node)return;const active=document.activeElement;if(active?.dataset?.oala==='idealDraft')return;const holder=document.createElement('div');holder.innerHTML=renderIdeal();const next=holder.querySelector('#ideal-range');if(next)node.innerHTML=next.innerHTML;}
function updateOalaResults(){if(state.oala.acceptedIdealInputs && state.oala.acceptedIdealInputs!==idealArrangementKey(idealInput())){state.oala.acceptedIdealPremium=null;state.oala.acceptedIdealInputs=null;}updateIdealRange();const results=root.querySelector('#oala-results');if(results)results.innerHTML=renderOalaResults();const years=root.querySelector('#oala-years');if(years)years.innerHTML=renderOalaYears();const selected=root.querySelector('#oala-selected');if(selected)selected.innerHTML=renderOalaSelected();}
function readUserConfigFromEditor(){const concernItems=[...root.querySelectorAll("[data-user-list-item]")];if(concernItems.length)pendingUserValues={...pendingUserValues,"j01.concernChoices":concernItems.map(item=>item.innerText.trim()).filter(Boolean)};for(const element of root.querySelectorAll("[data-presentation-edit]")){const path=element.dataset.presentationEdit;if(!PRESENTATION_FIELDS.some(field=>field.path===path&&!field.type))continue;pendingUserValues={...pendingUserValues,[path]:element.innerText};}for(const input of root.querySelectorAll("[data-user-value]")){const field=PRESENTATION_FIELDS.find(item=>item.path===input.dataset.userValue);if(!field)continue;pendingUserValues={...pendingUserValues,[field.path]:field.type==="boolean"?input.checked:Number(input.value)};}pendingUserValues=normalizeUserPresentationConfig({schema:"everbliss-user-config-v1",schemaVersion:3,values:pendingUserValues}).values;return pendingUserValues;}
async function saveEdits(){readUserConfigFromEditor();overrides=normalizeUserPresentationConfig(await saveUserOverrides({schema:"everbliss-user-config-v1",schemaVersion:3,layer:"USER_OVERRIDE",values:pendingUserValues}));userEdit=true;userEditing=false;previewMode=false;render();}
function showNotice(title,body){document.querySelector("#notice-title").textContent=title;document.querySelector("#notice-content").innerHTML=body;dialog.showModal();}

// Update the projection without replacing the focused amount or range input.
root.addEventListener("input",event=>{
 const el=event.target;
 if(el.matches('[data-oala-range]')){
   state.oala.selectedPolicyYear=Number(el.value);updateOalaProjectionView();persist();return;
 }
 if(!el.matches('[data-oala-spending], [data-oala-custom-premium]'))return;
 const formatted=formatAssessmentInput(el.value,el.selectionStart);
 el.value=formatted.value;el.setSelectionRange(formatted.caret,formatted.caret);
 const value=parseAssessmentAmount(el.value);
 if(el.matches('[data-oala-spending]')){
   state.oala.monthlySpending=value;updateOalaProjectionView();persist();return;
 }
 const range=currentOalaArrangement().range;
 const valid=el.value.trim()===''||(value!==null&&range.available&&value>=range.min&&value<=range.max);
 const status=root.querySelector('#oala-premium-status');
 if(status)status.textContent=valid?'':'請輸入可行保費範圍內的金額。';
 el.setAttribute('aria-invalid',String(!valid));
 const next=root.querySelector('[data-action="oala-benefits"]');if(next)next.disabled=!valid;
 if(!valid){const projection=root.querySelector('#oala-projection');if(projection)projection.hidden=true;return;}
 state.oala.manualPremium=value;
 const projection=root.querySelector('#oala-projection');if(projection)projection.hidden=false;
 updateOalaProjectionView();persist();
});
root.addEventListener("beforeinput",event=>{const el=event.target;if(!el.matches("input[data-oala]")||el.type==="number"||el.selectionStart!==el.selectionEnd)return;const result=deleteAcrossSeparator(el.value,el.selectionStart,event.inputType);if(!result)return;event.preventDefault();el.value=result.value;el.setSelectionRange(result.caret,result.caret);el.dispatchEvent(new Event("input",{bubbles:true}));});
root.addEventListener("input",event=>{if(event.target.matches("[data-field], [data-oala]")){if(event.target.id==="hkdPerUsd"||event.target.id==="issueAge"||event.target.id==="gender")return;if(event.target.classList.contains("money"))formatInput(event.target);if(event.target.matches("input[data-oala]:not([type=number])")){const el=event.target;const f=formatAssessmentInput(el.value,el.selectionStart);el.value=f.value;el.setSelectionRange(f.caret,f.caret);}if(state.page==="oala"||state.page==="oalaInputs"){readOalaInputs();if(state.page==="oala")updateOalaResults();}else {readJourneyInputs();if(state.page==="plan")updatePremiumFeatureHints();}if(state.page==="income")updateRetirementGap();if(state.page==="liquidity"&&event.target.dataset.field==="liquidReserve")state.liquidReserveNeedsReview=false;if(state.page==="liquidity")updateLiquiditySummary();if(state.page==="plan"&&event.target.dataset.field==="premiumHkd")state.manualPremium=true;if(state.page==="plan"&&event.target.dataset.field==="desiredLifetimeMonthlyHkd")state.manualPension=true;persist();}});
root.addEventListener("input",event=>{if(!event.target.matches("[data-admin-filter]"))return;adminFilters[event.target.dataset.adminFilter]=event.target.value;const card=event.target.closest(".panel");const filterRoot=card?.querySelector(".admin-record-list");if(filterRoot){const values=Object.fromEntries([...card.querySelectorAll("[data-admin-filter]")].map(input=>[input.dataset.adminFilter,input.value]));filterRoot.querySelectorAll("[data-admin-record]").forEach(row=>{const visible=Object.entries(values).every(([field,value])=>!value||row.dataset[field]===String(value));row.hidden=!visible;});}});
root.addEventListener("change",event=>{if(!event.target.matches('[data-mode]'))return;state.oala.arrangementMode=event.target.value;render();});

root.addEventListener("change",async event=>{if(!event.target.matches("[data-reserve-unknown]"))return;state.liquidReserveUnknown=event.target.checked;await persist();render();if(state.liquidReserveUnknown)showNotice("退休生活，可能比想像中更長。",`<p>其實好多人都未必知道，退休後要預留幾多年的生活費。</p><p>因為我哋唔知道退休生活會延續幾耐，而隨住日子一年一年過去，有幾多資產固然重要，但每個月有冇持續現金流，同樣值得考慮。</p><p>與其而家一定要決定留幾多年生活費，不如先睇吓，點樣令退休資產可以持續支持未來生活。</p><button class="button" data-action="close-dialog">繼續了解</button>`);});
root.addEventListener("input",event=>{if(event.target.matches("[data-presentation-edit], [data-user-value], [data-user-list-item]"))readUserConfigFromEditor();});
root.addEventListener("change",event=>{if(event.target.matches("[data-field]")){readJourneyInputs();if(state.page==="income")updateRetirementGap();if(state.page==="liquidity")updateLiquiditySummary();if(state.page==="plan")updatePremiumFeatureHints();persist();}if(event.target.matches("[data-oala]")){readOalaInputs();if(state.page==="oala")updateOalaResults();persist();}});
root.addEventListener("blur",event=>{if(event.target.matches("[data-field]")){readJourneyInputs();persist();}if(event.target.matches("[data-oala]")){readOalaInputs();persist();}},{capture:true});
root.addEventListener("toggle",event=>{if(event.target.matches("[data-comparison]"))comparisonOpen=event.target.open;},true);
root.addEventListener("click",async event=>{
  const zoomTrigger=event.target.closest("[data-feature-image]");if(zoomTrigger){const src=zoomTrigger.dataset.featureImage,alt=zoomTrigger.dataset.featureAlt||"產品圖片";const dialog=document.createElement("dialog");dialog.className="feature-image-dialog";const img=document.createElement("img");img.src=src;img.alt=alt;const close=document.createElement("button");close.type="button";close.className="button";close.textContent="關閉圖片";close.addEventListener("click",()=>dialog.close());dialog.append(img,close);dialog.addEventListener("click",e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();});dialog.addEventListener("close",()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();return;}

  const listMove=event.target.closest("[data-list-move]");if(listMove&&userEdit&&userEditing&&!previewMode){event.preventDefault();event.stopPropagation();readUserConfigFromEditor();const list=[...(pendingUserValues["j01.concernChoices"]||[])],index=Number(listMove.dataset.listIndex),next=index+(listMove.dataset.listMove==="up"?-1:1);if(next>=0&&next<list.length){[list[index],list[next]]=[list[next],list[index]];pendingUserValues={...pendingUserValues,"j01.concernChoices":list};render();}return;}
  if(userEdit&&userEditing&&!previewMode&&event.target.closest("[contenteditable=true]")){event.preventDefault();event.stopPropagation();return;}if(userEdit&&userEditing&&!previewMode&&event.target.closest("[data-user-value]")){event.preventDefault();event.stopPropagation();readUserConfigFromEditor();render();return;}
  const resetSection=event.target.closest("[data-reset-section]");if(resetSection&&userEdit){readUserConfigFromEditor();pendingUserValues=resetPresentationSection(pendingUserValues,resetSection.dataset.resetSection);render();return;}
  const publishJourney=event.target.closest("[data-admin-journey-publish]");
  if(publishJourney&&authorizedAdminSession?.authorized){
    const text=root.querySelector("[data-admin-journey-json]")?.value||"";
    try{
      const values=JSON.parse(text);
      if(!validateCloudJourney({success:true,presentation:{schema:"everbliss-journey-presentation-v1",values}}))throw Error("設定格式不正確，請檢查每個欄位。");
      const response=await fetch(officialEndpoint,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({action:"publishJourneyPresentation",appId:"everbliss",session:authorizedAdminSession.session,expectedValues:adminDataset?.journeyPresentation?.values,values}),cache:"no-store"});
      const result=await response.json();if(!response.ok||result.success!==true)throw Error(result.status==="CONFLICT"?"資料已在其他地方更改，請重新載入。":result.error||"發布失敗");
      adminDataset.journeyPresentation=result.presentation;adminDraftError="";render();showNotice("已發布旅程設定","已完成試算表讀回核對。");
    }catch(error){adminDraftError=error.message;const message=root.querySelector("[data-journey-error]");if(message)message.textContent=adminDraftError;else{const el=document.createElement("p");el.className="alert";el.dataset.journeyError="";el.textContent=adminDraftError;publishJourney.after(el);}}
    return;
  }
  const adminTab=event.target.closest("[data-admin-domain]");if(adminTab&&authorizedAdminSession){activeAdminDomain=adminTab.dataset.adminDomain;selectedAdminRecordId="";render();return;}
  const adminEdit=event.target.closest("[data-admin-edit]");if(adminEdit&&authorizedAdminSession){selectedAdminRecordId=adminEdit.dataset.adminEdit;render();return;}
  const saveAdminDraft=event.target.closest("[data-admin-draft-save]");if(saveAdminDraft&&authorizedAdminSession){
    const datasetKey=({product:"productConfig",income:"incomeRates",surrender:"surrenderMultipliers",death:"deathMultipliers",sources:"officialSources",audit:"auditLog"})[activeAdminDomain];
    const rawRows=adminDataset?.[datasetKey];const rows=Array.isArray(rawRows)?rawRows:activeAdminDomain==="product"&&rawRows&&typeof rawRows==="object"?Object.entries(rawRows).map(([key,value])=>({key,value})):[];const row=rows.find(item=>String(item.record_id??item.source_id??item.key??[item.issue_age,item.gender,item.mode,item.policy_year].filter(value=>value!==undefined).join("|"))===selectedAdminRecordId);
    if(!row){adminDraftError="找不到可編輯的穩定 Official record。";render();return;}
    try{for(const fieldInput of root.querySelectorAll("[data-admin-edit-field]")){const field=fieldInput.dataset.adminEditField;const oldValue=row[field]??"";const raw=fieldInput.value;const newValue=fieldInput.type==="number"?Number(raw):raw;adminDraft=addAdminDraftChange(adminDraft,{domain:activeAdminDomain,recordId:selectedAdminRecordId,field,oldValue,newValue,sourceFile:row.source_file,scenarioId:[row.issue_age,row.gender,row.mode].filter(value=>value!==undefined).join("|")});}adminDraftError="";}catch(error){adminDraftError=error.message;}render();return;
  }
  const publishAdmin=event.target.closest("[data-admin-publish]");if(publishAdmin&&authorizedAdminSession){
    const response=await publishAdminDraft({draft:adminDraft,session:authorizedAdminSession,connector:async request=>{const result=await fetch(officialEndpoint,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({...request,session:authorizedAdminSession.session}),cache:"no-store"});return result.json();}});
    if(response.status==="PUBLISHED"&&response.dataset){try{const refreshed=await fetch(officialEndpoint,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({action:"getAdminOfficialDataset",appId:"everbliss",session:authorizedAdminSession.session}),cache:"no-store"});const payload=await refreshed.json();if(refreshed.ok&&payload.success===true)adminDataset=payload.dataset;}catch{}adminDraft=createAdminDraft({datasetMeta:adminDataset?.datasetMeta});selectedAdminRecordId="";adminDraftError="";}
    else adminDraftError=response.status==="CONFLICT"?"Dataset 版本已更新；草稿保留，請重新載入 Official 資料後核對。":response.reason||response.validation?.errors?.join("；")||"發佈未完成。";
    render();return;
  }
  const benefit=event.target.closest("[data-oala-benefit]");
  if(benefit){
    const scene=Number(benefit.dataset.oalaBenefit);
    if(!oalaBenefitOptions().some(v=>v.scene===scene))return;
    const selected=selectedOalaBenefits().map(v=>v.scene);
    state.oala.selectedBenefits=selected.includes(scene)?selected.filter(v=>v!==scene):[...selected,scene];
    render();await persist();return;
  }
  const oalaMode=event.target.closest("[data-oala-mode]");
  if(oalaMode){
    const o=state.oala;if(o.accumulation!==oalaMode.dataset.oalaMode)o.summaryYears=null;
    o.accumulation=oalaMode.dataset.oalaMode;o.selectedPolicyYear=o.accumulation==='deferred'?6:1;
    if(!currentOalaArrangement().available)o.manualPremium=null;
    await persist();render();return;
  }
  const resultMode=event.target.closest("[data-result-mode]");
  if(resultMode){if(selectResultMode(resultMode.dataset.resultMode)){await persist();render();}return;}
  const calcMode=event.target.closest("[data-plan-calculation]");if(calcMode){readJourneyInputs();state.planCalculationMode=calcMode.dataset.planCalculation==="income"?"income":"premium";await persist();render();return;}
  const multi=event.target.closest("[data-multi-choice]");if(multi){const field=multi.dataset.multiChoice;const value=multi.dataset.value;const selected=Array.isArray(state[field])?state[field]:[];state[field]=selected.includes(value)?selected.filter(x=>x!==value):[...selected,value];if(field==="concerns")state.concern=state[field][0]||null;await persist();render();return;}
  const actionEl=event.target.closest("[data-action]");const choiceEl=event.target.closest("[data-choice]");
  if(choiceEl){const field=choiceEl.dataset.choice;const value=choiceEl.dataset.value;if(field==="concern"){const selected=present()["j01.concernChoices"][Number(value)];state.concern=state.concern===selected?"":selected;}else state[field]=value;await persist();render();return;}
  const oalaYearEl=event.target.closest("[data-oala-year], [data-oala-jump]");
  if(oalaYearEl){state.oala.selectedPolicyYear=n(oalaYearEl.dataset.oalaYear??oalaYearEl.dataset.oalaJump);updateOalaProjectionView();await persist();return;}
  const outcomeEl=event.target.closest("[data-outcome]");const yearEl=event.target.closest("[data-year]");if(outcomeEl){state.selectedOutcomeView=outcomeEl.dataset.outcome;await persist();render();return;}if(yearEl){state.selectedPolicyYear=n(yearEl.dataset.year);state.selectedPolicyYearTouched=true;await persist();render();const selected=root.querySelector(`[data-year="${state.selectedPolicyYear}"]`);const scroller=selected?.parentElement;if(selected&&scroller){scroller.scrollLeft=selected.offsetLeft-scroller.offsetLeft-scroller.clientWidth/2+selected.offsetWidth/2;selected.focus({preventScroll:true});}return;}
  if(!actionEl)return;const action=actionEl.dataset.action;
  if(action==="oala-back"){return setPage(state.page==="oalaSummary"?"oalaBenefits":state.page==="oalaBenefits"?"oalaResult":state.page==="oalaResult"?"oalaInputs":state.page==="oalaInputs"?"oalaPitch":state.page==="oalaIntro"?"oalaPitch":"home");}
  if(action==="oala-toggle-year"){
   const a=currentOalaArrangement(),length=a.assessed?.outcome?.schedule?.length??0;
   state.oala.summaryYears=toggleSummaryYear(oalaSelectedYears(a),Number(state.oala.selectedPolicyYear)||1,length,a.input?.mode);
   if(state.page==="oalaSummary"){render();await persist();}else{updateOalaProjectionView();await persist();}return;
  }
  if(action==="oala-benefits"){if(!currentOalaArrangement().available)return;return setPage("oalaBenefits");}
  if(action==="oala-summary"){if(!oalaCustomerData())return;return setPage("oalaSummary");}
  if(action==="oala-results-page"){return setPage("oalaResult");}
  if(action==="oala-intro"){return setPage("oalaIntro");}
  if(action==="oala-inputs"){return setPage("oalaInputs");}
  if(action==="oala-apply-premium"){
    const amount=parseAssessmentAmount(root.querySelector('#oala-manual-premium')?.value);
    const o=state.oala;
    const range=idealPremiumRange({household:o.household,assets:o.currentAssets,income:o.currentMonthlyIncome,issueAge:Number(o.age),gender:o.gender??'F',mode:o.accumulation??'immediate',policyYear:o.accumulation==='deferred'?6:1,fx:getDisplayFxRate()});
    if(amount===null||!range.available||amount<range.min||amount>range.max){
      showNotice("請檢查自訂保費","請輸入符合最低保費、可用資產及財務入息限額的金額。");return;
    }
    state.oala.manualPremium=amount;
    state.oala.selectedPolicyYear=state.oala.accumulation==='deferred'?6:1;
    await persist();render();return;
  }
  if(action==="oala-reset-premium"){
    state.oala.manualPremium=null;state.oala.selectedPolicyYear=state.oala.accumulation==='deferred'?6:1;
    await persist();render();return;
  }
  if(action==="oala-results"){
    readOalaInputs();const o=state.oala;
    if(o.monthlySpending==null&&Number(state.desiredMonthlySpending)>0)o.monthlySpending=Number(state.desiredMonthlySpending);
    o.selectedPolicyYear=o.accumulation==='deferred'?6:1;
    if(!Number.isInteger(Number(o.age))||Number(o.age)<65||Number(o.age)>75||!['single','couple'].includes(o.household)||parseAssessmentAmount(o.currentAssets)===null||parseAssessmentAmount(o.currentMonthlyIncome)===null){showNotice("請檢查輸入資料","請填妥年齡、家庭身份、現有資產及每月收入。");return;}
    oalaSettingsOpen=false;await persist();return setPage("oalaResult");
  }
  if(action==="oala-update-settings"){
    readOalaInputs();const o=state.oala;
    if((o.monthlySpending!==""&&o.monthlySpending!==null&&parseAssessmentAmount(o.monthlySpending)===null)||!Number.isFinite(Number(o.bankAnnualInterestPct))||Number(o.bankAnnualInterestPct)<0||Number(o.bankAnnualInterestPct)>50){showNotice("請檢查試算設定","請輸入有效生活費及利率。");return;}
    o.selectedPolicyYear=o.accumulation==='deferred'?6:1;
    oalaSettingsOpen=true;await persist();render();return;
  }
  if(action==="accept-ideal"){readOalaInputs();const range=idealPremiumRange(idealInput());const amount=idealDraft;if(!range.available||amount===null||amount<range.min||amount>range.max){showNotice('請檢查保費','請輸入可行範圍內的保費。');return;}state.oala.acceptedIdealPremium=amount;state.oala.acceptedIdealInputs=idealArrangementKey(idealInput());await persist();render();return;}
  if(action==="use-integrated-ideal"){readJourneyInputs();readOalaInputs();const o=state.oala;const r=idealPremiumRange({household:o.household,assets:o.currentAssets,income:o.currentMonthlyIncome,issueAge:getOalaIssueAge(),gender:state.gender,mode:state.accumulation,policyYear:state.accumulation==='deferred'?6:1,fx:getDisplayFxRate()});if(!r.available){showNotice("暫未有可行保費","請檢查可評估資產及入息資料。");return;}state.premiumHkd=r.suggested;await persist();render();return;}
  if(action==="start"){return startJourney();}
  if(action==="page"){if(actionEl.dataset.page==="admin"){state.page="adminBlocked";}else setPage(actionEl.dataset.page);return;}
  if(action==="home")return setPage("home");
  if(action==="back")return previous();
  if(action==="next"){readJourneyInputs();if(state.journeyStep==="liquidity"){if([state.totalRetirementAssets,state.liquidReserve,state.journeyDesiredPensionHkd].some(value=>!Number.isFinite(Number(value))||Number(value)<0)){showNotice("請檢查金額","金額必須為零或以上。");return;}if(state.liquidReserveNeedsReview){showNotice("請檢查保留金額","請重新輸入希望保留的金額。");return;}if(n(state.liquidReserve)>n(state.totalRetirementAssets)){showNotice("請檢查保留金額","保留金額不可超過退休資產總額。");return;}if(!state.manualPremium)state.premiumHkd=currentReserveSummary().available;if(!state.manualPension)state.desiredLifetimeMonthlyHkd=n(state.journeyDesiredPensionHkd);}if(state.journeyStep==="plan"){if(state.planCalculationMode==="income"){const r=retirementTargetEstimate();if(!r.available){showNotice("無法計算目標長糧","請輸入有效每月長糧；若超過可試算範圍，請降低目標。");return;}state.calculatedIncomePremiumHkd=r.premiumHkd;}const activePremium=state.planCalculationMode==="income"?state.calculatedIncomePremiumHkd:state.premiumHkd;const validation=validatePlanPremiumHkd(activePremium,getDisplayFxRate());if(state.planCalculationMode==="income")state.premiumBeforeIncome=state.premiumHkd;if(!validation.valid){const rate=getDisplayFxRate();const min=rate?`HK$${money(25000*rate)}`:"最低保費";const max=rate?`HK$${money(4000000*rate)}`:"最高保費";const message=validation.reason==="REQUIRED"?"請輸入投入年金保費（HKD）。":validation.reason==="FX_UNAVAILABLE"?"目前未能載入試算設定，請稍後再試。":`輸入金額${validation.reason==="BELOW_MINIMUM"?"低於":"高於"}目前可試算範圍（${min}–${max}）。`;showNotice("請檢查投入金額",message);return;}state.premiumHkd=validation.premiumHkd;scenarioReady=true;state.scenarioReady=true;}await persist();advance();return;}
  if(action==="poster-download"||action==="poster-share"){
    if(!preparedSummaryPoster)return;
    try{if(state.page==="oalaSummary")await shareRetirementPoster(preparedSummaryPoster,action==="poster-share","EverBliss-長者生活津貼總結.png","長者生活津貼及每月收入總結");
    else await shareRetirementPoster(preparedSummaryPoster,action==="poster-share");}
    catch(error){if(error?.name!=="AbortError")showNotice("未能生成 PNG","請稍後再試。");}
    return;
  }
  if(action==="summary"){state.page="summary";state.journeyStep="summary";await persist();render();return;}
  if(action==="restart"){state=createInitialState();scenarioReady=false;await persist();render();return;}
  if(action==="preview"){readUserConfigFromEditor();previewMode=true;userEditing=false;render();return;}
  if(action==="edit-again"){previewMode=false;userEditing=true;render();return;}
  if(action==="begin-edit"){userEditing=true;previewMode=false;pendingUserValues={...overrides.values};render();return;}
  if(action==="save-overrides")return saveEdits();
  if(action==="reset-current-section"){readUserConfigFromEditor();const section=({home:"HOME",concern:"J01 CONCERN",sources:"SCENARIO",reflection:"SCENARIO",importance:"SCENARIO",oalaBenefits:"OALA",income:"J02 INCOME",liquidity:"J03 LIQUIDITY",concept:"J04 CONCEPT",timing:"J05 TIMING",plan:"J06 PLAN",result:"J07 RESULT",summary:"J08 SUMMARY",features:"FEATURES",oala:"OALA"})[state.page];if(section)pendingUserValues=resetPresentationSection(pendingUserValues,section);render();return;}
  if(action==="reset-overrides"){pendingUserValues={};await clearUserOverrides();overrides=normalizeUserPresentationConfig({});previewMode=false;userEditing=true;render();return;}
  if(action==="close-dialog")dialog.close();
});

document.addEventListener("click",event=>{if(event.target.closest("[data-action='close-dialog']"))dialog.close();});
dialog.addEventListener("close",()=>{if(state.page==="liquidity")root.querySelector("[data-reserve-unknown]")?.focus();});
async function init(){
  const release=window.EVERBLISS_RELEASE||{};
  officialEndpoint=window.EVERBLISS_CONFIG?.officialEndpoint||release.officialEndpoint||"";
  const endpoint=officialEndpoint;
  document.querySelector("#app-version").textContent=release.version||document.querySelector("#app-version").textContent;
  const entry=entryMode;
  if(entry==="admin"){
    root.innerHTML='<section class="content-page"><div class="panel"><div class="data-status">AVA ADMIN</div><h1>正在驗證管理工作階段</h1><p>請稍候。</p></div></section>';
    scheduleReleaseChecks(release);
    try{
      authorizedAdminSession=await establishAdminSession({location,opener:window.opener,postMessage:(message,origin)=>window.opener?.postMessage(message,origin),waitForProof:()=>receiveAdminProof(),exchangeProof:adminExchangeFromConfiguredEndpoint(endpoint)});
    }catch{authorizedAdminSession={authorized:false,reason:"ADMIN_CONNECTOR_UNAVAILABLE"};}
    if(authorizedAdminSession?.authorized){
      try{const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({action:"getAdminOfficialDataset",appId:"everbliss",session:authorizedAdminSession.session}),cache:"no-store"});const payload=await response.json();if(response.ok&&payload.success===true)adminDataset=payload.dataset;}catch{/* authorized session remains read-only if Official read is unavailable */}
      adminDraft=createAdminDraft({datasetMeta:adminDataset?.datasetMeta});
      state.page="admin";activeAdminDomain="product";render();return;
    }
    root.innerHTML=`<section class="content-page"><div class="journey-top"><a class="back-button" href="https://ivancww.github.io/avaplatform/?avaSurface=admin" rel="noopener">${icon("back")} 返回 AVA Studio</a></div><div class="panel"><div class="data-status">ADMIN ACCESS DENIED · FAIL CLOSED</div><h1>未能驗證管理工作階段</h1><p>EverBliss 只接受 AVA Studio 的 ava-admin-session-v1 單次 ticket、nonce 及瀏覽器 proof，並須由 EverBliss server-side connector 再驗證。查詢參數本身不會授予權限。</p><p>目前狀態：${html(authorizedAdminSession?.reason||"ADMIN_CONNECTOR_UNAVAILABLE")}。官方資料連線尚未部署。</p></div></section>`;
    return;
  }
  await startLocalFirst({
    loadLocal:()=>Promise.all([loadAppState(),loadUserOverrides(),loadLastKnownGoodOfficial(),loadLastKnownGoodProductConfig()]),
    activateLocal:([saved,storedOverrides,lastKnownGood,storedConfig])=>{
      try {cloudJourney=validateCloudJourney(JSON.parse(localStorage.getItem("ava:everbliss:journey-cloud-lkg:v1")||"null"));}catch{}
      const official=resolveLocalOfficialDataset(lastKnownGood);
      setOfficialCalculationDataset(official.dataset);
      const localConfig=resolveLocalProductConfig({lastKnownGood:storedConfig,fallback:{hkd_per_usd_calculation_rate:fxConfig.rate}});
      runtimeHkdPerUsd=localConfig.hkdPerUsd;
      if(cloudJourney)stepOrder.splice(0,stepOrder.length,...cloudJourney.retirementRouting);
      if(saved){state={...createInitialState(),...migrateRetirementJourney(saved),...(saved.premiumHkd===0?{premiumHkd:0}:restorePlanInputs(saved,runtimeHkdPerUsd)),oala:{...createInitialState().oala,...saved.oala}};delete state.annuityAllocationHkd;delete state.premiumUsd;delete state.hkdPerUsd;delete state.oala.annuityPremium;delete state.oala.annuityMonthlyIncome;scenarioReady=Boolean(saved.scenarioReady||["result","summary"].includes(saved.page));state.scenarioReady=scenarioReady;}
      overrides=normalizeUserPresentationConfig(storedOverrides);pendingUserValues={...overrides.values};
      state=resetNavigationForAvaEntry(state,location.search);if(entryMode==="user"){userEdit=true;userEditing=true;previewMode=false;state.page="home";}else if(!saved?.page)state.page="home";
      if(["hkComparison","admin","adminBlocked","userEditor"].includes(state.page))state.page="home";if(state.page==="hkComparison"&&!appDefaults.showHongKongAnnuityComparison)state.page="home";
      state.scenarioReady=scenarioReady;
    },
    render,
    schedule:scheduleAfterPaint,
    refreshCloud:()=>Promise.allSettled([
      fetchCloudJourney(endpoint).then(config=>{if(config){applyCloudJourney(config);void persist();try{localStorage.setItem("ava:everbliss:journey-cloud-lkg:v1",JSON.stringify({success:true,presentation:{schema:"everbliss-journey-presentation-v1",values:config}}));}catch{}if(!userEditing)render();}}),
      fetchHKAnnuityRates(endpoint).then(rates=>{hkAnnuityRates=rates;if(state.page==="result")render();}),
      resolveOfficialDataset({endpoint,loadLastKnownGood:loadLastKnownGoodOfficial,saveLastKnownGood:saveLastKnownGoodOfficial}).then(official=>{
        if(official.source==="VALID_CLOUD_OFFICIAL"){
          setOfficialCalculationDataset(official.dataset);
          if(["result","summary"].includes(state.page))render();
        }
      }),
      resolveProductConfig({endpoint,fallback:{hkd_per_usd_calculation_rate:fxConfig.rate},saveLastKnownGood:saveLastKnownGoodProductConfig}).then(productConfig=>{
        if(productConfig.source==="VALID_CLOUD_PRODUCT_CONFIG"){
          const changed=runtimeHkdPerUsd!==productConfig.hkdPerUsd;
          runtimeHkdPerUsd=productConfig.hkdPerUsd;
          if(changed&&["result","summary","oala"].includes(state.page))render();
        }
      })
    ])
  });
  void persist();
  scheduleReleaseChecks(release);
}
let serviceWorkerRegistration=null;
let pendingUpdateBuildId="";
let releaseChecksScheduled=false;
function scheduleReleaseChecks(release){if(releaseChecksScheduled)return;releaseChecksScheduled=true;const checkRelease=()=>void (async()=>{let registration=serviceWorkerRegistration;try{registration ||= await navigator.serviceWorker?.getRegistration?.();}catch{}await checkDeployedRelease({current:release,registration,onUpdateDetected:deployed=>{pendingUpdateBuildId=deployed.buildId||"";}});})();scheduleAfterPaint(()=>{registerServiceWorker();checkRelease();document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")checkRelease();});});}
function registerServiceWorker(){if(!( "serviceWorker" in navigator))return;navigator.serviceWorker.addEventListener("message",event=>{if(event.data?.type==="EVERBLISS_SHELL_UPDATED")applyShellUpdate(event.data.buildId);});navigator.serviceWorker.addEventListener("controllerchange",()=>{if(pendingUpdateBuildId)applyShellUpdate(pendingUpdateBuildId);});navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).then(reg=>{serviceWorkerRegistration=reg;reg.update().catch(()=>{});if(reg.waiting)reg.waiting.postMessage({type:"EVERBLISS_SKIP_WAITING"});}).catch(()=>{});}
function applyShellUpdate(buildId){const runningBuild=window.EVERBLISS_RELEASE?.buildId;if(claimForcedReload(buildId,runningBuild,sessionStorage))location.reload();}


init();


