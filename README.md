# AgentProof · SAP Agent Assurance

[![Assurance checks](https://github.com/SahirVhora/sap-agent-assurance/actions/workflows/test.yml/badge.svg)](https://github.com/SahirVhora/sap-agent-assurance/actions/workflows/test.yml)

Review an agent's claimed work against approved records and independently obtained snapshots. The browser and CLI use the same deterministic JavaScript rules. No server, API key or SAP login is needed.

## Try the offline app

[Open index.html on GitHub](index.html), select **Download raw file**, then open the downloaded HTML in a current desktop browser. Alternatively download the repository ZIP, extract it and open index.html. All scripts are embedded. The page makes no external requests.

1. Start on **ECP wage types**. The agent claims success for WT104 but the record is missing. WT100 also moved outside scope. Expect BLOCK and five findings.
2. Choose **EC migration**. Review the annual-to-monthly change, unknown manager and reporting cycle.
3. Choose **Payroll**. The observed net exceeds the expected amount by 50,000 pence (£500). Investigate the repeated payment reference separately. This variance is not a loss estimate.
4. Switch to **Missing log** for UNVERIFIED and **Corrected** for PASS. These are separate synthetic fixtures. No changes are made to SAP.
5. Expand **Import or edit evidence** and save a clean bundle. Replace the complete bundle for a new case. Individual sections replace only that part of the current bundle. Do not mix demo sections with real data. Edit a value, run verification and inspect the result.
6. Export JSON for a replayable evidence package (use its bundle member for reimport), CSV for findings or Print / PDF. Filtering only affects the screen. The last 30 run summaries disappear on refresh.

## Input contract v1

Use trusted, de-identified extracts. The sole top-level JSON keys are rules, approved, before, after and log. Generate an example with the CLI below. Use unique JSON keys and preserve strings, including leading zeros.

- rules contains type (ECP, Migration or Payroll), run ID in run, agent, owner, reviewer, companies (permitted strings), complete (boolean true) and approvedCount, beforeCount, afterCount (independent integer control totals). Set complete only after verifying extraction scope and time window. Reviewer and agent must differ.
- approved contains complete intended records to insert or update. Deletions are unsupported. Records outside the plan must remain unchanged. before and after cover the same monitored population including control records. Each array uses unique id strings. Exactly one row per ID. No additional columns.
- log contains one final event per approved ID with id, agent, run and status SUCCESS. Consolidate retries upstream and investigate writer conflicts. Do not derive the independent snapshots from the log.
- Every record has id and company plus the fields below. All record values are nonempty trimmed strings. Map SAP-specific data to these normalised columns before use.

| Type | Additional fields | Scope |
| --- | --- | --- |
| ECP | start, end, processing, cumulation, transport | ISO dates YYYY-MM-DD and exact class and transport comparisons. Use composite IDs for wage type and interval. |
| Migration | start, end, manager, salaryPence, frequency | One effective slice per employee. Include all managers, using ROOT for no manager. Frequency is ANNUAL or MONTHLY. Salary is nonnegative integer pence. |
| Payroll | period, grossPence, deductionsPence, netPence, payment | Single UK currency batch, YYYY-MM period, unique payment references, integer pence. Gross less total deductions must equal net. |

A BLOCK takes precedence over evidence gaps. UNVERIFIED means required evidence is absent or invalid. Both hold release. PASS means the configured comparisons passed for the provided inputs. Exact matches count matching approved values only, even if another check fails. Net variance is omitted for incomplete populations. Inspect individual findings even when the net difference is zero.

## Run locally with Node 22+

Use a private directory outside source control for any sensitive material.

~~~sh
mkdir -p private
node cli.js sample Payroll fault > private/run.json
node cli.js private/run.json > private/report.json
~~~

The fault example intentionally exits 1. Exit codes are 0 PASS, 1 BLOCK and 2 UNVERIFIED or unreadable input. Other modes are clean and gap. Use ECP or Migration for the other templates.

### Excel adapter

Install Python 3.12 and openpyxl. Use new output paths. The first command creates a clean synthetic workbook. Replace the five input sheets with independently sourced values, retaining headers, text cell types and JSON array syntax for companies. No formulas. Run the second command to produce Decision, Findings and copies of the inputs.

~~~sh
python -m pip install openpyxl
python workbook.py template ECP private/template.xlsx
python workbook.py verify private/template.xlsx private/review.xlsx
~~~

### Build and test

~~~sh
node build.js
node --test test.js
python -m pip install openpyxl playwright
python -m playwright install chromium
python workbook_test.py
python browser_test.py
~~~

Edit engine.js and template.html, then regenerate index.html. CI checks the generated file, rule tests, workbook round trips, browser and CLI agreement, evidence editing, downloads, filtering and print generation at 390 and 1440 CSS pixels.

## Assurance boundary

This is an advisory offline pilot. Evidence, identities and approval scope are supplied by the operator. Obtain them from independent trusted sources and protect the original files. The tool cannot authenticate provenance, infer omitted source populations, prove who made a change, enforce segregation of duties, detect transient writes between snapshots or establish statutory payroll correctness. A transport field match does not establish CTS object coverage. No live SAP access, agent interception, immutable audit store, automatic remediation or release approval is included. Exports contain potentially sensitive data. Keep them out of Git and review exceptions with the responsible SAP owner.
