"""Convert a trusted, normalised Excel workbook to evidence and run the shared engine."""
import json, subprocess, sys, tempfile
from pathlib import Path
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parent
PARTS = ('rules','approved','before','after','log')

def write(path, bundle, report=None):
    wb=Workbook()
    wb.remove(wb.active)
    def sheet(name, rows, fallback=()):
        ws=wb.create_sheet(name)
        keys=list(dict.fromkeys(k for row in rows for k in row)) or list(fallback)
        ws.append(keys)
        for row in rows:
            ws.append([row.get(k) for k in keys])
        for row in ws:
            for cell in row:
                if isinstance(cell.value,str):
                    if len(cell.value)>32767:
                        raise ValueError('Cell too long for Excel')
                    cell.data_type='s'
                    cell.number_format='@'
                cell.alignment=Alignment(vertical='top',wrap_text=True)
                if cell.row==1:
                    cell.fill=PatternFill('solid',fgColor='12394F')
                    cell.font=Font(color='FFFFFF',bold=True)
        for i,key in enumerate(keys,1):
            ws.column_dimensions[get_column_letter(i)].width=48 if key in ('action','expected','actual','rule') else 24
        ws.freeze_panes='B2'
        ws.auto_filter.ref=ws.dimensions
    if report:
        sheet('Decision',[{k:v for k,v in report.items() if k!='issues'}])
        sheet('Findings',report['issues'],['level','id','rule','expected','actual','action'])
    for part in PARTS:
        rows=bundle[part]
        if part=='rules':
            rows=[dict(rows,companies=json.dumps(rows['companies']))]
        sheet(part,rows,['id','run','agent','status'] if part=='log' else bundle['approved'][0].keys())
    wb.save(path)

def read(path):
    wb=load_workbook(path,read_only=True)
    data={}
    for part in PARTS:
        it=iter(wb[part].rows)
        headers=[c.value for c in next(it)]
        if len(set(headers))!=len(headers) or not all(isinstance(h,str) and h for h in headers):
            raise ValueError('Invalid headers in '+part)
        rows=[]
        for cells in it:
            if any(c.data_type in ('f','e') for c in cells):
                raise ValueError('Remove formulas and Excel errors in '+part)
            if any(c.value is not None for c in cells):
                rows.append({k:c.value for k,c in zip(headers,cells)})
        if part=='rules':
            if len(rows)!=1: raise ValueError('Expected one rules row')
            rows=rows[0]
            rows['companies']=json.loads(rows['companies'])
        data[part]=rows
    wb.close()
    return data

def main():
    _,command,source,target=sys.argv
    if Path(target).exists(): raise ValueError('Choose a new output path')
    if command=='template':
        write(target,json.loads(subprocess.check_output(['node',ROOT/'cli.js','sample',source,'clean'])))
        return 0
    if command!='verify': raise ValueError('Use template or verify')
    data=read(source)
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/'input.json'
        path.write_text(json.dumps(data))
        proc=subprocess.run(['node',ROOT/'cli.js',path],capture_output=True)
        result=json.loads(proc.stdout)
        write(target,data,result['report'])
        print(result['report']['decision'])
        return proc.returncode

if __name__=='__main__':
    try: sys.exit(main())
    except Exception as err:
        print('UNVERIFIED',err,file=sys.stderr)
        sys.exit(2)
