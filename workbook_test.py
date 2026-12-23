import subprocess, sys, tempfile
from pathlib import Path
from openpyxl import load_workbook
from workbook import read

with tempfile.TemporaryDirectory() as d:
    for kind in ('ECP','Migration','Payroll'):
        source=Path(d)/(kind+'.xlsx')
        def call(command,arg,out,code):
            result=subprocess.run([sys.executable,'workbook.py',command,arg,out])
            assert result.returncode==code
        call('template',kind,source,0)
        call('verify',source,Path(d)/(kind+'pass.xlsx'),0)
        assert read(source)['approved'][0]['company']=='1000'
        wb=load_workbook(source)
        wb['after']['B3']='9000'
        wb.save(source)
        output=Path(d)/(kind+'fail.xlsx')
        call('verify',source,output,1)
        assert load_workbook(output)['Findings'].max_row>1
        wb['after']['B3']='=1+2'
        wb.save(source)
        call('verify',source,Path(d)/(kind+'bad.xlsx'),2)
