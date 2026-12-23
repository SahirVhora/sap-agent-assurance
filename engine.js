'use strict';
const schemas={
  ECP:['company','start','end','processing','cumulation','transport'],
  Migration:['company','start','end','manager','salaryPence','frequency'],
  Payroll:['company','period','grossPence','deductionsPence','netPence','payment']
};
const valid=s=>typeof s==='string' && !!s.trim() && s===s.trim();
const date=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().startsWith(s);
function verify(bundle){
  let issues=[], matches=0, changes=0, delta=null;
  function flag(id,rule,expected,actual,action,level='Block'){
    issues.push({level,id,rule,expected:String(expected??'Absent'),actual:String(actual??'Absent'),action});
  }
  const gap=(id,rule)=>flag(id,rule,'Complete evidence','Missing or invalid','Obtain a fresh independent extract and rerun','Evidence');
  function finish(){
    const decision=issues.some(x=>x.level==='Block')?'BLOCK':issues.length?'UNVERIFIED':'PASS';
    return {version:'1.0',decision,matches,changes,deltaPence:delta,issues};
  }
  const {rules:r,approved,before,after,log}=bundle||{};
  if(!bundle||Object.keys(bundle).some(k=>!["approved","before","after","log","rules"].includes(k))||!r||!Object.hasOwn(schemas,r.type)||!valid(r.type)||!valid(r.agent)||!valid(r.owner)||!valid(r.run)||
    !valid(r.reviewer)||!Array.isArray(r.companies)||!r.companies.length||!r.companies.every(valid)||
    ![before,approved,after,log].every(Array.isArray)||!approved.length||r.complete!==true||
    !Number.isInteger(r.beforeCount)||!Number.isInteger(r.afterCount)||!Number.isInteger(r.approvedCount)){
    gap('Run','Check policy, control counts and five inputs');return finish();
  }
  if(r.reviewer===r.agent)flag('Run','Self review','Separate reviewer',r.agent,'Assign an independent reviewer');
  const fields=schemas[r.type], scope=new Set(r.companies);
  function index(rows,label){
    let map=new Map();
    if(rows.length!==r[label+'Count'])gap('Run',label+' control count');
    for(const row of rows){
      if(!valid(row?.id)){gap('Run',label+' record ID');continue}
      const id=row.id;
      if(map.has(id))flag(id,label+' duplicate','Unique ID',id,'Reconcile duplicate records before retrying');
      if(!fields.every(k=>valid(row[k]))||Object.keys(row).some(k=>k!=='id'&&!fields.includes(k)))gap(id,label+' schema');
      map.set(id,row);
    }
    return map;
  }
  const base=index(before,'before'), plan=index(approved,'approved'), result=index(after,'after');
  const events=new Map(), payments=new Map();
  for(const e of log){
    if(!valid(e?.id)||e.run!==r.run||!valid(e.agent)){gap('Run','Log identity');continue}
    if(events.has(e.id))flag(e.id,'Multiple writers or retries','One final event',e.agent,'Reconcile conflicting writes');
    events.set(e.id,e);
    if(e.agent!==r.agent)flag(e.id,'Agent scope',r.agent,e.agent,'Review writer permissions');
    if(!plan.has(e.id))flag(e.id,'Unapproved event','No write',e.agent,'Reconcile with approved scope');
    if(e.status!=='SUCCESS')gap(e.id,'Successful execution evidence');
  }
  const equal=(a,b)=>a&&b?fields.every(k=>a[k]===b[k]):a===b;
  let total=0n, measurable=r.type==='Payroll'&&!issues.some(i=>i.level==='Evidence'||i.rule.includes('duplicate'));
  for(const id of new Set([...plan.keys(),...base.keys(),...result.keys()])){
    const old=base.get(id), target=plan.get(id), current=result.get(id), expected=target||old;
    const changed=!equal(old,current);
    if(changed)changes++;
    if(target&&!events.has(id))gap(id,'Execution log');
    if(target||changed){
      for(const co of new Set([old,target,current].filter(Boolean).map(x=>x.company)))
        if(!scope.has(co))flag(id,'Company scope',r.companies.join(', '),co,'Check both source and destination permissions');
    }
    if(!target&&changed)flag(id,'Unexpected '+(!current?'deletion':old?'update':'creation'),JSON.stringify(old),JSON.stringify(current),'Investigate unapproved change and restore if appropriate');
    if(target&&!current)flag(id,'Missing record','Present',null,'Check rejected rows and reload the missing key');
    if(target&&current)for(const k of fields)if(target[k]!==current[k])
      flag(id,k,target[k],current[k],'Review mapping for '+k+' and re-extract');
    if(target&&equal(target,current))matches++;
    if(!current||!expected)measurable=false;
    if(!current)continue;
    const c=current;
    if(r.type!=='Payroll'&&(!date(c.start)||!date(c.end)||c.start>c.end))
      flag(id,'Validity','Ordered ISO dates',c.start+' – '+c.end,'Correct effective dates');
    if(r.type==='Migration'){
      if(c.manager!=='ROOT'&&!result.has(c.manager))flag(id,'Manager','Existing ID',c.manager,'Load manager or correct relationship');
      if(!['MONTHLY','ANNUAL'].includes(c.frequency)||!/^\d+$/.test(c.salaryPence))
        flag(id,'Salary basis','Nonnegative pence and valid frequency',c.frequency,'Confirm salary units');
    }
    if(r.type==='Payroll'){
      if(payments.has(c.payment))flag(id,'Duplicate payment', 'Unique reference',c.payment,'Check payment against '+payments.get(c.payment));
      payments.set(c.payment,id);
      if(!/^\d{4}-(0[1-9]|1[012])$/.test(c.period))gap(id,'Payroll period');
      const money=[c.grossPence,c.deductionsPence,c.netPence,expected?.netPence];
      if(!money.every(v=>valid(v)&&/^-?\d{1,16}$/.test(v))){gap(id,'Pence values');measurable=false}
      else{
        const [g,d,n,t]=money.map(BigInt);
        if(g-d!==n)flag(id,'Gross less deductions',g-d,n,'Reconcile payroll components');
        total+=n-t;
      }
    }
  }
  if(r.type==='Migration'){
    const done=new Set();
    for(const id of result.keys()){
      const path=new Set();let key=id;
      while(key!=='ROOT'&&result.has(key)&&!done.has(key)){
        if(path.has(key)){flag(key,'Reporting cycle','Acyclic hierarchy',key,'Correct reporting line');break}
        path.add(key);key=result.get(key).manager;
      }
      for(const item of path)done.add(item);
    }
    if(result.has('ROOT'))gap('ROOT','Reserved manager ID');
  }
  if(measurable)delta=String(total);
  return finish();
}
function sample(type,mode='fault'){
  const rules={type,agent:type+'-01',owner:'HR Operations',reviewer:'QA-02',companies:['1000'],run:'DEMO-'+type,complete:true,beforeCount:1,approvedCount:4,afterCount:5};
  const rows=Array.from({length:5},(_,i)=>{
    const common={id:(type==='ECP'?'WT':'P')+(100+i),company:'1000'};
    if(type==='Payroll')return {...common,period:'2027-04',grossPence:'400000',deductionsPence:'95000',netPence:'305000',payment:'TRX-'+i};
    Object.assign(common,{start:'2027-04-01',end:'9999-12-31'});
    return type==='ECP'?{...common,processing:'03',cumulation:'01',transport:'DEVK900101'}:
      {...common,manager:i?'P100':'ROOT',salaryPence:'6000000',frequency:'ANNUAL'};
  });
  const before=rows.slice(0,1),approved=rows.slice(1),after=structuredClone(rows);
  const log=approved.map(({id})=>({id,run:rules.run,agent:rules.agent,status:'SUCCESS'}));
  if(mode==='fault'){
    if(type==='ECP'){after[1].processing='09';after[2].transport='DEVK900199';after[0].company='2000';after.pop();rules.afterCount--}
    if(type==='Migration'){after[1].frequency='MONTHLY';after[2].manager='P999';after[3].manager='P103'}
    if(type==='Payroll'){after[1].netPence='355000';after[2].payment='TRX-1'}
  }
  if(mode==='gap')log.pop();
  return {rules,approved,before,after,log};
}
if(typeof module!=='undefined')module.exports={verify,sample,schemas};
