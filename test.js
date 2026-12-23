const {sample,verify,schemas}=require('./engine'),test=require('node:test'),assert=require('node:assert/strict');
for(const type in schemas)for(const [mode,decision] of Object.entries({clean:'PASS',fault:'BLOCK',gap:'UNVERIFIED'}))
 test(type+' '+mode,()=>assert.equal(verify(sample(type,mode)).decision,decision));
for(const [name,mutate,expected='BLOCK',type='ECP'] of [
 ['missing evidence',b=>delete b.before,'UNVERIFIED'],
 ['control count',b=>b.rules.afterCount++,'UNVERIFIED'],
 ['self review',b=>b.rules.reviewer=b.rules.agent],
 ['invalid date',b=>b.after[1].start=b.approved[0].start='2027-02-29'],
 ['wrong company',b=>b.rules.companies=['2000']],
 ['conflict',b=>b.log.push({...b.log[0],agent:'other'})],
 ['failed log',b=>b.log[0].status='FAILED','UNVERIFIED'],
 ['different run',b=>b.log[0].run='other','UNVERIFIED'],
 ['empty scope',b=>b.rules.companies=[],'UNVERIFIED'],
 ['unapproved deletion',b=>b.after.shift()],
 ['unapproved creation',b=>b.after.push({...b.after[0],id:'new'})],
 ['duplicate',b=>b.after.push(b.after[0])],
 ['missing fields',b=>delete b.before[0].company],
 ['transport drift',b=>b.after[1].transport='OTHER'],
 ['bad salary',b=>b.after[1].salaryPence=b.approved[0].salaryPence='NaN','BLOCK','Migration'],
 ['bad manager',b=>b.after[1].manager=b.approved[0].manager='none','BLOCK','Migration'],
 ['cycle',b=>b.after[1].manager=b.approved[0].manager='P101','BLOCK','Migration'],
 ['duplicate payment',b=>b.after[1].payment=b.approved[0].payment='TRX-0','BLOCK','Payroll'],
 ['invalid net',b=>b.after[1].netPence=b.approved[0].netPence='3.5','UNVERIFIED','Payroll']
])test(name,()=>{const b=sample(type,'clean');mutate(b);assert.equal(verify(b).decision,expected)});
test('offsetting errors',()=>{const b=sample('Payroll','clean');b.after[1].netPence='305001';b.after[2].netPence='304999';const r=verify(b);assert.equal(r.deltaPence,'0');assert.equal(r.decision,'BLOCK')});
test('50k rows',()=>{const b=sample('ECP','clean');for(let i=0;i<50000;i++){
 let id='X'+i;b.approved.push({...b.approved[0],id});b.after.push({...b.approved.at(-1)});b.log.push({...b.log[0],id})
}b.rules.approvedCount+=50000;b.rules.afterCount+=50000;assert.equal(verify(b).decision,'PASS');b.after.at(-1).processing='X';assert.equal(verify(b).decision,'BLOCK')});
