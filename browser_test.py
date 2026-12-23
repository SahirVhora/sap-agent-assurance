from pathlib import Path
import json, subprocess, tempfile, shutil
from playwright.sync_api import sync_playwright
with sync_playwright() as p, tempfile.TemporaryDirectory() as tmp:
    browser=p.chromium.launch()
    for width in [390,1440]:
        page=browser.new_page(viewport=dict(width=width,height=950))
        errors=[]
        page.on('pageerror',lambda err:errors.append(str(err)))
        page.goto(Path('index.html').resolve().as_uri())
        page.set_default_timeout(3000)
        q=page.locator
        def download(selector):
            with page.expect_download() as wait:
                q(selector).click()
            return wait.value.path().read_text()
        for case in ['ECP','Migration','Payroll']:
            q('[data-type="'+case+'"]').click()
            for mode,decision in [('clean','PASS'),('gap','UNVERIFIED'),('fault','BLOCK')]:
                q('#mode').select_option(mode)
                assert q('#status').inner_text()==decision
                assert page.evaluate('document.body.scrollWidth<=innerWidth')
                data=page.evaluate('({report,bundle})')
                path=Path(tmp)/'input.json'
                path.write_text(json.dumps(data['bundle']))
                proc=subprocess.run(['node','cli.js',path],capture_output=True)
                assert proc.returncode==['PASS','BLOCK','UNVERIFIED'].index(decision)
                cli=json.loads(proc.stdout)['report']
                for key in ['issues','matches','decision','deltaPence','changes']:
                    assert cli[key]==data['report'][key]
        assert json.loads(download('#json'))==data
        q('#query').fill('duplicate')
        assert q('tbody tr').count()==1
        assert 'Gross less deductions' in download('#csv')
        assert len(page.pdf())>5000
        q('#editor summary').click()
        assert json.loads(download('#template'))==data['bundle']
        q('#input').fill('{')
        assert not q('#report').is_visible()
        q('#run').click()
        assert 'Invalid' in q('#error').inner_text()
        path.write_bytes(subprocess.check_output(['node','cli.js','sample','ECP','clean']))
        q('#file').set_input_files(path)
        page.wait_for_function('document.querySelector("#input").value.includes("DEVK")')
        q('#run').click()
        assert q('#status').inner_text()=='PASS'
        q('#editor summary').click()
        q('#part').select_option('log')
        q('#input').fill('[]')
        q('#run').click()
        assert q('#status').inner_text()=='UNVERIFIED'
        assert not errors,errors
        print(width,'OK')
        page.close()
    browser.close()
